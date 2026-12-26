import { createChartRenderer } from '../viewer/clinical/renderer.mjs'
import { getSelectedTarget, getSelectionTargets } from '../data/toothSelection'
import { clinicalRules } from '../data/clinicalRules'
import type { ToothSelection } from '../data/toothSelection'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import {
  conditionCatalog,
  getChartCondition,
  getChartingColor,
} from '../data/chartConditions'
import { getStructuralAppearance, getToothLevelVisualCondition } from '../data/findingRules'
import { activeDentalModel, dentalCamera } from '../viewer/dentalModelConfig'
import { DentalAssetLoader } from '../viewer/dentalAssetLoader'
import { getChartSurfaceForHit, getRootSurfaceForHit, isVisible, pickPhase7Surface } from '../viewer/phase7Picking'
import { isWithin, prepareDentalModel, setDentalVisibility } from '../viewer/prepareDentalModel'
import { attachAnatomicalTint } from '../viewer/anatomicalTint'
import { applyAuthoredToothAppearance, cloneAuthoredMaterials } from '../viewer/authoredMaterials'
import { fdiTeeth, getToothByNumber } from '../data/fdiTeethData'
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
  planning: boolean
  onPlanChange: (planning: boolean) => void
  jawOpening: number
  onJawOpeningChange: (degrees: number) => void
  findings: readonly ChartFinding[]
  selection: ToothSelection
  onSelectTooth: (tooth: DentalTooth, additive?: boolean) => void
  onSelectSurface: (tooth: DentalTooth, surface: DentalArea, additive?: boolean, rootSurface?: RootSurface) => void
  onFocusFinding: (findingId: string) => void
}

function createTintCache() {
  const cache = new WeakMap<THREE.Mesh, ReturnType<typeof attachAnatomicalTint>>()
  return (mesh: THREE.Mesh, root: THREE.Object3D) => {
    if (Array.isArray(mesh.material)) return
    if (!cache.has(mesh)) cache.set(mesh, attachAnatomicalTint(mesh, mesh.material, root))
    return cache.get(mesh)
  }
}

const deferredCleanup = new WeakMap<object, { cancelled: boolean }>()
const HEALTHY: readonly ChartFinding[] = []
const NO_HIDDEN_GINGIVA: ReadonlySet<DentalArch> = new Set()


function getFindingMarkerLabel(finding: ChartFinding) {
  if (finding.surfaces.length > 0) return finding.surfaces.join('')
  if (finding.region === 'root') {
    return finding.rootSurface ? `R${finding.rootSurface}` : 'ROOT'
  }
  if (finding.region === 'cervical') return 'CERV'

  const scope = clinicalRules[finding.condition].scope
  if (scope === 'crown') return 'CROWN'
  if (scope === 'endodontic') return 'RCT'
  if (scope === 'apical') return 'APEX'
  const label = getChartCondition(finding.condition)?.label ?? finding.condition
  return label.length <= 5
    ? label.toUpperCase()
    : label.split(/\s+/).map((word) => word[0]).join('').toUpperCase()
}

function FindingMarker({
  finding,
  root,
  isLowerArch,
  stackIndex,
  onFocusFinding,
}: {
  finding: ChartFinding
  root: THREE.Object3D
  isLowerArch: boolean
  stackIndex: number
  onFocusFinding: (findingId: string) => void
}) {
  const markerRef = useRef<THREE.Group>(null)
  const localPosition = useMemo(() => {
    root.updateWorldMatrix(true, true)
    const bounds = new THREE.Box3()
    root.traverse((node) => {
      if (node instanceof THREE.Mesh && !Array.isArray(node.material) && /_Enamel$/i.test(node.material.name)) {
        bounds.union(new THREE.Box3().setFromObject(node))
      }
    })
    if (bounds.isEmpty()) bounds.setFromObject(root)
    const worldPosition = bounds.getCenter(new THREE.Vector3())
    worldPosition.y = (isLowerArch ? bounds.max.y : bounds.min.y) + (isLowerArch ? 1 : -1) * 0.025
    return root.worldToLocal(worldPosition)
  }, [isLowerArch, root])
  const worldPosition = useMemo(() => new THREE.Vector3(), [])
  const label = getFindingMarkerLabel(finding)
  const color = getChartingColor(finding.condition, finding.material)

  useFrame(() => {
    if (!markerRef.current) return
    root.updateWorldMatrix(true, false)
    worldPosition.copy(localPosition)
    root.localToWorld(worldPosition)
    markerRef.current.position.copy(worldPosition)
    let node: THREE.Object3D | null = root
    let visible = true
    while (node) {
      visible = visible && node.visible
      node = node.parent
    }
    markerRef.current.visible = visible
  })

  return (
    <group ref={markerRef}>
      <Html center zIndexRange={[30, 0]} className="finding-model-marker-wrap">
        <button
          type="button"
          className="finding-model-marker"
          style={{ transform: `translateY(${(isLowerArch ? -1 : 1) * stackIndex * 23}px)` }}
          aria-label={`Show chart entry for tooth ${finding.tooth}, ${label}`}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation()
            onFocusFinding(finding.id)
          }}
        >
          <span className="finding-model-marker-dot" style={{ backgroundColor: color }} />
          <span>{finding.tooth} {label}</span>
        </button>
      </Html>
    </group>
  )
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
  onFocusFinding: (findingId: string) => void
  showFindingMarkers: boolean
  gumXray: boolean
  onIssues: (issues: string[]) => void
  archView: string
  hiddenTeeth: ReadonlySet<FdiToothNumber>
  onDelivery: (delivery: 'meshopt' | 'standard' | 'legacy') => void
  hoveredTooth: FdiToothNumber | null
  onHoverTooth: (tooth: FdiToothNumber | null) => void
}

function DentalScene({
  jawOpening,
  gumXray,
  onIssues,
  archView,
  hiddenTeeth,
  onDelivery,
  findings,
  selection,
  hoveredTooth,
  onHoverTooth,
  onSelectTooth,
  onSelectSurface,
  onFocusFinding,
  showFindingMarkers,
}: DentalSceneProps) {
  const { gltf, config, delivery, plan } = useLoader(DentalAssetLoader, activeDentalModel.url)
  const phase7 = config.contract === 'molaris-v7'
  useEffect(() => onDelivery(delivery), [delivery, onDelivery])
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const upperArchRef = useRef<THREE.Group>(null)
  const lowerArchRef = useRef<THREE.Group>(null)
  const archOpacity = useRef({ upper: 1, lower: 1 })
  const model = useMemo(() => {
    const prepared = prepareDentalModel(gltf, config, plan ? (scene) => createChartRenderer(scene, plan) : undefined)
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
  }, [gltf, config, phase7, plan])

  const { invalidate } = useThree()
  const { renderer } = model
  useEffect(() => {
    if (!renderer) return
    // Strict Mode replays effects on the same mounted scene.
    const cleanup = { cancelled: false }
    const previous = deferredCleanup.get(renderer)
    if (previous) previous.cancelled = true
    deferredCleanup.set(renderer, cleanup)
    return () => {
      queueMicrotask(() => { if (!cleanup.cancelled) renderer.dispose() })
    }
  }, [renderer])

  const updateComponent = useMemo(() => createTintCache(), [])
  const inspection = useMemo(() => ({
    opacity(material: THREE.Material, alpha: number) {
      setMaterialBaseOpacity(material, alpha, alpha < 1, alpha === 1)
    },
    decorate(mesh: THREE.Mesh, root: THREE.Object3D, id: FdiToothNumber) {
      if (!mesh.userData.surfaceMaterial || Array.isArray(mesh.material)) return
      const target = getSelectedTarget(selection, id)
      const areas = target?.kind === 'surfaces' ? target.surfaces
        : target?.kind === 'region' ? [target.region] : []
      const tooth = getToothByNumber(id)
      updateComponent(mesh, root)?.update(target?.kind === 'tooth' && tooth
        ? [...tooth.surfaces, 'root', 'cervical'] : areas,
        [], [], target?.kind === 'region' ? target.rootSurface : undefined)
    },
    hidden: hiddenTeeth, xray: gumXray,
    selected: new Set(getSelectionTargets(selection).map((target) => target.tooth)),
  }), [selection, hiddenTeeth, gumXray, updateComponent])

  useEffect(() => {
    if (!renderer) {
      if (!phase7 && findings.length) onIssues(['Clinical Core unavailable on the legacy scan.'])
      else onIssues([])
      return
    }
    let current = true
    void renderer.reconcile(findings).then((issues) => {
      if (!current || !issues) return
      onIssues(issues)
      invalidate()
    }).catch((error: Error) => {
      if (current) {
        onIssues(['3D model: ' + error.message])
        invalidate()
      }
    })
    return () => { current = false }
  }, [findings, renderer, invalidate, onIssues, phase7])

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
    for (const finding of phase7 ? HEALTHY : findings) {
      const toothFindings = conditions.get(finding.tooth) ?? []
      toothFindings.push(finding)
      conditions.set(finding.tooth, toothFindings)
    }
    return conditions
  }, [findings, phase7])

  const findingMarkerIndexes = useMemo(() => {
    const indexes = new Map<string, number>()
    const counts = new Map<FdiToothNumber, number>()
    for (const finding of findings) {
      const index = counts.get(finding.tooth) ?? 0
      indexes.set(finding.id, index)
      counts.set(finding.tooth, index + 1)
    }
    return indexes
  }, [findings])

  useEffect(() => {
    function getInteraction(tooth: FdiToothNumber): ToothInteraction {
      const target = getSelectedTarget(selection, tooth)
      if (target) return target.kind === 'tooth' ? 'selected' : 'normal'
      return hoveredTooth === tooth ? 'hovered' : 'normal'
    }

    if (config.format === 'direct-fdi') {
      if (!phase7) setDentalVisibility(model, hiddenTeeth, NO_HIDDEN_GINGIVA)
      for (const { mesh, material, source, tint } of model.authored) {
        const tooth = model.toothMeshes.get(mesh)
        const toothFindings = tooth ? toothConditions.get(tooth) ?? [] : []
        const condition = phase7 ? undefined : getToothLevelVisualCondition(toothFindings)
        const structure = phase7 ? undefined : getStructuralAppearance(toothFindings)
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
          const target = getSelectedTarget(selection, tooth)
          const areas = target?.kind === 'surfaces' ? target.surfaces
            : target?.kind === 'region' ? [target.region] : []
          tint?.update(areas, [], [], target?.kind === 'region' ? target.rootSurface : undefined)
          applyAuthoredToothAppearance(
            material,
            source,
            condition && structure !== 'implant' ? getChartCondition(condition)?.color : undefined,
            getInteraction(tooth),
          )
        }
      }
      renderer?.inspect(inspection)
      invalidate()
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
    phase7,
    renderer,
    invalidate,
    inspection,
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
    if (renderer?.tick(performance.now() / 1000)) invalidate()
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
    const bothArches = archView === 'both'
    const targetUpperOpacity =
      bothArches && polarAngle < 1
        ? THREE.MathUtils.clamp((polarAngle - 0.5) / 0.5, 0, 1)
        : 1
    const targetLowerOpacity =
      bothArches && polarAngle > 2.15
        ? THREE.MathUtils.clamp((2.65 - polarAngle) / 0.5, 0, 1)
        : 1
    const upperOpacity = !bothArches ? 1 : THREE.MathUtils.damp(
      archOpacity.current.upper,
      targetUpperOpacity,
      6,
      delta,
    )
    const lowerOpacity = !bothArches ? 1 : THREE.MathUtils.damp(
      archOpacity.current.lower,
      targetLowerOpacity,
      6,
      delta,
    )
    if (Math.abs(targetOpening - (pivot?.rotation.x ?? 0)) > 0.0001 ||
        Math.abs(upperOpacity - targetUpperOpacity) > 0.0001 ||
        Math.abs(lowerOpacity - targetLowerOpacity) > 0.0001) invalidate()
    archOpacity.current = {
      upper: upperOpacity,
      lower: lowerOpacity,
    }

    if (upperArchRef.current) {
      upperArchRef.current.visible = archView !== 'lower' && upperOpacity >= 0.02
      applyArchOpacityToMeshes(model.upperArch, upperOpacity)
    }
    if (lowerArchRef.current) {
      lowerArchRef.current.visible = archView !== 'upper' && lowerOpacity >= 0.02
      applyArchOpacityToMeshes(model.lowerJawPivot, lowerOpacity)
    }
  })

  function getHit(event: ThreeEvent<PointerEvent | MouseEvent>) {
    if (phase7) {
      const surfaceHit = pickPhase7Surface(event.intersections)
      if (!surfaceHit) return
      return { id: String(surfaceHit.fdi), surfaceHit: 'component' in surfaceHit ? undefined : surfaceHit }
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
        {showFindingMarkers && findings.map((finding) => {
          const root = model.toothRoots.get(finding.tooth)
          if (!root) return null
          return (
            <FindingMarker
              key={finding.id}
              finding={finding}
              root={root}
              isLowerArch={getToothByNumber(finding.tooth)?.arch === 'lower'}
              stackIndex={findingMarkerIndexes.get(finding.id) ?? 0}
              onFocusFinding={onFocusFinding}
            />
          )
        })}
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
  planning, onPlanChange,
  jawOpening,
  onJawOpeningChange,
  findings,
  selection,
  onSelectTooth,
  onSelectSurface,
  onFocusFinding,
}: DentalArch3DProps) {
  const [hoveredTooth, setHoveredTooth] = useState<FdiToothNumber | null>(null)
  const mode = planning ? 'proposed' : 'current'
  const [archView, setArchView] = useState('both')
  const [issues, setIssues] = useState<string[]>([])
  const [gumsVisible, setGumsVisible] = useState(true)
  const [labelsVisible, setLabelsVisible] = useState(true)
  const [delivery, setDelivery] = useState<'meshopt' | 'standard' | 'legacy'>()
  const [isolatedTooth, setIsolatedTooth] = useState<FdiToothNumber | null>(null)
  const hiddenTeeth = useMemo(
    () => new Set(fdiTeeth
      .filter((tooth) => isolatedTooth !== null && tooth.number !== isolatedTooth)
      .map((tooth) => tooth.number)),
    [isolatedTooth],
  )
  const selectedToothId = selection.kind === 'none' ? undefined : selection.tooth
  const infoTooth = selectedToothId ?? hoveredTooth

  function toggleToothIsolation() {
    if (!selectedToothId) {
      setIsolatedTooth(null)
      return
    }
    setHoveredTooth(null)
    setIsolatedTooth((current) => current === selectedToothId ? null : selectedToothId)
  }

  const infoToothFindings = findings.filter(
    (finding) => finding.tooth === infoTooth,
  )
  const statusLabels = [
    ...new Set(
      infoToothFindings.map(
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
        <div className="arch-tooth-info" aria-live="polite">
          <strong>{infoTooth ? 'Tooth ' + infoTooth : 'No tooth selected'}</strong>
          <span>
            {statusLabels.length > 0
              ? statusLabels.join(' · ')
              : 'No chart findings'}
          </span>
          {(selectedToothId || isolatedTooth) && delivery && delivery !== 'legacy' && (
            <button type="button" className="tooth-isolation-button" onClick={toggleToothIsolation}>
              {isolatedTooth && (!selectedToothId || isolatedTooth === selectedToothId)
                ? 'Show all teeth'
                : `Isolate tooth ${selectedToothId}`}
            </button>
          )}
        </div>
        <Canvas
          shadows="percentage"
          frameloop="demand"
          camera={{ position: dentalCamera.position, fov: dentalCamera.fov }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true }}
        >
          <DentalScene
            jawOpening={jawOpening}
            gumXray={!gumsVisible}
            hiddenTeeth={hiddenTeeth}
            onDelivery={setDelivery}
            onIssues={setIssues}
            archView={archView}
            findings={findings}
            selection={selection}
            hoveredTooth={hoveredTooth}
            onHoverTooth={setHoveredTooth}
            onSelectTooth={onSelectTooth}
            onSelectSurface={onSelectSurface}
            onFocusFinding={onFocusFinding}
            showFindingMarkers={labelsVisible}
          />
        </Canvas>
        <span className="orbit-instructions">Drag to rotate · Scroll to zoom</span>
        <div className="viewer-arch-controls">
          <div className="chart-region-actions model-comparison" role="group" aria-label="Visualization mode">
            {(['current', 'proposed'] as const).map((value) => (
              <button type="button" key={value} aria-pressed={mode === value}
                onClick={() => onPlanChange(value === 'proposed')}>
                {value === 'current' ? 'Current' : 'Proposed'}
              </button>
            ))}
          </div>
          <div className="arch-visibility" role="group" aria-label="Visible arches">
            {(['upper', 'lower'] as const).map((arch) => {
              const label = arch === 'upper' ? 'Upper' : 'Lower'
              const visible = archView === 'both' || archView === arch
              return (
                <button key={arch} type="button" aria-label={label + ' arch'} aria-pressed={visible}
                  aria-disabled={archView === arch}
                  title={archView === arch ? 'One arch must remain visible' : (visible ? 'Hide ' : 'Show ') + label.toLowerCase() + ' arch'}
                  onClick={() => setArchView(current => current === arch ? current
                    : current !== 'both' ? 'both' : arch === 'upper' ? 'lower' : 'upper')}>
                  <span className="arch-icon-disc">
                    <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
                      <g transform={arch === 'lower' ? 'rotate(180 24 24)' : undefined}>
                        {[-1, 1].map(side => (
                          <g key={side} transform={side === -1 ? 'translate(48 0) scale(-1 1)' : undefined}
                            fill="white" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                            <path d="M25 6 Q29 5 32 8 L30 14 Q27 15 25 12 Z" />
                            <path d="M33 9 Q37 11 38 15 L34 18 L31 15 Z" />
                            <rect x="34" y="18" width="7" height="7" rx="2.5" transform="rotate(-15 37 21)" />
                            <rect x="35" y="26" width="8" height="7" rx="2.5" />
                            <rect x="35" y="34" width="8" height="8" rx="2.5" />
                            <path d="m38 29 2 1 m-2 7 2 2" strokeWidth="1" strokeLinecap="round" />
                          </g>
                        ))}
                      </g>
                    </svg>
                  </span>
                  {label}
                </button>
              )
            })}
          </div>
        </div>
        <div className="viewer-hud" aria-label="Dental viewer controls">
          <div className="viewer-toggle-list">
            <div className="viewer-toggle-row">
              <button
                type="button"
                className="viewer-toggle"
                role="switch"
                aria-label="Model labels"
                aria-checked={labelsVisible}
                onClick={() => setLabelsVisible((visible) => !visible)}
              >
                <span />
              </button>
              <span>Labels</span>
            </div>
            <div className="viewer-toggle-row">
              <button
                type="button"
                className="viewer-toggle"
                role="switch"
                aria-label="Gums visible"
                aria-checked={gumsVisible}
                onClick={() => setGumsVisible((visible) => !visible)}
              >
                <span />
              </button>
              <span>Gingival</span>
            </div>
            <div className="viewer-toggle-row">
              <button
                type="button"
                className="viewer-toggle"
                role="switch"
                aria-label="Jaw opening"
                aria-checked={jawOpening > 0}
                onClick={() => onJawOpeningChange(jawOpening > 0 ? 0 : 35)}
              >
                <span />
              </button>
              <span>Jaw Opening</span>
            </div>
          </div>
        </div>
      </div>
      {issues.length > 0 && (
        <div className="viewer-chart-notices" role="status" aria-label="3D visualization limitations">
          {issues.map((message) => <div key={message}>{message}</div>)}
        </div>
      )}
    </section>
  )
}
