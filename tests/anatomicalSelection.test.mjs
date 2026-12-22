import assert from 'node:assert/strict'
import test from 'node:test'
import { getToothByNumber } from '../src/data/fdiTeethData.ts'
import { appendFinding, getVisualCondition } from '../src/data/findingRules.ts'
import { selectTooth, toggleSurface } from '../src/data/toothSelection.ts'
import { getAnatomicalTintMask } from '../src/viewer/anatomicalTint.ts'

for (const id of ['11', '26', '31', '46']) {
  test('independent crown, root, cervical and whole-tooth selection on '+id, () => {
    const tooth = getToothByNumber(id)
    const whole = selectTooth(id)
    const crown = toggleSurface(whole, tooth, 'B')
    const multi = toggleSurface(crown, tooth, 'M')
    assert.deepEqual([...getAnatomicalTintMask(multi.surfaces)], [1, 0, 1, 0, 0, 0, 0])
    assert.deepEqual(toggleSurface(multi, tooth, 'M'), crown)
    assert.deepEqual(toggleSurface(crown, tooth, 'B'), { kind: 'focused', tooth: id })
    const root = toggleSurface(multi, tooth, 'root')
    assert.deepEqual(root, { kind: 'region', tooth: id, region: 'root' })
    const cervical = toggleSurface(root, tooth, 'cervical')
    assert.deepEqual(cervical, { kind: 'region', tooth: id, region: 'cervical' })
    assert.deepEqual([...getAnatomicalTintMask([root.region])], [0, 0, 0, 0, 0, 0, 1])
    assert.deepEqual([...getAnatomicalTintMask([cervical.region])], [0, 0, 0, 0, 0, 1, 0])
    assert.deepEqual(toggleSurface(cervical, tooth, 'B'), crown)
    assert.deepEqual(toggleSurface(cervical, tooth, 'cervical'), { kind: 'focused', tooth: id })
  })
}

test('regional findings retain metadata, deduplicate independently, and never paint the crown', () => {
  const root = { id: 'a', tooth: '11', condition: 'filling', region: 'root', surfaces: [], material: 'composite', notes: 'Root note' }
  const cervical = { ...root, id: 'b', region: 'cervical', condition: 'caries' }
  let findings = appendFinding([root], cervical)
  assert.equal(appendFinding(findings, { ...root, id: 'c', notes: '' }), findings)
  assert.equal(findings[0].notes, 'Root note')
  assert.equal(findings[0].material, 'composite')
  assert.equal(getVisualCondition(findings), undefined)
  assert.equal(getVisualCondition(findings, 'M'), undefined)
  assert.equal(getVisualCondition(findings, 'root'), 'filling')
  assert.equal(getVisualCondition(findings, 'cervical'), 'caries')
  findings = appendFinding(findings, { ...root, id: 'c', region: undefined, surfaces: ['M'] })
  assert.equal(getVisualCondition(findings, 'M'), 'filling')
  assert.equal(getVisualCondition(findings, 'D'), undefined)
})
