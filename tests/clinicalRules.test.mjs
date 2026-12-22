import assert from 'node:assert/strict'
import test from 'node:test'
import { clinicalRules, getRootIndicator, getStructuralConflicts, planFindingTargets } from '../src/data/clinicalRules.ts'
import { getToothByNumber } from '../src/data/fdiTeethData.ts'
import { appendFinding, getStructuralAppearance, getVisualCondition } from '../src/data/findingRules.ts'
import { noSelection, toggleSurface, updateChartSelection } from '../src/data/toothSelection.ts'
import { getAnatomicalFindingColors, getAnatomicalRootSurfaceColors } from '../src/viewer/anatomicalTint.ts'

const tooth = getToothByNumber('46')
const crownSelection = toggleSurface(noSelection, tooth, 'O')
const rootSelection = toggleSurface(noSelection, tooth, 'root')
const rootSide = toggleSurface(noSelection, tooth, 'root', 'B')
const cervical = toggleSurface(noSelection, tooth, 'cervical')
const finding = (condition, rest = {}) => ({ id: condition, tooth: '46', condition, surfaces: [], notes: '', ...rest })

for (const [name, input, scope, region, surfaces, indicator] of [
  ['Caries', { condition: 'caries' }, 'surfaces', undefined, ['O']],
  ['Tooth-coloured restoration', { condition: 'filling', material: 'composite' }, 'surfaces', undefined, ['O']],
  ['Amalgam restoration', { condition: 'filling', material: 'amalgam' }, 'surfaces', undefined, ['O']],
  ['Missing', { condition: 'missing' }, 'position', undefined, []],
  ['Crown', { condition: 'crown' }, 'crown', undefined, []],
  ['Implant', { condition: 'implant' }, 'position', undefined, []],
  ['RCT', { condition: 'root-canal-treated' }, 'endodontic', undefined, [], 'endodontic'],
  ['Apical infection', { condition: 'apical-infection' }, 'apical', undefined, [], 'apical'],
  ['Retained root', { condition: 'retained-root' }, 'retained-root', 'root', [], 'root'],
  ['Non-carious lesion', { condition: 'non-carious-lesion' }, 'surfaces', undefined, ['O']],
  ['Mobility', { condition: 'mobility', mobilityGrade: 2 }, 'tooth', undefined, []],
]) {
  test(name + ' resolves its anatomical scope from an ordinary surface', () => {
    assert.equal(clinicalRules[input.condition].scope, scope)
    const result = planFindingTargets(crownSelection, input)
    assert.deepEqual(result.targets, [{ tooth: '46', surfaces, ...(region ? { region } : {}) }])
    assert.equal(getRootIndicator({ ...finding(input.condition), ...result.targets[0] }), indicator)
  })
}

test('root-side, cervical and material rules reject ambiguous or unsupported targets', () => {
  for (const input of [{ condition: 'caries' }, { condition: 'filling', material: 'composite' }]) {
    assert.match(planFindingTargets(rootSelection, input).error, /specific Root surface/)
    assert.deepEqual(planFindingTargets(rootSide, input).targets, [{ tooth: '46', region: 'root', rootSurface: 'B', surfaces: [] }])
  }
  assert.match(planFindingTargets(rootSide, { condition: 'filling', material: 'amalgam' }).error, /amalgam/)
  for (const input of [{ condition: 'caries' }, { condition: 'non-carious-lesion' }, { condition: 'filling', material: 'amalgam' }]) {
    assert.equal(planFindingTargets(cervical, input).targets[0].region, 'cervical')
  }
  assert.match(planFindingTargets(rootSide, { condition: 'non-carious-lesion' }).error, /Cervical/)
  assert.match(planFindingTargets(updateChartSelection(noSelection, tooth, undefined, false), { condition: 'caries' }).error, /crown surfaces/)
  assert.match(planFindingTargets(crownSelection, { condition: 'mobility' }).error, /grade/)
})

test('additive selection converts each tooth independently and rejects invalid batches atomically', () => {
  const upper = getToothByNumber('11')
  const batch = updateChartSelection(crownSelection, upper, 'I', true)
  assert.deepEqual(planFindingTargets(batch, { condition: 'caries' }).targets, [
    { tooth: '46', surfaces: ['O'] }, { tooth: '11', surfaces: ['I'] },
  ])
  assert.deepEqual(planFindingTargets(batch, { condition: 'retained-root' }).targets, [
    { tooth: '46', surfaces: [], region: 'root' }, { tooth: '11', surfaces: [], region: 'root' },
  ])
  const invalid = updateChartSelection(batch, getToothByNumber('12'), undefined, true)
  assert.match(planFindingTargets(invalid, { condition: 'caries' }).error, /Tooth 12/)
})

test('compatibility preserves independent records and flags only existing structural conflicts', () => {
  const crown = finding('crown')
  const endo = finding('root-canal-treated')
  const apical = finding('apical-infection')
  const retained = finding('retained-root', { region: 'root' })
  const absent = finding('missing')
  const implant = finding('implant', { recordKind: 'planned', treatment: 'replacement' })
  const restoration = finding('filling', { surfaces: ['B'] })
  const recurrent = finding('caries', { surfaces: ['B'] })
  const secondRestoration = finding('filling', { id: 'filling2', surfaces: ['D'] })
  for (const records of [[crown, endo, apical], [retained, apical], [absent, implant], [restoration, recurrent, secondRestoration]]) {
    assert.equal(getStructuralConflicts(records).size, 0)
    assert.equal(records.reduce(appendFinding, []).length, records.length)
  }
  assert.deepEqual([...getStructuralConflicts([crown, retained]).get('46')], ['crown', 'retained-root'])
  assert.deepEqual([...getStructuralConflicts([absent, { ...implant, recordKind: 'existing' }]).get('46')], ['missing', 'implant'])
  assert.equal(getStructuralAppearance([absent, implant]), 'missing')
  assert.equal(getVisualCondition([implant], 'B'), undefined)
  assert.equal(getVisualCondition([restoration, recurrent, secondRestoration], 'B'), 'filling')
})

test('new mobility replaces the current grade while retaining the previous observation', () => {
  const first = finding('mobility', { id: 'm1', mobilityGrade: 1, notes: 'Initial observation' })
  const second = finding('mobility', { id: 'm2', mobilityGrade: 3 })
  const planned = finding('mobility', { id: 'm3', mobilityGrade: 2, recordKind: 'planned' })
  const records = [first, planned, second].reduce(appendFinding, [])
  assert.equal(records.length, 3)
  assert.equal(records[0].supersededBy, 'm2')
  assert.equal(records[0].notes, 'Initial observation')
  assert.deepEqual(records.filter((entry) => !entry.supersededBy && entry.recordKind !== 'planned'), [second])
  assert.equal(appendFinding(records, { ...second, id: 'duplicate' }), records)
})

test('anatomical render data separates enamel crown, retained cementum and specific root sides', () => {
  const crown = finding('crown')
  const retained = finding('retained-root', { region: 'root' })
  const rootDecay = finding('caries', { region: 'root', rootSurface: 'B' })
  const apical = finding('apical-infection')
  assert.deepEqual(getAnatomicalFindingColors(tooth, [crown, apical]), [
    '#8fc4e5', '#8fc4e5', '#8fc4e5', '#8fc4e5', '#8fc4e5', '#8fc4e5', undefined,
  ])
  assert.equal(getStructuralAppearance([retained, apical]), 'retained-root')
  assert.equal(getAnatomicalFindingColors(tooth, [rootDecay])[6], undefined)
  assert.deepEqual(getAnatomicalRootSurfaceColors([retained, rootDecay]), [undefined, undefined, '#edb166', undefined])
})
