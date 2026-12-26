import { Group, Mesh } from 'three'
import type { Object3D } from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { bindMolaris, frameFor } from './molaris-v7/molaris.mjs'
import { fdiTeeth, getToothByNumber } from '../data/fdiTeethData.ts'
import type { DentalArch, DentalTooth, FdiToothNumber } from '../types/dental.ts'
import type { DentalModelConfig } from './dentalModelConfig.ts'

const SCAN_TO_FDI = [
  '18', '17', '16', '15', '14', '13', '12', '11',
  '21', '22', '23', '24', '25', '26', '27', '28',
  '38', '37', '36', '35', '34', '33', '32', '31',
  '41', '42', '43', '44', '45', '46', '47', '48',
] satisfies readonly FdiToothNumber[]

export function isWithin(object: Object3D, parent: Object3D) {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (node === parent) return true
  }
  return false
}

function hasMesh(root: Object3D) {
  let found = false
  root.traverse((node) => { if (node instanceof Mesh) found = true })
  return found
}

function validateMetadata(node: Object3D, name: string, tooth: DentalTooth) {
  const expected = {
    toothId: tooth.number,
    fdiNumber: tooth.number,
    universalNumber: tooth.universalNumber,
    arch: tooth.arch,
    quadrant: tooth.quadrant,
    toothType: tooth.type,
  }
  for (const [key, value] of Object.entries(expected)) {
    if (node.userData[key] !== value) {
      throw new Error(`${name} must declare ${key} = ${JSON.stringify(value)}.`)
    }
  }
  if (node.userData.originalObjectName !== undefined && typeof node.userData.originalObjectName !== 'string') {
    throw new Error(`${name} originalObjectName must be a string.`)
  }
}

export function prepareDentalModel<T = undefined>(gltf: Pick<GLTF, 'scene'> & Partial<Pick<GLTF, 'parser'>>, config: DentalModelConfig, atRest?: (root: Group) => T) {
  const { format, version, scale, jawPivot } = config
  if (version !== 1 || (format !== 'legacy-scan' && format !== 'direct-fdi')) {
    throw new Error('Unsupported dental model format or version.')
  }
  if (config.url === '/dental-arch.glb' && format !== 'legacy-scan') {
    throw new Error('The bundled dental-arch.glb requires legacy-scan format.')
  }
  if (!Number.isFinite(scale) || scale <= 0 || jawPivot.length !== 3 || !jawPivot.every(Number.isFinite)) {
    throw new Error('The dental model requires a positive scale and a finite jaw pivot.')
  }

  const direct = format === 'direct-fdi'
  const scene = gltf.scene.clone(true)
  const phase7 = config.contract === 'molaris-v7'
  if (phase7 && !direct) throw new Error('The Molaris v7 contract requires direct FDI.')
  const binding = phase7 ? bindMolaris(scene) : undefined
  const names = new Map<Object3D, string>()
  const sourceNodes: Object3D[] = []
  gltf.scene.traverse((node) => sourceNodes.push(node))
  scene.traverse((node) => {
    const source = sourceNodes[names.size]
    const index = gltf.parser?.associations.get(source)?.nodes
    // GLTFLoader disambiguates duplicate names. Validate the actual exported names.
    const exportedName = index === undefined ? undefined : gltf.parser?.json.nodes[index]?.name
    names.set(node, gltf.parser ? exportedName ?? '' : source.userData.name ?? source.name)
  })

  function requiredNode(name: string, meshRequired = false) {
    const matches = [...names].filter(([, exported]) => direct
      ? exported === name
      : exported.toLowerCase() === name.toLowerCase())
    if (matches.length !== 1 || (meshRequired && !hasMesh(matches[0][0]))) {
      throw new Error(`Expected one ${name}${meshRequired ? ' with mesh geometry' : ''} in the dental model.`)
    }
    return matches[0][0]
  }

  const upperBase = requiredNode(phase7 ? 'Upper' : direct ? 'UpperArch' : 'Maxilla', !direct)
  const lowerBase = requiredNode(phase7 ? 'Lower' : direct ? 'LowerArch' : 'Mandible', !direct)
  if (isWithin(upperBase, lowerBase) || isWithin(lowerBase, upperBase)) {
    throw new Error('Upper and lower arches must be separate.')
  }
  const upperGingiva = direct ? requiredNode(phase7 ? 'Upper_Gingiva' : 'Gingiva_Upper', true) : upperBase
  const lowerGingiva = direct ? requiredNode(phase7 ? 'Lower_Gingiva' : 'Gingiva_Lower', true) : lowerBase
  if (!isWithin(upperGingiva, upperBase) || !isWithin(lowerGingiva, lowerBase)) {
    throw new Error('Each gingiva must belong to its matching arch.')
  }

  const toothRoots = new Map<FdiToothNumber, Object3D>()
  for (const [node, name] of names) {
    const match = (direct ? /^Tooth_(\d{2})$/ : /^Tooth_(\d{2})$/i).exec(name)
    const hasIdentity = ['toothId', 'fdiNumber'].some((key) => Object.hasOwn(node.userData, key))
    if (!match) {
      if (direct && (hasIdentity || /^tooth_/i.test(name))) {
        throw new Error(`Invalid tooth root name "${name}".`)
      }
      continue
    }
    const fdi = direct ? match[1] : SCAN_TO_FDI[Number(match[1]) - 1]
    const tooth = fdi ? getToothByNumber(fdi) : undefined
    if (!tooth || toothRoots.has(tooth.number) || !hasMesh(node)) {
      throw new Error(`Invalid, duplicate or empty tooth root "${name}".`)
    }
    if (direct) {
      if (binding) {
        const data = node.userData
        if (binding.teeth.get(`Tooth_${tooth.number}`) !== node ||
          data.fdiNumber !== Number(tooth.number) || data.universalNumber !== tooth.universalNumber ||
          data.arch !== tooth.arch || data.quadrant !== tooth.quadrant || frameFor(node).patientSide !== tooth.side) {
          throw new Error(`Molaris v7 metadata disagrees with the catalogue for ${name}.`)
        }
      } else {
        validateMetadata(node, name, tooth)
      }
      const arch = tooth.arch === 'upper' ? upperBase : lowerBase
      const gingiva = tooth.arch === 'upper' ? upperGingiva : lowerGingiva
      if (node === arch || !isWithin(node, arch) || isWithin(node, gingiva) || isWithin(gingiva, node)) {
        throw new Error(`${name} must belong to its matching arch outside the gingiva.`)
      }
    } else if (hasIdentity) {
      throw new Error(`${name} declares FDI metadata but the model is configured as legacy-scan.`)
    }
    toothRoots.set(tooth.number, node)
  }
  if (direct) {
    const missing = fdiTeeth.filter(({ number }) => !toothRoots.has(number))
    if (missing.length) throw new Error(`Missing FDI teeth: ${missing.map(({ number }) => number).join(', ')}.`)
  }

  const toothMeshes = new Map<Object3D, FdiToothNumber>()
  for (const [fdi, root] of toothRoots) {
    root.traverse((node) => {
      if (!(node instanceof Mesh)) return
      if (toothMeshes.has(node)) throw new Error('Tooth roots must not be nested.')
      toothMeshes.set(node, fdi)
    })
  }

  const renderer = atRest?.(scene)
  scene.scale.multiplyScalar(scale)
  scene.updateMatrixWorld(true)
  const upperArch = new Group()
  const lowerJawPivot = new Group()
  lowerJawPivot.position.set(...jawPivot)
  upperArch.attach(upperBase)
  lowerJawPivot.attach(lowerBase)
  if (!direct) {
    for (const [fdi, root] of toothRoots) {
      const arch: DentalArch = getToothByNumber(fdi)!.arch
      const base = arch === 'upper' ? upperBase : lowerBase
      if (!isWithin(root, base)) (arch === 'upper' ? upperArch : lowerJawPivot).attach(root)
    }
  }

  return { renderer, upperArch, lowerJawPivot, upperGingiva, lowerGingiva, toothRoots, toothMeshes }
}

export function setDentalVisibility(
  model: Pick<ReturnType<typeof prepareDentalModel>, 'toothRoots' | 'upperGingiva' | 'lowerGingiva'>,
  hiddenTeeth: ReadonlySet<FdiToothNumber>,
  hiddenGingiva: ReadonlySet<DentalArch>,
) {
  model.toothRoots.forEach((root, id) => { root.visible = !hiddenTeeth.has(id) })
  model.upperGingiva.visible = !hiddenGingiva.has('upper')
  model.lowerGingiva.visible = !hiddenGingiva.has('lower')
}
