import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { translateChart } from '../src/viewer/clinical/chart.mjs'
import { projectChart } from '../src/viewer/clinical/projection.mjs'
import { createChartRenderer } from '../src/viewer/clinical/renderer.mjs'
import { conditionCatalog } from '../src/data/chartConditions.ts'

const file = (path) => readFile(new URL('../public/clinical/' + path, import.meta.url))
const plan = JSON.parse(await file('manifest.json'))
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
async function load(path) {
  const bytes = await file(path)
  return (await loader.parseAsync(Uint8Array.from(bytes).buffer, '')).scene
}
const read = async (path) => JSON.parse(gunzipSync(await file(path)))
const healthy = await load(plan.base)
const scene = createChartRenderer(healthy, plan, { load, read })
const site = (id) => scene.records.get(id)
const entry = (id, condition, options = {}) => ({ tooth: String(id), condition, surfaces: [], ...options })
function hasFilling(record, code) {
  const finish = record.group.children[0]?.children[0]?.geometry.attributes.restorationFinish
  const rule = Object.values(plan.findings).find(rule => rule.code === code)
  return finish?.array.some((value, i) => i % 2 === 0 &&
    value === Math.fround(rule.material.roughness) && finish.array[i + 1] === Math.fround(rule.material.metalness))
}
const cases = [
  ['caries', 'caries', { surfaces: ['M'] }],
  ['cervical', 'non-carious-lesion', { region: 'cervical' }],
  ['composite','filling', { material: 'composite', surfaces: ['D'] }],
  ['amalgam','filling', { material: 'amalgam', surfaces: ['M'] }],
  ['missing','missing'], ['fracture','fracture'], ['impacted','impacted'],
  ['implant','implant'], ['crown','crown'], ['rct','root-canal-treated'],
  ['apical','apical-infection'], ['retained','retained-root'], ['unerupted','unerupted'],
  ...[1,2,3].map((mobilityGrade) => ['grade' + mobilityGrade,'mobility',{ mobilityGrade }]),
]

const inspect = (ids = [], hidden = []) => scene.inspect({
  hidden: new Set(hidden.map(String)), selected: new Set(ids.map(String)), xray: false,
  opacity(material, alpha) { material.opacity = alpha },
})
inspect()
const update = async (...entries) => assert.deepEqual(await scene.reconcile(entries), [])

test('the existing chart reaches exactly the 16 Clinical Core findings', () => {
  assert.deepEqual(new Set(cases.map(([,id])=>id)), new Set(conditionCatalog.map(({id})=>id)))
  assert.deepEqual(new Set(cases.map(([code])=>code)), new Set(Object.values(plan.findings).map((f)=>f.code)))
  assert.equal(scene.records.size,32)
})

for (const [code, condition, values] of cases) {
  test('Clinical Core ' + code + ' across all permanent FDI sites', async () => {
    for (const [id, rec] of scene.records) {
      const item = entry(id,condition,values)
      const {sites,issues} = translateChart([item],plan)
      if (code === 'impacted' && id % 10 !== 8) {
        assert.equal(sites.size,0)
        assert.equal(issues.length,1)
        continue
      }
      assert.equal(plan.findings[sites.get(id)[0].finding].code,code)
      const matrix = rec.node.matrix.clone()
      await update(item)
      if (code.startsWith('grade')) {
        assert.ok(scene.tick(0.17))
        assert.ok(!matrix.equals(rec.node.matrix))
      } else if (code === 'missing') assert.equal(rec.node.visible,false)
      else if (code === 'impacted' || code === 'unerupted') {
        assert.notEqual(rec.mode,'erupted')
        assert.ok(!matrix.equals(rec.node.matrix))
      } else {
        assert.ok(rec.group.children.length > 0,id)
        assert.equal(rec.group.parent,rec.node)
        if (code === 'composite' || code === 'amalgam') {
          assert.ok(hasFilling(rec, code))
        }
        if (code === 'implant') assert.ok(rec.base.every((mesh) => !mesh.visible))
        if (code === 'crown') assert.deepEqual(rec.base.map((mesh)=>mesh.visible),[false,true])
      }
      await update()
      assert.equal(rec.node.visible,true)
      assert.equal(rec.mode,'erupted')
      assert.ok(matrix.equals(rec.node.matrix))
      assert.ok(rec.base.every((mesh)=>mesh.visible))
      assert.equal(rec.node.children.length,3)
      assert.equal(rec.group.children.length,0)
    }
  })
}

test('manifest surfaces retain the patient side, including explicit unsupported locations', () => {
  for (const [id, rec] of scene.records) {
    const { face, oral, edge } = rec.d.frame
    const result = translateChart([entry(id,'caries',{ surfaces: ['M','D','B','L',edge === 'incisal' ? 'I':'O'] })],plan)
    assert.deepEqual(result.issues,[])
    assert.deepEqual(result.sites.get(id)[0].surfaces, ['mesial','distal',face,oral,edge].sort())
  }
  const mixed = translateChart([entry(11,'fracture',{ surfaces:['B','I'] })],plan)
  assert.deepEqual(mixed.sites.get(11)[0].surfaces,['incisal'])
  assert.ok(mixed.issues[0].includes(plan.sites.Tooth_11.frame.face))
  for (const item of [entry(11,'caries',{region:'root',rootSurface:'D'}),
    entry(11,'filling',{material:'amalgam',region:'root'}),entry(16,'caries',{region:'cervical'}),
    entry(11,'filling',{material:'gic'}),entry(1,'implant')]) {
    const result = translateChart([item],plan)
    assert.equal(result.issues.length,1)
    assert.equal(result.sites.size,0)
  }
})


test('connected MO, DO, MOD and disjoint mixed restorations use the correct site', async () => {
  for (const [surfaces,code] of [[['M','O'],'MO'],[['O','D'],'DO'],[['D','O','M'],'MOD']]) {
    await update(...surfaces.map((key) => entry(16,'caries',{surfaces:[key]})))
    assert.ok(site(16).group.children[0].children.some((mesh)=>mesh.name.includes('_'+code+'_')))
    assert.equal(site(16).group.children.length,1)
  }
  const opposite = ['amalgam','composite'].map((material,index) =>
    entry(16,'filling',{ material, surfaces:[index ? 'M':'D'] }))
  await update(...opposite)
  assert.ok(hasFilling(site(16), 'amalgam'))
  assert.ok(hasFilling(site(16), 'composite'))
  const other = site(16).group
  await update(...opposite,entry(15,'implant'))
  assert.equal(other,site(16).group)
  await update()
  assert.equal(other.parent,null)
  assert.equal(site(15).base[1].visible,true)
})

test('overlapping edits and incompatible replacements are reported and do not leave stale anatomy',async()=>{
  const lesion = entry(16,'caries',{ surfaces:['O'] })
  await update(lesion)
  for(const conflict of [entry(16,'crown'),entry(16,'filling',{ surfaces:['O'], material:'amalgam' })]){
    const errors=await scene.reconcile([lesion,conflict,entry(26,'implant')])
    assert.equal(errors.length,1)
    assert.match(errors[0],/16/)
    assert.ok(site(16).base.every((mesh)=>mesh.visible))
    assert.ok(site(26).group.children.length>=2)
  }
  await update()
})

test('selected RCT, crown, lesion and grade coexist and reset independently', async()=>{
  const combined=['crown','root-canal-treated','apical-infection','mobility'].map((code) =>
    entry(36,code,{mobilityGrade:2}))
  await update(...combined)
  const record=site(36)
  assert.equal(record.group.children.length,4)
  const lesion=record.group.getObjectByName('Apical_36')
  const original=lesion.material.opacity
  inspect([36])
  assert.ok(record.base[1].material.opacity < 1)
  assert.equal(lesion.material.opacity,original)
  assert.ok(healthy.getObjectByName('Lower_Gingiva').material.opacity < 1)
  assert.equal(healthy.getObjectByName('Upper_Gingiva').material.opacity,1)
  inspect([],[36])
  assert.equal(record.node.visible,false)
  inspect()
  assert.equal(record.node.visible,true)
  assert.equal(record.base[1].material.opacity,1)
  await update(...combined.slice(0,2))
  assert.equal(record.group.children.length,3)
  assert.equal(scene.tick(0.3),false)
  await update()
  assert.equal(healthy.getObjectByName('Lower_Gingiva').material.opacity,1)
})

test('planned entries never mutate the observations and a view switch restores current geometry',async()=>{
  const items=Object.freeze([
    Object.freeze(entry(12,'caries',{surfaces:['M']})),
    Object.freeze(entry(12,'crown',{recordKind:'planned'})),
    Object.freeze(entry(16,'implant',{recordKind:'planned',status:'deferred'})),
  ])
  const current = projectChart(items,'current')
  assert.deepEqual(current,[items[0]])
  await update(...current)
  assert.ok(site(12).group.children[0].name.includes('Loss'))
  await update(...projectChart(items,'proposed'))
  assert.equal(site(12).base[1].visible,true)
  assert.equal(site(12).group.children.length,2)
  assert.equal(site(16).base[0].visible,true)
  await update(...projectChart(items,'healthy'))
  assert.ok(site(12).base.every((mesh)=>mesh.visible))
  await update(...structuredClone(projectChart(items,'current')))
  assert.ok(site(12).group.children[0].name.includes('Loss'))
  await update()
})

test('newer chart wins even when a removed site finishes loading after reset',async()=>{
  let resume
  const gate=new Promise((done)=>{ resume=done })
  const viewer=createChartRenderer(healthy.clone(true),plan,{load:async(path)=>{await gate; return load(path)},read})
  const old=viewer.reconcile([entry(44,'implant')])
  const next=viewer.reconcile([entry(44,'missing')])
  assert.deepEqual(await next,[])
  resume()
  assert.equal(await old,undefined)
  assert.equal(viewer.records.get(44).node.visible,false)
  assert.equal(viewer.records.get(44).group.children.length,0)
  await viewer.reconcile([])
  assert.equal(viewer.records.get(44).node.visible,true)
  viewer.dispose()
})


test('every allowed individual surface resolves through its original geometry and manifest patch', async () => {
  const codes = { mesial:'M', distal:'D', incisal:'I', occlusal:'O', MO:'MO', DO:'DO', MOD:'MOD' }
  let checked = 0
  for (const [id, record] of scene.records) {
    const { face, oral } = record.d.frame
    const mapping = { ...codes, [face]:'B', [oral]:'L' }
    for (const [code, condition, options] of cases.slice(0,6)) {
      for (const surface of record.d.surfaces[code] ?? []) {
        const target = surface === 'root' ? { region:'root', rootSurface:'B', surfaces:[] }
          : { surfaces:[...mapping[surface]], region:undefined }
        await update(entry(id,condition,{...options,...target}))
        if (condition === 'filling') {
          assert.ok(hasFilling(record, code))
        } else {
          const expected = record.d.patches.find((patch) => patch.surface === surface && patch.condition === code)
          assert.ok(record.group.children[0].children.some((mesh) => mesh.userData.lesionId === expected.id))
        }
        checked++
      }
    }
  }
  await update()
  assert.equal(checked,Object.values(plan.sites).flatMap((d)=>Object.values(d.surfaces).flat()).length)
})

test('arch pose conflicts are order-independent, hidden anatomy and gums restore on removal', async()=>{
  const items = [entry(18,'impacted'), entry(17,'unerupted')]
  const gum = healthy.getObjectByName('Upper_Gingiva')
  const original = gum.geometry
  await update(items[0])
  assert.ok(gum.material.opacity < 1)
  for(const pair of [items, [...items].reverse()]) {
    const errors = await scene.reconcile(pair)
    assert.ok(errors.some((message)=>message.includes('18') && message.includes('17')))
    assert.equal(site(17).mode,'erupted')
    assert.equal(site(18).mode,'erupted')
  }
  await update(items[1])
  assert.equal(site(17).mode,'unerupted')
  await update()
  assert.equal(gum.geometry,original)
  assert.equal(gum.material.opacity,1)
})

test('a seated filling preserves every enamel triangle, including the distal face of 22', async () => {
  for (const material of ['composite', 'amalgam']) {
    for (const [id, side] of [[11, 'B'], [22, 'D'], [36, 'O']]) {
      await update(entry(id, 'filling', { material, surfaces: [side] }))
      const record = site(id)
      const enamel = record.group.getObjectByName('SurfaceLoss_' + id + '_0')
      const original = record.base[0].geometry
      const positions = enamel.geometry.attributes.position
      assert.equal(positions.count, original.index.count)
      const vertex = (attr, i) => [attr.getX(i), attr.getY(i), attr.getZ(i)].join(',')
      const faces = (attr, index) => {
        const result = []
        for (let i = 0; i < positions.count; i += 3) {
          result.push([0, 1, 2].map(j => vertex(attr, index ? index.getX(i + j) : i + j)).join('|'))
        }
        return result.sort()
      }
      assert.deepEqual(faces(positions), faces(original.attributes.position, original.index))
      assert.ok(hasFilling(record, material))
      assert.equal(enamel.material.opacity, 1)
      assert.equal(enamel.material.depthWrite, true)
      assert.ok(!record.node.getObjectByName(material + '_' + id))
    }
  }
  await update()
})

test('a cervical wedge exposes its arch and clearing the finding restores the gum', async () => {
  const gum = healthy.getObjectByName('Upper_Gingiva')
  for (const side of ['B', 'L']) {
    await update(entry(21, 'non-carious-lesion', { region: 'cervical', rootSurface: side }))
    assert.ok(gum.material.opacity < 1)
    assert.ok(site(21).group.children[0].children.some(mesh => mesh.userData.lesionId))
    await update()
    assert.equal(gum.material.opacity, 1)
  }
})

test('a proposed filling restores only its charted surfaces and leaves current decay intact', () => {
  const decay = entry(16, 'caries', { surfaces: ['M', 'O'] })
  const filling = entry(16, 'filling', { surfaces: ['O'], material: 'composite', recordKind: 'planned' })
  const chart = [decay, filling]
  assert.deepEqual(projectChart(chart, 'proposed').map(item => item.surfaces), [['M'], ['O']])
  assert.deepEqual(projectChart(chart, 'current'), [decay])
  assert.deepEqual(decay.surfaces, ['M', 'O'])
  assert.equal(filling.recordKind, 'planned')
})
