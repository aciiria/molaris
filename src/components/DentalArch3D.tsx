import { useEffect, useMemo, useRef, useState } from 'react'
import type { ComponentRef } from 'react'
import { Canvas, useFrame, useLoader } from '@react-three/fiber'
import type { ThreeEvent } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  conditionCatalog,
  getChartCondition,
} from '../data/chartConditions'
import { getToothByNumber } from '../data/fdiTeethData'
import type {
  ChartConditionType,
  ChartFinding,
  DentalTooth,
  FdiToothNumber,
} from '../types/dental'

interface DentalArch3DProps {
  jawOpening: number
  onJawOpeningChange: (degrees: number) => void
  findings: readonly ChartFinding[]
  selectedTooth: DentalTooth
  onSelectTooth: (tooth: DentalTooth) => void
}

const MANDIBLE_HINGE_POSITION: [number, number, number] = [0, 0, 0.55]

const SCAN_TO_FDI = [
  '18', '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27', '28',
  '38', '37', '36', '35', '34', '33', '32', '31',
  '41', '42', '43', '44', '45', '46', '47', '48',
] satisfies readonly FdiToothNumber[]

type ToothInteraction = 'normal' | 'hovered' | 'selected'
type DentalArch = 'upper' | 'lower'

function getToothNumber(object: THREE.Object3D): FdiToothNumber | null {
  let current: THREE.Object3D | null = object
  while (current) {
    const match = /^Tooth_(\d{2})$/i.exec(current.name)
    if (match) {
      return SCAN_TO_FDI[Number(match[1]) - 1] ?? null
    }
    current = current.parent
  }
  return null
}

function isWithin(object: THREE.Object3D, parent: THREE.Object3D) {
  let current: THREE.Object3D | null = object
  while (current) {
    if (current === parent) return true
    current = current.parent
  }
  return false
}

function findNamedObject(scene: THREE.Object3D, name: string) {
  let result: THREE.Object3D | undefined
  scene.traverse((object) => {
    if (!result && object.name.toLowerCase() === name.toLowerCase()) {
      result = object
    }
  })
  return result
}

function getPrimaryCondition(
  conditions: readonly ChartConditionType[],
): ChartConditionType | undefined {
  const priority: readonly ChartConditionType[] = [
    'missing',
    'implant',
    'retained-root',
    'crown',
    'filling',
    'caries',
    'fracture',
    'root-canal-treated',
    'impacted',
    'unerupted',
  ]
  return priority.find((condition) => conditions.includes(condition))
}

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
    'jawOpening' | 'findings' | 'selectedTooth' | 'onSelectTooth'
  > {
  gumXray: boolean
  hoveredTooth: FdiToothNumber | null
  onHoverTooth: (tooth: FdiToothNumber | null) => void
}

function DentalScene({
  jawOpening,
  gumXray,
  findings,
  selectedTooth,
  hoveredTooth,
  onHoverTooth,
  onSelectTooth,
}: DentalSceneProps) {
  const gltf = useLoader(GLTFLoader, '/dental-arch.glb')
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const upperArchRef = useRef<THREE.Group>(null)
  const lowerArchRef = useRef<THREE.Group>(null)
  const archOpacity = useRef({ upper: 1, lower: 1 })
  const model = useMemo(() => {
    const scene = gltf.scene.clone(true)
    const maxilla = findNamedObject(scene, 'Maxilla')
    const mandible = findNamedObject(scene, 'Mandible')

    if (!maxilla) {
      throw new Error('The dental-arch.glb scan is missing its Maxilla mesh.')
    }
    if (!mandible) {
      throw new Error('The dental-arch.glb scan is missing its Mandible mesh.')
    }

    const upperArch = new THREE.Group()
    upperArch.name = 'UpperArch'
    const lowerJawPivot = new THREE.Group()
    lowerJawPivot.name = 'MandibleJawPivot'
    lowerJawPivot.position.set(...MANDIBLE_HINGE_POSITION)
    scene.updateMatrixWorld(true)
    scene.add(upperArch)
    scene.add(lowerJawPivot)
    upperArch.updateMatrixWorld(true)
    lowerJawPivot.updateMatrixWorld(true)
    upperArch.attach(maxilla)
    lowerJawPivot.attach(mandible)

    for (let index = 1; index <= 16; index += 1) {
      const tooth = findNamedObject(scene, `Tooth_${String(index).padStart(2, '0')}`)
      if (tooth && !isWithin(tooth, maxilla)) {
        upperArch.attach(tooth)
      }
    }

    for (let index = 17; index <= 32; index += 1) {
      const tooth = findNamedObject(scene, `Tooth_${String(index).padStart(2, '0')}`)
      if (tooth && !isWithin(tooth, mandible)) {
        lowerJawPivot.attach(tooth)
      }
    }

    return { upperArch, maxilla, lowerJawPivot }
  }, [gltf.scene])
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
    const conditions = new Map<FdiToothNumber, ChartConditionType[]>()
    for (const finding of findings) {
      const toothFindings = conditions.get(finding.tooth) ?? []
      if (!toothFindings.includes(finding.condition)) {
        toothFindings.push(finding.condition)
      }
      conditions.set(finding.tooth, toothFindings)
    }
    return conditions
  }, [findings])

  useEffect(() => {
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

        const toothNumber = getToothNumber(object)
        if (toothNumber) {
          const condition = getPrimaryCondition(
            toothConditions.get(toothNumber) ?? [],
          )
          const interaction: ToothInteraction =
            selectedTooth.number === toothNumber
              ? 'selected'
              : hoveredTooth === toothNumber
                ? 'hovered'
                : 'normal'
          object.material =
            toothMaterials.get(
              `${getToothByNumber(toothNumber)?.arch ?? 'upper'}:${condition ?? 'healthy'}:${interaction}`,
            ) ?? mandibleMaterial
        } else if (isWithin(object, model.maxilla)) {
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
    selectedTooth.number,
    toothConditions,
    toothMaterials,
    hoveredTooth,
  ])

  useEffect(
    () => () => {
      gumMaterial.dispose()
      mandibleMaterial.dispose()
      toothMaterials.forEach((material) => material.dispose())
    },
    [gumMaterial, mandibleMaterial, toothMaterials],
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

  const handlePointerOver = (event: ThreeEvent<PointerEvent>) => {
    const toothNumber = getToothNumber(event.object)
    if (!toothNumber) return
    event.stopPropagation()
    onHoverTooth(toothNumber)
  }

  const handlePointerOut = (event: ThreeEvent<PointerEvent>) => {
    if (!getToothNumber(event.object)) return
    event.stopPropagation()
    onHoverTooth(null)
  }

  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    const toothNumber = getToothNumber(event.object)
    const tooth = toothNumber ? getToothByNumber(toothNumber) : undefined
    if (!tooth) return
    event.stopPropagation()
    onSelectTooth(tooth)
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
      <group
        ref={upperArchRef}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <primitive object={model.upperArch} />
      </group>
      <group
        ref={lowerArchRef}
        onClick={handleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <primitive object={model.lowerJawPivot} />
      </group>
      <OrbitControls
        ref={controls}
        makeDefault
        target={[0, 0.15, 0]}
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
  selectedTooth,
  onSelectTooth,
}: DentalArch3DProps) {
  const [hoveredTooth, setHoveredTooth] = useState<FdiToothNumber | null>(null)
  const [gumXray, setGumXray] = useState(false)
  const infoTooth = hoveredTooth ?? selectedTooth.number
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

      <div className="dental-3d-stage">
        <div className="arch-view-label arch-view-upper">
          <span>UPPER</span>
          <strong>Maxilla</strong>
        </div>
        <div className="arch-view-label arch-view-lower">
          <span>LOWER</span>
          <strong>Mandible</strong>
        </div>
        <div className="arch-tooth-info" aria-live="polite">
          <strong>Tooth {infoTooth}</strong>
          <span>
            {statusLabels.length > 0
              ? statusLabels.join(' · ')
              : 'No chart findings'}
          </span>
        </div>
        <Canvas
          shadows
          camera={{ position: [0, 0.3, -2.5], fov: 35 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true }}
        >
          <DentalScene
            jawOpening={jawOpening}
            gumXray={gumXray}
            findings={findings}
            selectedTooth={selectedTooth}
            hoveredTooth={hoveredTooth}
            onHoverTooth={setHoveredTooth}
            onSelectTooth={onSelectTooth}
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
        </div>
      </div>

    </section>
  )
}
