import { clinicalRules, isExistingFinding } from './clinicalRules.ts'
import type { ChartConditionType, ChartFinding, DentalArea } from '../types/dental.ts'

const conditionPriority = (Object.keys(clinicalRules) as ChartConditionType[])
  .sort((a, b) => clinicalRules[b].priority - clinicalRules[a].priority)

export function getVisualCondition(findings: readonly ChartFinding[], area?: DentalArea) {
  return conditionPriority.find((condition) => findings.some((finding) => {
    if (finding.condition !== condition || !isExistingFinding(finding)) return false
    const rule = clinicalRules[condition]
    if (area === undefined) return !finding.region && rule.visualization !== 'indicator'
    if (area === 'root' || area === 'cervical') {
      return finding.region === area || (area === 'cervical' && rule.scope === 'crown')
    }
    if (finding.region || rule.visualization === 'indicator') return false
    return rule.scope !== 'surfaces' || finding.surfaces.includes(area)
  }))
}

export function getToothLevelVisualCondition(findings: readonly ChartFinding[]) {
  return getVisualCondition(findings.filter(({ condition }) =>
    ['whole', 'vacant'].includes(clinicalRules[condition].visualization),
  ))
}

export function getLocalizedVisualCondition(findings: readonly ChartFinding[], area: DentalArea) {
  const condition = getVisualCondition(findings, area)
  if (!condition) return
  const visualization = clinicalRules[condition].visualization
  if (area === 'root' || area === 'cervical' || visualization === 'localized' || visualization === 'enamel') return condition
}

export function getStructuralAppearance(findings: readonly ChartFinding[]) {
  return conditionPriority.find((condition) =>
    ['retained-root', 'vacant'].includes(clinicalRules[condition].visualization) &&
    findings.some((finding) => finding.condition === condition && isExistingFinding(finding)),
  )
}

export function appendFinding(findings: ChartFinding[], candidate: ChartFinding): ChartFinding[] {
  const surfaces = [...new Set(candidate.surfaces)].sort()
  const duplicate = findings.some((finding) =>
    !finding.supersededBy &&
    (finding.recordKind ?? 'existing') === (candidate.recordKind ?? 'existing') &&
    finding.mobilityGrade === candidate.mobilityGrade &&
    finding.tooth === candidate.tooth &&
    finding.condition === candidate.condition &&
    finding.region === candidate.region &&
    finding.rootSurface === candidate.rootSurface &&
    finding.material === candidate.material &&
    finding.treatment === candidate.treatment &&
    finding.status === candidate.status &&
    (!candidate.notes || finding.notes === candidate.notes) &&
    [...new Set(finding.surfaces)].sort().join() === surfaces.join(),
  )
  if (duplicate) return findings
  const previous = candidate.condition === 'mobility' && isExistingFinding(candidate)
    ? findings.map((finding) => finding.tooth === candidate.tooth &&
      finding.condition === 'mobility' && isExistingFinding(finding)
        ? { ...finding, supersededBy: candidate.id }
        : finding)
    : findings
  return [...previous, { ...candidate, surfaces }]
}

export function removeFinding(findings: ChartFinding[], id: string) {
  return findings.filter((finding) => finding.id !== id)
}
