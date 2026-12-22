import { getSelectedTarget } from '../data/toothSelection'
import { clinicalRules, isExistingFinding } from '../data/clinicalRules'
import type { ToothSelection } from '../data/toothSelection'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { Canvas, useFrame, useLoader } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import {
  conditionCatalog,
  getChartCondition,
} from '../data/chartConditions'
import { getStructuralAppearance, getToothLevelVisualCondition } from '../data/findingRules'
import { activeDentalModel, dentalCamera } from '../viewer/dentalModelConfig'
import { DentalAssetLoader } from '../viewer/dentalAssetLoader'
import { getChartSurfaceForHit, getRootSurfaceForHit, isVisible, pickPhase7Surface } from '../viewer/phase7Picking'
import { isWithin, prepareDentalModel, setDentalVisibility } from '../viewer/prepareDentalModel'
import { attachAnatomicalTint, getAnatomicalFindingColors, getAnatomicalRootSurfaceColors } from '../viewer/anatomicalTint'
import { applyAuthoredToothAppearance, cloneAuthoredMaterials } from '../viewer/authoredMaterials'
import { getToothByNumber } from '../data/fdiTeethData'
import type {
  ChartConditionType,
  ChartFinding,
  DentalArch,
  DentalArea,
  RootSurface,
  DentalTooth,
  FdiToothNumber,
} from '../types/dental'

interface DentalArch3DProps {
  jawOpening: number
  onJawOpeningChange: (degrees: number) => void
  findings: readonly ChartFinding[]
  selection: ToothSelection
  onSelectTooth: (tooth: DentalTooth, additive?: boolean) => void
  onSelectSurface: (tooth: DentalTooth, surface: DentalArea, additive?: boolean, rootSurface?: RootSurface) => void
}

function setCrownMeshVisible(mesh: THREE.Mesh, visible: boolean) {
  mesh.visible = visible
}

type ToothInteraction = 'normal' | 'hovered' | 'selected'

function setMaterialBaseOpacity(
  material: THREE.Material,
  opacity: number,
  transparent: boolean,
  depthWrite: boolean,
) {
  material.userData.archBaseOpacity = opacity
  material.userData.archBaseTransparent = transparent
  material.userData.archBaseDepthWrite = depthWrite
}

function applyArchOpacity(material: THREE.Material, archOpacity: number) {
  const baseOpacity =
    typeof material.userData.archBaseOpacity === 'number'
      ? material.userData.archBaseOpacity
      : 1
  const baseTransparent = Boolean(material.userData.archBaseTransparent)
  const baseDepthWrite =
    typeof material.userData.archBaseDepthWrite === 'boolean'
      ? material.userData.archBaseDepthWrite
      : true
  const isFading = archOpacity < 0.999
  const opacity = baseOpacity * (isFading ? archOpacity : 1)
  const transparent = baseTransparent || isFading
  const depthWrite = baseDepthWrite && !isFading

  if (Math.abs(material.opacity - opacity) > 0.001) {
    material.opacity = opacity
  }
  if (material.transparent !== transparent) {
    material.transparent = transparent
    material.needsUpdate = true
  }
  if (material.depthWrite !== depthWrite) {
    material.depthWrite = depthWrite
    material.needsUpdate = true
  }
}

function applyArchOpacityToMeshes(arch: THREE.Object3D, opacity: number) {
  arch.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material]
    materials.forEach((material) => applyArchOpacity(material, opacity))
  })
}

function createToothMaterials() {
  const materials = new Map<string, THREE.MeshPhysicalMaterial>()
  const conditions: (ChartConditionType | undefined)[] = [
    undefined,
    ...conditionCatalog.map(({ id }) => id),
  ]
  const interactions: readonly ToothInteraction[] = [
    'normal',
    'hovered',
    'selected',
  ]
  const arches: readonly DentalArch[] = ['upper', 'lower']

  for (const arch of arches) {
    for (const condition of conditions) {
      const definition = condition ? getChartCondition(condition) : undefined
      const isMissing = condition === 'missing'

      for (const interaction of interactions) {
        const material = new THREE.MeshPhysicalMaterial({
          color: definition?.color ?? '#FAF7F2',
          roughness: 0.25,
          clearcoat: 0.35,
          transparent: isMissing,
          opacity: isMissing
            ? interaction === 'selected'
              ? 0.42
              : 0.18
            : 1,
          depthWrite: !isMissing,
          emissive:
            interaction === 'selected'
              ? '#0F766E'
              : interaction === 'hovered'
                ? '#38BDF8'
                : '#000000',
          emissiveIntensity:
            interaction === 'selected'
              ? 0.42
              : interaction === 'hovered'
                ? 0.22
                : 0,
        })
        setMaterialBaseOpacity(
          material,
          material.opacity,
          material.transparent,
          material.depthWrite,
        )
        materials.set(
          `${arch}:${condition ?? 'healthy'}:${interaction}`,
          material,
        )
      }
    }
  }

  return materials
}

interface DentalSceneProps
  extends Pick<
    DentalArch3DProps,
    'jawOpening' | 'findings' | 'selection' | 'onSelectTooth' | 'onSelectSurface'
  > {
  gumXray: boolean
  hiddenTeeth: ReadonlySet<FdiToothNumber>
  hiddenGingiva: ReadonlySet<DentalArch>
  onDelivery: (delivery: 'meshopt' | 'standard' | 'legacy') => void
  hoveredTooth: FdiToothNumber | null
  onHoverTooth: (tooth: FdiToothNumber | null) => void
}

function DentalScene({
  jawOpening,
  gumXray,
  hiddenTeeth,
  hiddenGingiva,
  onDelivery,
  findings,
  selection,
  hoveredTooth,
  onHoverTooth,
  onSelectTooth,
  onSelectSurface,
}: DentalSceneProps) {
  const { gltf, config, delivery } = useLoader(DentalAssetLoader, activeDentalModel.url)
  const phase7 = config.contract === 'molaris-v7'
  useEffect(() => onDelivery(delivery), [delivery, onDelivery])
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const upperArchRef = useRef<THREE.Group>(null)
  const lowerArchRef = useRef<THREE.Group>(null)
  const archOpacity = useRef({ upper: 1, lower: 1 })
  const model = useMemo(() => {
    const prepared = prepareDentalModel(gltf, config)
    const authored = config.format === 'direct-fdi'
      ? [prepared.upperArch, prepared.lowerJawPivot].flatMap(cloneAuthoredMaterials)
      : []
    const materials = authored.map((binding) => {
      const id = prepared.toothMeshes.get(binding.mesh)
      const root = id && prepared.toothRoots.get(id)
      const tint = phase7 && root
        ? attachAnatomicalTint(binding.mesh, binding.material, root)
        : undefined
      return { ...binding, tint }
    })
    return { ...prepared, authored: materials }
  }, [gltf, config, phase7])

  const toothMaterials = useMemo(() => createToothMaterials(), [])
  const gumMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#E8A0AE',
        roughness: 0.58,
        clearcoat: 0.08,
      }),
    [],
  )
  const mandibleMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#FAF7F2',
        roughness: 0.3,
        clearcoat: 0.24,
      }),
    [],
  )
  const toothConditions = useMemo(() => {
    const conditions = new Map<FdiToothNumber, ChartFinding[]>()
    for (const finding of findings) {
      const toothFindings = conditions.get(finding.tooth) ?? []
      toothFindings.push(finding)
      conditions.set(finding.tooth, toothFindings)
    }
    return conditions
  }, [findings])

  const anatomicalFindingColors = useMemo(() => {
    const colors = new Map<FdiToothNumber, { areas: ReturnType<typeof getAnatomicalFindingColors>; root: ReturnType<typeof getAnatomicalRootSurfaceColors> }>()
    for (const [id, toothFindings] of toothConditions) {
      const tooth = getToothByNumber(id)
      if (tooth) colors.set(id, {
        areas: getAnatomicalFindingColors(tooth, toothFindings),
        root: getAnatomicalRootSurfaceColors(toothFindings),
      })
    }
    return colors
  }, [toothConditions])

  useEffect(() => {
    function getInteraction(tooth: FdiToothNumber): ToothInteraction {
      const target = getSelectedTarget(selection, tooth)
      if (target) return target.kind === 'tooth' ? 'selected' : 'normal'
      return hoveredTooth === tooth ? 'hovered' : 'normal'
    }

    if (config.format === 'direct-fdi') {
      setDentalVisibility(model, hiddenTeeth, hiddenGingiva)
      for (const { mesh, material, source, tint } of model.authored) {
        const tooth = model.toothMeshes.get(mesh)
        const toothFindings = tooth ? toothConditions.get(tooth) ?? [] : []
        const condition = getToothLevelVisualCondition(toothFindings)
        const structure = getStructuralAppearance(toothFindings)
        const isGingiva = isWithin(mesh, model.upperGingiva) || isWithin(mesh, model.lowerGingiva)
        const factor = isGingiva && gumXray ? 0.35
          : structure === 'implant' ? 0.12
          : structure === 'missing' ? (tooth && getInteraction(tooth) === 'selected' ? 0.42 : 0.18)
          : 1
        setMaterialBaseOpacity(
          material,
          factor * source.opacity,
          source.transparent || factor < 1,
          source.depthWrite && factor === 1,
        )
        if (tooth) {
          if (phase7 && /_Enamel$/i.test(source.name)) {
            setCrownMeshVisible(mesh, structure !== 'retained-root')
          }
          const target = getSelectedTarget(selection, tooth)
          const areas = target?.kind === 'surfaces' ? target.surfaces
            : target?.kind === 'region' ? [target.region] : []
          const colors = anatomicalFindingColors.get(tooth)
          tint?.update(areas, colors?.areas ?? [], colors?.root ?? [],
            target?.kind === 'region' ? target.rootSurface : undefined)
          applyAuthoredToothAppearance(
            material,
            source,
            condition && structure !== 'implant' ? getChartCondition(condition)?.color : undefined,
            getInteraction(tooth),
          )
        }
      }
      return
    }

    for (const material of [gumMaterial, mandibleMaterial]) {
      setMaterialBaseOpacity(
        material,
        gumXray ? 0.35 : 1,
        gumXray,
        !gumXray,
      )
      material.needsUpdate = true
    }
    applyArchOpacity(gumMaterial, archOpacity.current.upper)
    applyArchOpacity(mandibleMaterial, archOpacity.current.lower)

    for (const arch of [model.upperArch, model.lowerJawPivot]) {
      arch.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return

        const toothNumber = model.toothMeshes.get(object)
        if (toothNumber) {
          const condition = getToothLevelVisualCondition(
            toothConditions.get(toothNumber) ?? [],
          )
          const interaction = getInteraction(toothNumber)
          object.material =
            toothMaterials.get(
              `${getToothByNumber(toothNumber)?.arch ?? 'upper'}:${condition ?? 'healthy'}:${interaction}`,
            ) ?? mandibleMaterial
        } else if (isWithin(object, model.upperGingiva)) {
          object.material = gumMaterial
        } else {
          object.material = mandibleMaterial
        }
      })
    }
  }, [
    gumMaterial,
    gumXray,
    mandibleMaterial,
    model,
    selection,
    toothConditions,
    toothMaterials,
    hoveredTooth,
    config.format,
    hiddenTeeth,
    hiddenGingiva,
    anatomicalFindingColors,
    phase7,
  ])

  useEffect(
    () => () => {
      gumMaterial.dispose()
      mandibleMaterial.dispose()
      toothMaterials.forEach((material) => material.dispose())
      model.authored.forEach(({ material }) => material.dispose())
    },
    [gumMaterial, mandibleMaterial, model, toothMaterials],
  )

  const lowerJawPivot = useRef<THREE.Group | null>(null)
  useEffect(() => {
    lowerJawPivot.current = model.lowerJawPivot
  }, [model])

  const targetOpening = -THREE.MathUtils.degToRad(jawOpening)
  useFrame((_, delta) => {
    const pivot = lowerJawPivot.current
    if (pivot) {
      pivot.rotation.x = THREE.MathUtils.damp(
        pivot.rotation.x,
        targetOpening,
        5,
        delta,
      )
    }

    const polarAngle = controls.current?.getPolarAngle() ?? Math.PI / 2
    const targetUpperOpacity =
      polarAngle < 1
        ? THREE.MathUtils.clamp((polarAngle - 0.5) / 0.5, 0, 1)
        : 1
    const targetLowerOpacity =
      polarAngle > 2.15
        ? THREE.MathUtils.clamp((2.65 - polarAngle) / 0.5, 0, 1)
        : 1
    const upperOpacity = THREE.MathUtils.damp(
      archOpacity.current.upper,
      targetUpperOpacity,
      6,
      delta,
    )
    const lowerOpacity = THREE.MathUtils.damp(
      archOpacity.current.lower,
      targetLowerOpacity,
      6,
      delta,
    )
    archOpacity.current = {
      upper: upperOpacity,
      lower: lowerOpacity,
    }

    if (upperArchRef.current) {
      upperArchRef.current.visible = upperOpacity >= 0.02
      applyArchOpacityToMeshes(model.upperArch, upperOpacity)
    }
    if (lowerArchRef.current) {
      lowerArchRef.current.visible = lowerOpacity >= 0.02
      applyArchOpacityToMeshes(model.lowerJawPivot, lowerOpacity)
    }
  })

  function getHit(event: ThreeEvent<PointerEvent | MouseEvent>) {
    if (phase7) {
      const surfaceHit = pickPhase7Surface(event.intersections)
      return surfaceHit ? { id: String(surfaceHit.fdi), surfaceHit } : undefined
    }
    const mesh = event.intersections.find(({ object }) =>
      isVisible(object) && model.toothMeshes.has(object),
    )?.object
    const id = mesh && model.toothMeshes.get(mesh)
    return id ? { id, surfaceHit: undefined } : undefined
  }

  const handlePointerMove = (event: ThreeEvent<PointerEvent>) => {
    onHoverTooth(getToothByNumber(getHit(event)?.id ?? '')?.number ?? null)
  }

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    const hit = getHit(event)
    const tooth = hit && getToothByNumber(hit.id)
    if (!tooth || !hit) return
    event.stopPropagation()
    const surface = hit.surfaceHit && getChartSurfaceForHit(tooth, hit.surfaceHit)
    const additive = event.shiftKey || event.ctrlKey || event.metaKey
    if (surface) onSelectSurface(tooth, surface, additive, hit.surfaceHit && getRootSurfaceForHit(tooth, hit.surfaceHit))
    else onSelectTooth(tooth, additive)
  }

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight
        castShadow
        position={[3.5, 7, -5]}
        intensity={2.2}
        shadow-bias={-0.0002}
        shadow-camera-far={18}
        shadow-camera-near={0.1}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
      />
      <directionalLight
        position={[-4, 2, 3]}
        intensity={0.55}
        color="#DCE8F1"
      />
      <group onClick={handleClick} onPointerMove={handlePointerMove} onPointerOut={() => onHoverTooth(null)}>
        <group ref={upperArchRef}>
          <primitive object={model.upperArch} />
        </group>
        <group ref={lowerArchRef}>
          <primitive object={model.lowerJawPivot} />
        </group>
      </group>
      <OrbitControls
        ref={controls}
        makeDefault
        target={dentalCamera.target}
        enablePan
        enableDamping
        dampingFactor={0.08}
        minDistance={1.6}
        maxDistance={8}
        minPolarAngle={0}
        maxPolarAngle={Math.PI}
      />
    </>
  )
}

export function DentalArch3D({
  jawOpening,
  onJawOpeningChange,
  findings,
  selection,
  onSelectTooth,
  onSelectSurface,}: DentalArch3DProps) {
  const [hoveredTooth, setHoveredTooth] = useState<FdiToothNumber | null>(null)
  const [gumXray, setGumXray] = useState(false)
  const [delivery, setDelivery] = useState<'meshopt' | 'standard' | 'legacy'>()
  const [hiddenTeeth, setHiddenTeeth] = useState<ReadonlySet<FdiToothNumber>>(() => new Set())
  const [hiddenGingiva, setHiddenGingiva] = useState<ReadonlySet<DentalArch>>(() => new Set())
  const selectedToothId = selection.kind === 'none' ? undefined : selection.tooth
  const infoTooth = hoveredTooth ?? selectedToothId
  const selectedHidden = selectedToothId !== undefined && hiddenTeeth.has(selectedToothId)

  function toggleToothVisibility() {
    if (!selectedToothId) return
    setHoveredTooth(null)
    setHiddenTeeth((current) => {
      const next = new Set(current)
      if (!next.delete(selectedToothId)) next.add(selectedToothId)
      return next
    })
  }

  function toggleGingivaVisibility(arch: DentalArch) {
    setHiddenGingiva((current) => {
      const next = new Set(current)
      if (!next.delete(arch)) next.add(arch)
      return next
    })
  }
  const infoToothFindings = findings.filter(
    (finding) => finding.tooth === infoTooth,
  )
  const indicators = infoToothFindings.filter(isExistingFinding).flatMap((finding) => {
    const rule = clinicalRules[finding.condition]
    if (rule.scope === 'endodontic') return ['RCT recorded · schematic']
    if (rule.scope === 'apical') return ['Apical finding · location approximate']
    if (finding.condition === 'implant') return ['Implant position · no implant mesh']
    if (finding.condition === 'mobility') return [`Mobility grade ${finding.mobilityGrade}`]
    return []
  })
  const statusLabels = [
    ...new Set(
      infoToothFindings.filter(isExistingFinding).map(
        (finding) =>
          getChartCondition(finding.condition)?.label ?? finding.condition,
      ),
    ),
  ]

  useEffect(() => {
    document.body.style.cursor = hoveredTooth ? 'pointer' : ''
    return () => {
      document.body.style.cursor = ''
    }
  }, [hoveredTooth])

  return (
    <section className="chart-card dental-arch-card" aria-labelledby="dental-arch-title">
      <div className="chart-heading">
        <div>
          <p className="eyebrow">PATIENT VIEW · INTERACTIVE 3D GUIDE</p>
          <h2 id="dental-arch-title">Your dental arches</h2>
        </div>
        <span className="chart-count"><span /> Upper and lower scans</span>
      </div>

      <div className="dental-3d-stage" data-model-delivery={delivery}>
        <div className="arch-view-label arch-view-upper">
          <span>UPPER</span>
          <strong>Maxilla</strong>
        </div>
        <div className="arch-view-label arch-view-lower">
          <span>LOWER</span>
          <strong>Mandible</strong>
        </div>
        <div className="arch-tooth-info" aria-live="polite">
          <strong>{infoTooth ? 'Tooth ' + infoTooth : 'No tooth selected'}</strong>
          <span>
            {statusLabels.length > 0
              ? statusLabels.join(' · ')
              : 'No chart findings'}
          </span>
          {indicators.length > 0 && <span className="arch-clinical-indicators">{indicators.join(' · ')}</span>}
          {selectedToothId && delivery && delivery !== 'legacy' && (
            <button type="button" className="tooth-visibility-button" onClick={toggleToothVisibility}>
              {selectedHidden ? 'Show' : 'Hide'} tooth {selectedToothId}
            </button>
          )}
        </div>
        <Canvas
          shadows
          camera={{ position: dentalCamera.position, fov: dentalCamera.fov }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true }}
        >
          <DentalScene
            jawOpening={jawOpening}
            gumXray={gumXray}
            hiddenTeeth={hiddenTeeth}
            hiddenGingiva={hiddenGingiva}
            onDelivery={setDelivery}
            findings={findings}
            selection={selection}
            hoveredTooth={hoveredTooth}
            onHoverTooth={setHoveredTooth}
            onSelectTooth={onSelectTooth}
            onSelectSurface={onSelectSurface}
          />
        </Canvas>
        <span className="orbit-instructions">Drag to rotate · Scroll to zoom</span>
        <div className="viewer-hud" aria-label="Dental viewer controls">
          <div className="viewer-jaw-controls">
            <div className="viewer-hud-heading">
              <strong>Jaw opening</strong>
              <output htmlFor="jaw-opening">{jawOpening}°</output>
            </div>
            <input
              id="jaw-opening"
              type="range"
              min={0}
              max={40}
              step={1}
              value={jawOpening}
              aria-label="Jaw opening angle"
              onChange={(event) =>
                onJawOpeningChange(Number(event.currentTarget.value))
              }
            />
            <div className="jaw-preset-buttons">
              <button
                type="button"
                aria-pressed={jawOpening === 0}
                onClick={() => onJawOpeningChange(0)}
              >
                Closed (0°)
              </button>
              <button
                type="button"
                aria-pressed={jawOpening === 35}
                onClick={() => onJawOpeningChange(35)}
              >
                Open (35°)
              </button>
            </div>
          </div>
          <div className="viewer-hud-divider" />
          <div className="gum-xray-control">
            <span>Gum X-ray</span>
            <button
              type="button"
              className="gum-xray-switch"
              role="switch"
              aria-label="Gum X-ray"
              aria-checked={gumXray}
              onClick={() => setGumXray((enabled) => !enabled)}
            >
              <span className="gum-xray-switch-thumb" />
            </button>
            <span className="gum-xray-state">{gumXray ? 'On' : 'Off'}</span>
          </div>
          {delivery && delivery !== 'legacy' && (
            <div className="jaw-preset-buttons gum-visibility-buttons" aria-label="Gum visibility">
              {(['upper', 'lower'] as const).map((arch) => (
                <button key={arch} type="button" aria-pressed={!hiddenGingiva.has(arch)}
                  onClick={() => toggleGingivaVisibility(arch)}>
                  {arch === 'upper' ? 'Upper gums' : 'Lower gums'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

    </section>
  )
}
