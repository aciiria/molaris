import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Mesh, Raycaster, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { getToothByNumber } from '../src/data/fdiTeethData.ts'
import { activeDentalModel } from '../src/viewer/dentalModelConfig.ts'
import { prepareDentalModel, setDentalVisibility } from '../src/viewer/prepareDentalModel.ts'
import { getChartSurfaceForHit, pickPhase7Surface } from '../src/viewer/phase7Picking.ts'
import { bindMolaris, frameFor } from '../src/viewer/molaris-v7/molaris.mjs'

const assetDirectory = new URL('../public/dental/v7/', import.meta.url)
const mapping = JSON.parse(await readFile(new URL('mapping.json', assetDirectory), 'utf8'))
const compressed = await parse('molaris.glb', true)
const standard = await parse('molaris-v06.glb', false)

async function parse(filename, meshopt) {
  const bytes = await readFile(new URL(filename, assetDirectory))
  const loader = new GLTFLoader()
  if (meshopt) loader.setMeshoptDecoder(MeshoptDecoder)
  return loader.parseAsync(Uint8Array.from(bytes).buffer, '')
}

function meshesOf(node) {
  const meshes = []
  node.traverse((child) => { if (child instanceof Mesh) meshes.push(child) })
  return meshes
}

// Aim at the facial crown from outside the arch. Vary height and angle to
// avoid adjacent teeth or gingiva obscuring a particular sampling point.
function findVisibleCrown(root, sceneMeshes, id) {
  const frame = frameFor(root)
  for (const height of [0.55, 0.65, 0.45, 0.75, 0.85]) {
    for (const angle of [0, 0.25, -0.25, 0.5, -0.5]) {
      const origin = new Vector3(...frame.origin)
      const coronal = new Vector3(...frame.coronal)
      const target = root.localToWorld(origin.clone().addScaledVector(coronal, frame.height * height))
      const from = root.localToWorld(origin
        .addScaledVector(coronal, frame.height * (height + angle))
        .addScaledVector(new Vector3(...frame.facial), 1)
        .addScaledVector(new Vector3(...frame.mesial), angle))
      const ray = new Raycaster(from, target.sub(from).normalize())
      const hit = pickPhase7Surface(ray.intersectObjects(sceneMeshes, false))
      if (hit?.fdi === id && hit.material === 'enamel') return { ray, hit }
    }
  }
}

test('delivery variants produce the same tooth geometry and authored material colours', () => {
  const a = bindMolaris(compressed.scene)
  const b = bindMolaris(standard.scene)
  assert.equal(a.teeth.size, 32)
  assert.equal(b.teeth.size, 32)
  let triangles = 0
  for (const [key, tooth] of a.teeth) {
    const other = b.teeth.get(key)
    assert.deepEqual(tooth.userData, other.userData)
    const meshes = meshesOf(tooth)
    assert.equal(meshes.length, 2)
    for (const [i, mesh] of meshes.entries()) {
      const counterpart = meshesOf(other)[i]
      assert.deepEqual(mesh.geometry.index.array, counterpart.geometry.index.array)
      for (const name of ['position', 'normal', 'color']) {
        assert.deepEqual(mesh.geometry.getAttribute(name)?.array, counterpart.geometry.getAttribute(name)?.array)
      }
      assert.equal(mesh.material.name, counterpart.material.name)
      assert.deepEqual(mesh.material.color, counterpart.material.color)
      triangles += mesh.geometry.index.count / 3
    }
  }
  for (const arch of ['Upper', 'Lower']) {
    triangles += meshesOf(a.gums[arch]).reduce((sum, mesh) => sum + mesh.geometry.index.count / 3, 0)
  }
  assert.equal(triangles, 232646)
})

const model = prepareDentalModel(compressed, activeDentalModel)
const allMeshes = [model.upperArch, model.lowerJawPivot].flatMap(meshesOf)
model.upperArch.updateMatrixWorld(true)
model.lowerJawPivot.updateMatrixWorld(true)

for (const row of mapping.teeth) {
  test('FDI '+row.fdiNumber+' is independently pickable, hideable and restorable', () => {
    const id = String(row.fdiNumber)
    const tooth = getToothByNumber(id)
    const root = model.toothRoots.get(id)
    assert.equal(root.name, row.toothId)
    assert.equal(root.userData.universalNumber, tooth.universalNumber)
    assert.equal(root.userData.originalObjectName, row.originalObjectName)
    assert.deepEqual(frameFor(root), row.surfaceFrame)
    const visible = findVisibleCrown(root, allMeshes, row.fdiNumber)
    assert.ok(visible, 'expected an unobstructed ray to the visible crown')
    const { ray, hit } = visible
    assert.equal(hit.patientSide, tooth.side)
    if (hit.region !== 'cervical') assert.ok(tooth.surfaces.includes(getChartSurfaceForHit(tooth, hit)))
    setDentalVisibility(model, new Set([id]), new Set())
    try {
      assert.notEqual(pickPhase7Surface(ray.intersectObjects(allMeshes, false))?.fdi, row.fdiNumber)
    } finally {
      setDentalVisibility(model, new Set(), new Set())
    }
    assert.equal(pickPhase7Surface(ray.intersectObjects(allMeshes, false))?.fdi, row.fdiNumber)
  })
}

test('crown labels map to chart codes while cervical and root retain whole-tooth selection', () => {
  const row = getToothByNumber('11')
  for (const [region, code] of [
    ['labial', 'B'], ['palatal', 'L'], ['mesial', 'M'], ['distal', 'D'], ['incisal', 'I'],
    ['cervical', undefined], ['root', undefined],
  ]) {
    assert.equal(getChartSurfaceForHit(row, { region }), code)
  }
  const posterior = getToothByNumber('46')
  assert.equal(getChartSurfaceForHit(posterior, { region: 'occlusal' }), 'O')
  assert.equal(getChartSurfaceForHit(posterior, { region: 'lingual' }), 'L')
  assert.equal(getChartSurfaceForHit(posterior, { region: 'buccal' }), 'B')
})
