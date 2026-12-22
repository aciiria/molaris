import assert from 'node:assert/strict'
import test from 'node:test'
import { fdiTeeth, getToothByNumber } from '../src/data/fdiTeethData.ts'
import { getChartSurfacePositions, getDentalSurfaceLabel, getSurfaceCode } from '../src/data/dentalSurfaces.ts'
import { getToothDiagram } from '../src/components/toothDiagram.ts'
import { getStructuralConflicts } from '../src/data/clinicalRules.ts'
import { noSelection, selectTooth, toggleSurface } from '../src/data/toothSelection.ts'
import { appendFinding, getVisualCondition, removeFinding } from '../src/data/findingRules.ts'

const expected = [
  ['upper', 'right', '18 17 16 15 14 13 12 11', 1, 1, 'B M L D'],
  ['upper', 'left', '21 22 23 24 25 26 27 28', 9, 2, 'B D L M'],
  ['lower', 'left', '38 37 36 35 34 33 32 31', 17, 3, 'L D B M'],
  ['lower', 'right', '41 42 43 44 45 46 47 48', 25, 4, 'L M B D'],
]
const typeByPosition = ['incisor', 'incisor', 'canine', 'premolar', 'premolar', 'molar', 'molar', 'molar']

test('exactly 32 unique identities and safe invalid lookup', () => {
  assert.equal(fdiTeeth.length, 32)
  assert.equal(new Set(fdiTeeth.map((tooth) => tooth.number)).size, 32)
  for (const invalid of ['', '10', '19', '49', '51', 'Tooth_11', ' 11']) {
    assert.equal(getToothByNumber(invalid), undefined)
  }
})

for (const [arch, side, numbers, start, quadrant, screenOrder] of expected) {
  numbers.split(' ').forEach((fdi, offset) => {
    test('catalogue and rendered diagram slots for FDI ' + fdi, () => {
      const tooth = getToothByNumber(fdi)
      const position = Number(fdi[1])
      const center = position <= 3 ? 'I' : 'O'
      const slots = [...screenOrder.split(' '), center]
      assert.deepEqual([tooth.number, tooth.universalNumber, tooth.arch, tooth.side, tooth.quadrant, tooth.position, tooth.type],
        [fdi, start + offset, arch, side, quadrant, position, typeByPosition[position - 1]])
      assert.ok(tooth.name.startsWith((arch === 'upper' ? 'maxillary' : 'mandibular') + ' ' + side))
      assert.deepEqual([...tooth.surfaces].sort(), ['B', 'L', 'M', 'D', center].sort())
      assert.deepEqual(Object.values(getChartSurfacePositions(tooth)), slots)
      assert.deepEqual(getToothDiagram(tooth).map(({ surface }) => surface), slots)
      const labels = { B: position <= 3 ? 'Labial' : 'Buccal', L: arch === 'upper' ? 'Palatal' : 'Lingual',
        M: 'Mesial', D: 'Distal', [center]: center === 'I' ? 'Incisal' : 'Occlusal' }
      for (const [surface, label] of Object.entries(labels)) {
        assert.equal(getDentalSurfaceLabel(tooth, surface), label)
        assert.equal(getSurfaceCode(tooth, label), surface)
      }
      assert.equal(getSurfaceCode(tooth, center === 'I' ? 'Occlusal' : 'Incisal'), undefined)
    })
  })
}

test('whole, single, multiple, deselection, cross-tooth, and unsupported surface', () => {
  const a = getToothByNumber('16')
  const b = getToothByNumber('31')
  const whole = selectTooth('16')
  assert.deepEqual(whole, { kind: 'tooth', tooth: '16' })
  const single = toggleSurface(whole, a, 'M')
  assert.deepEqual(single, { kind: 'surfaces', tooth: '16', surfaces: ['M'] })
  const multi = toggleSurface(single, a, 'O')
  assert.deepEqual(multi.surfaces, ['M', 'O'])
  assert.deepEqual(toggleSurface(multi, a, 'O'), single)
  assert.deepEqual(toggleSurface(single, a, 'M'), { kind: 'focused', tooth: '16' })
  assert.deepEqual(toggleSurface(multi, b, 'I'), { kind: 'surfaces', tooth: '31', surfaces: ['I'] })
  assert.equal(toggleSurface(multi, b, 'O'), multi)
  assert.deepEqual(toggleSurface(noSelection, a, 'M'), single)
})

const caries = { id: '1', tooth: '16', condition: 'caries', surfaces: ['M', 'O'], notes: 'Original',
  treatment: 'restorative', status: 'planned' }

test('equivalent surface sets do not overwrite existing notes or metadata', () => {
  const existing = [caries]
  assert.equal(appendFinding(existing, { ...caries, id: '2', surfaces: ['O', 'M'], notes: '' }), existing)
  assert.equal(appendFinding(existing, { ...caries, id: '2' }), existing)
  assert.equal(appendFinding(existing, { ...caries, id: '2', notes: 'Separate observation' }).length, 2)
  assert.equal(appendFinding(existing, { ...caries, id: '2', surfaces: ['D'] }).length, 2)
})

test('keep existing and planned metadata variants, overlapping findings and individual removal', () => {
  const filling = { ...caries, id: '2', condition: 'filling', surfaces: ['O'], material: 'composite',
    treatment: undefined, status: 'completed' }
  const withFilling = appendFinding([caries], filling)
  const all = appendFinding(withFilling, { ...filling, id: '3', treatment: 'restorative', status: 'planned' })
  assert.equal(all.length, 3)
  assert.deepEqual(removeFinding(all, '3'), withFilling)
  assert.equal(removeFinding(all, '2')[0], caries)
  assert.equal(getVisualCondition(all), 'filling')
  assert.equal(getVisualCondition([...all].reverse(), 'O'), 'filling')
  assert.equal(getVisualCondition(all, 'M'), 'caries')
  assert.equal(getVisualCondition(all, 'D'), undefined)
})

test('absence conflict is flagged without deleting findings or treating a planned implant as contradictory', () => {
  const missing = { ...caries, id: '2', condition: 'missing', surfaces: [] }
  const implant = { ...missing, id: '3', condition: 'implant' }
  const findings = appendFinding([caries], missing)
  assert.deepEqual([...getStructuralConflicts(findings).keys()], ['16'])
  assert.equal(findings.length, 2)
  assert.equal(getVisualCondition(findings, 'O'), 'missing')
  assert.equal(getStructuralConflicts([missing, { ...implant, recordKind: 'planned' }]).size, 0)
})
