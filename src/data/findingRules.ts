import { getChartCondition } from './chartConditions.ts'
import type { ChartConditionType, ChartFinding, DentalArea, FdiToothNumber } from '../types/dental.ts'

const conditionPriority: readonly ChartConditionType[] = [
  'missing', 'implant', 'retained-root', 'crown', 'filling',
  'caries', 'fracture', 'root-canal-treated', 'impacted', 'unerupted',
]

export function getVisualCondition(findings: readonly ChartFinding[], area?: DentalArea) {
  return conditionPriority.find((condition) => findings.some((finding) =>
    finding.condition === condition &&
    (area === 'root' || area === 'cervical'
      ? finding.region === area
      : !finding.region && (area === undefined || !getChartCondition(condition)?.surfaceBased || finding.surfaces.includes(area))),
  ))
}

function isLocalizedCrownCondition(condition: ChartConditionType | undefined) {
  return condition === 'caries' || condition === 'filling'
}

export function getToothLevelVisualCondition(findings: readonly ChartFinding[]) {
  return getVisualCondition(findings.filter(({ condition }) => !isLocalizedCrownCondition(condition)))
}

export function getLocalizedVisualCondition(findings: readonly ChartFinding[], area: DentalArea) {
  const condition = getVisualCondition(findings, area)
  return area === 'root' || area === 'cervical' || isLocalizedCrownCondition(condition)
    ? condition
    : undefined
}

export function appendFinding(findings: ChartFinding[], candidate: ChartFinding): ChartFinding[] {
  const surfaces = [...new Set(candidate.surfaces)].sort()
  const duplicate = findings.some((finding) =>
    finding.tooth === candidate.tooth &&
    finding.condition === candidate.condition &&
    finding.region === candidate.region &&
    finding.material === candidate.material &&
    finding.treatment === candidate.treatment &&
    finding.status === candidate.status &&
    (!candidate.notes || finding.notes === candidate.notes) &&
    [...new Set(finding.surfaces)].sort().join() === surfaces.join(),
  )
  return duplicate ? findings : [...findings, { ...candidate, surfaces }]
}

export function removeFinding(findings: ChartFinding[], id: string) {
  return findings.filter((finding) => finding.id !== id)
}

export function getConflictingTeeth(findings: readonly ChartFinding[]) {
  const result = new Set<FdiToothNumber>()
  for (const finding of findings) {
    if (finding.condition !== 'missing') continue
    if (findings.some((other) =>
      other.tooth === finding.tooth && other.condition !== 'missing' && other.condition !== 'implant',
    )) result.add(finding.tooth)
  }
  return result
}
