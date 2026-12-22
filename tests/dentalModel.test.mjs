import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { fdiTeeth, getToothByNumber } from '../src/data/fdiTeethData.ts'
import { legacyDentalModel } from '../src/viewer/dentalModelConfig.ts'
import { isWithin, prepareDentalModel } from '../src/viewer/prepareDentalModel.ts'
import { applyAuthoredToothAppearance, cloneAuthoredMaterials } from '../src/viewer/authoredMaterials.ts'

const directConfig = {
  version: 1,
  format: 'direct-fdi',
  url: '/test-fdi.glb',
  scale: 2,
  jawPivot: [0, 0, 0.55],
}

function makeFixture(mutate = () => {}) {
  const nodes = [
    { name: 'UpperArch', children: [2] },
    { name: 'LowerArch', children: [3] },
    { name: 'Gingiva_Upper', mesh: 0 },
    { name: 'Gingiva_Lower', mesh: 0 },
  ]
  // Deliberately reverse export order to exercise identity-based indexing.
  for (const tooth of [...fdiTeeth].reverse()) {
    const index = nodes.length
    nodes[tooth.arch === 'upper' ? 0 : 1].children.push(index)
    const { number, universalNumber, arch, quadrant, type } = tooth
    nodes.push({
      name: 'Tooth_' + number,
      children: [index + 1, index + 2],
      translation: [0.1, arch === 'upper' ? 0.25 : -0.25, 0],
      extras: { toothId: number, fdiNumber: number, universalNumber, arch, quadrant, toothType: type },
    }, { name: 'Crown_' + number, mesh: 0 }, { name: 'Root_' + number, mesh: 0 })
  }
  mutate(nodes)
  const vertexBytes = 36
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0, 1] }],
    nodes,
    meshes: [{ primitives: [
      { attributes: { POSITION: 0 }, material: 0 },
      { attributes: { POSITION: 0 }, material: 1 },
    ] }],
    materials: [
      { name: 'Enamel', pbrMetallicRoughness: { baseColorFactor: [0.9, 0.8, 0.7, 1] } },
      { name: 'Cementum', pbrMetallicRoughness: { baseColorFactor: [0.5, 0.4, 0.3, 1] } },
    ],
    buffers: [{ byteLength: vertexBytes }],
    bufferViews: [{ buffer: 0, byteLength: vertexBytes }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
  }
  const json = Buffer.from(JSON.stringify(gltf))
  const paddedLength = Math.ceil(json.length / 4) * 4
  const glb = Buffer.alloc(28 + paddedLength + vertexBytes)
  glb.write('glTF')
  glb.writeUInt32LE(2, 4)
  glb.writeUInt32LE(glb.length, 8)
  glb.writeUInt32LE(paddedLength, 12)
  glb.write('JSON', 16)
  glb.fill(32, 20, 20 + paddedLength)
  json.copy(glb, 20)
  glb.writeUInt32LE(vertexBytes, 20 + paddedLength)
  glb.writeUInt32LE(0x004e4942, 24 + paddedLength)
  glb.writeFloatLE(1, 28 + paddedLength + 12)
  glb.writeFloatLE(1, 28 + paddedLength + 28)
  return new GLTFLoader().parseAsync(glb.buffer, '')
}

function findNode(nodes, name) {
  return nodes.find((node) => node.name === name)
}

test('bundled legacy GLB keeps the 16 upper teeth and legacy aliases', async () => {
  const bytes = await readFile(new URL('../public/dental-arch.glb', import.meta.url))
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  const model = prepareDentalModel(gltf, legacyDentalModel)
  assert.equal(model.toothRoots.size, 16)
  assert.equal(model.toothRoots.get('23').name, 'Tooth_11')
  assert.equal(model.toothRoots.get('28').name, 'Tooth_16')
  assert.equal(model.toothRoots.has('36'), false)
  assert.ok(isWithin(model.lowerGingiva, model.lowerJawPivot))
  assert.ok(isWithin(model.toothRoots.get('11'), model.upperArch))
  assert.throws(() => prepareDentalModel(gltf, { ...directConfig, url: legacyDentalModel.url }), /requires legacy-scan/)
})

test('direct FDI GLB indexes all 32 roots and handles child primitives and authored materials', async () => {
  const gltf = await makeFixture()
  const model = prepareDentalModel(gltf, directConfig)
  assert.equal(model.toothRoots.size, 32)
  for (const [fdi, root] of model.toothRoots) {
    assert.equal(root.name, 'Tooth_' + fdi)
    assert.equal(isWithin(root, model.lowerJawPivot), getToothByNumber(fdi).arch === 'lower')
    root.traverse((node) => {
      if (node instanceof Mesh) assert.equal(model.toothMeshes.get(node), fdi)
    })
  }
  assert.equal(model.toothMeshes.size, 32 * 4)
  assert.equal(model.toothMeshes.has(model.lowerGingiva), false)
  const upper = model.toothRoots.get('11')
  const lower = model.toothRoots.get('31')
  assert.ok(Math.abs(lower.getWorldPosition(new Vector3()).y + 0.5) < 1e-6)
  const upperBefore = upper.getWorldPosition(new Vector3())
  const lowerBefore = lower.getWorldPosition(new Vector3())
  const gumBefore = model.lowerGingiva.getWorldPosition(new Vector3())
  model.lowerJawPivot.rotation.x = -0.6
  assert.deepEqual(upper.getWorldPosition(new Vector3()), upperBefore)
  assert.notDeepEqual(lower.getWorldPosition(new Vector3()), lowerBefore)
  assert.notDeepEqual(model.lowerGingiva.getWorldPosition(new Vector3()), gumBefore)

  const bindings = cloneAuthoredMaterials(model.upperArch)
  const toothMaterials = bindings.filter(({ mesh }) => model.toothMeshes.get(mesh) === '11')
  assert.deepEqual(new Set(toothMaterials.map(({ source }) => source.name)), new Set(['Enamel', 'Cementum']))
  for (const { source, material } of toothMaterials) {
    assert.ok(material instanceof MeshStandardMaterial)
    assert.notEqual(material, source)
    const original = source.color.clone()
    applyAuthoredToothAppearance(material, source, '#cc0000', 'selected')
    assert.notDeepEqual(material.color, original)
    assert.equal(material.emissiveIntensity, 0.42)
    assert.deepEqual(source.color, original)
    applyAuthoredToothAppearance(material, source, undefined, 'normal')
    assert.deepEqual(material.color, original)
    assert.deepEqual(material.emissive, source.emissive)
  }
})

for (const [label, mutate, error] of [
  ['rejects duplicate exported names after GLTFLoader renames them', (nodes) => {
    const index = nodes.indexOf(findNode(nodes, 'Tooth_12'))
    nodes[index] = { ...nodes[index], name: 'Tooth_11', extras: findNode(nodes, 'Tooth_11').extras }
  }, /duplicate/],
  ['rejects a mismatched ID', (nodes) => { findNode(nodes, 'Tooth_16').extras.fdiNumber = '28' }, /fdiNumber/],
  ['rejects missing tooth metadata', (nodes) => { delete findNode(nodes, 'Tooth_11').extras.universalNumber }, /universalNumber/],
  ['rejects a missing tooth', (nodes) => {
    const index = nodes.indexOf(findNode(nodes, 'Tooth_11'))
    nodes[0].children = nodes[0].children.filter((child) => child !== index)
  }, /Missing FDI teeth: 11/],
  ['rejects a tooth under the wrong arch', (nodes) => {
    const index = nodes.indexOf(findNode(nodes, 'Tooth_11'))
    nodes[0].children = nodes[0].children.filter((child) => child !== index)
    nodes[1].children.push(index)
  }, /matching arch/],
  ['rejects an invalid tooth name', (nodes) => { findNode(nodes, 'Tooth_11').name = 'Tooth_01' }, /Invalid/],
  ['rejects missing gingiva', (nodes) => { nodes[2].name = 'Tissue' }, /Gingiva_Upper/],
]) {
  test('direct FDI ' + label, async () => {
    const gltf = await makeFixture(mutate)
    assert.throws(() => prepareDentalModel(gltf, directConfig), error)
  })
}

test('requires explicit supported version and format', async () => {
  const gltf = await makeFixture()
  assert.throws(() => prepareDentalModel(gltf, { ...directConfig, format: 'automatic' }), /format or version/)
  assert.throws(() => prepareDentalModel(gltf, { ...directConfig, version: 2 }), /format or version/)
  assert.throws(() => prepareDentalModel(gltf, { ...directConfig, scale: 0 }), /positive scale/)
  assert.throws(() => prepareDentalModel(gltf, { ...directConfig, format: 'legacy-scan' }), /Maxilla/)
})
