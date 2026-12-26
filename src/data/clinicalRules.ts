import { getToothByNumber } from './fdiTeethData.ts'
import { getSelectionTargets } from './toothSelection.ts'
import type { ToothSelection } from './toothSelection.ts'
import type { ChartConditionType, ChartFinding, DentalRegion, FdiToothNumber } from '../types/dental.ts'

type Scope = 'surfaces' | 'position' | 'crown' | 'endodontic' | 'apical' | 'retained-root' | 'tooth'
export type RootIndicator = DentalRegion | 'endodontic' | 'apical'
type Visualization = 'localized' | 'whole' | 'enamel' | 'retained-root' | 'vacant' | 'indicator'
type Structure = 'natural' | 'missing' | 'implant' | 'retained-root' | 'neutral'

interface ClinicalRule {
  scope: Scope
  regions?: readonly DentalRegion[]
  rootIndicator?: RootIndicator
  visualization: Visualization
  structure: Structure
  priority: number
  grade?: true
}

export const clinicalRules: Record<ChartConditionType, ClinicalRule> = {
  caries: { scope: 'surfaces', regions: ['cervical', 'root'], visualization: 'localized', structure: 'natural', priority: 50 },
  filling: { scope: 'surfaces', regions: ['cervical', 'root'], visualization: 'localized', structure: 'natural', priority: 60 },
  fracture: { scope: 'surfaces', regions: ['cervical', 'root'], visualization: 'localized', structure: 'natural', priority: 40 },
  'non-carious-lesion': { scope: 'surfaces', regions: ['cervical'], visualization: 'localized', structure: 'natural', priority: 45 },
  missing: { scope: 'position', visualization: 'vacant', structure: 'missing', priority: 100 },
  implant: { scope: 'position', visualization: 'vacant', structure: 'implant', priority: 90 },
  'retained-root': { scope: 'retained-root', rootIndicator: 'root', visualization: 'retained-root', structure: 'retained-root', priority: 80 },
  crown: { scope: 'crown', visualization: 'enamel', structure: 'natural', priority: 70 },
  'root-canal-treated': { scope: 'endodontic', rootIndicator: 'endodontic', visualization: 'indicator', structure: 'neutral', priority: 30 },
  'apical-infection': { scope: 'apical', rootIndicator: 'apical', visualization: 'indicator', structure: 'neutral', priority: 35 },
  mobility: { scope: 'tooth', visualization: 'indicator', structure: 'natural', priority: 25, grade: true },
  impacted: { scope: 'tooth', visualization: 'whole', structure: 'natural', priority: 20 },
  unerupted: { scope: 'tooth', visualization: 'whole', structure: 'natural', priority: 10 },
}

export type FindingInput = Pick<ChartFinding, 'condition' | 'material' | 'treatment' | 'status' | 'recordKind' | 'mobilityGrade'>
type FindingTarget = Pick<ChartFinding, 'tooth' | 'surfaces' | 'region' | 'rootSurface'>

export function planFindingTargets(selection: ToothSelection, input: FindingInput):
  { targets: FindingTarget[]; error?: undefined } | { targets?: undefined; error: string } {
  const rule = clinicalRules[input.condition]
  const selections = getSelectionTargets(selection)
  if (selections.length === 0) return { error: 'Select at least one tooth first.' }
  if (rule.grade && ![1, 2, 3].some((grade) => grade === input.mobilityGrade)) {
    return { error: 'Choose a mobility grade of 1, 2 or 3.' }
  }

  const targets: FindingTarget[] = []
  for (const selection of selections) {
    const tooth = getToothByNumber(selection.tooth)
    if (!tooth) return { error: 'Select a valid permanent tooth.' }
    if (input.condition === 'non-carious-lesion' && selection.kind === 'tooth') {
      targets.push({ tooth: tooth.number, surfaces: [], region: 'cervical' })
      continue
    }
    if (rule.scope !== 'surfaces') {
      targets.push({ tooth: tooth.number, surfaces: [], ...(rule.scope === 'retained-root' ? { region: 'root' as const } : {}) })
      continue
    }
    if (selection.kind === 'region' && rule.regions?.includes(selection.region)) {
      if (input.condition === 'filling' && selection.region === 'root' &&
        input.material !== 'composite' && input.material !== 'gic') {
        return { error: `Tooth ${tooth.number}: Select crown surfaces or Cervical for amalgam, or specify a tooth-coloured material for an exposed root surface.` }
      }
      if (selection.region === 'root' && !selection.rootSurface) {
        return { error: `Tooth ${tooth.number}: Choose a specific Root surface or pick an exposed surface in 3D.` }
      }
      targets.push({
        tooth: tooth.number, surfaces: [], region: selection.region,
        ...(selection.rootSurface ? { rootSurface: selection.rootSurface } : {}),
      })
    } else if (selection.kind === 'surfaces' && selection.surfaces.length &&
      selection.surfaces.every((surface) => tooth.surfaces.includes(surface))) {
      targets.push({ tooth: tooth.number, surfaces: selection.surfaces })
    } else {
      const areas = rule.regions?.includes('root') ? 'crown surfaces, Cervical or an exposed Root'
        : rule.regions?.includes('cervical') ? 'crown surfaces or Cervical' : 'crown surfaces'
      return { error: `Tooth ${tooth.number}: Select ${areas} for this finding.` }
    }
  }
  return { targets }
}

export function isExistingFinding(finding: ChartFinding) {
  return finding.recordKind !== 'planned' && !finding.supersededBy
}

export function getRootIndicator(finding: ChartFinding): RootIndicator | undefined {
  return clinicalRules[finding.condition].rootIndicator ?? finding.region
}

export const rootIndicatorLabels: Record<RootIndicator, string> = {
  cervical: 'Cervical', root: 'Root', endodontic: 'Endodontic', apical: 'Apical',
}
export const rootIndicatorSymbols: Record<RootIndicator, string> = {
  cervical: 'Ce', root: 'R', endodontic: 'RCT', apical: 'A',
}

export function getStructuralConflicts(findings: readonly ChartFinding[]) {
  const active = findings.filter(isExistingFinding)
  const conflicts = new Map<FdiToothNumber, Set<ChartConditionType>>()
  for (let i = 0; i < active.length; i++) {
    for (const second of active.slice(i + 1)) {
      const first = active[i]
      if (first.tooth !== second.tooth) continue
      const a = clinicalRules[first.condition].structure
      const b = clinicalRules[second.condition].structure
      if (a === 'neutral' || b === 'neutral' || a === b) continue
      if ((a === 'retained-root' && second.region === 'root') ||
          (b === 'retained-root' && first.region === 'root')) continue
      const list = conflicts.get(first.tooth) ?? new Set()
      list.add(first.condition).add(second.condition)
      conflicts.set(first.tooth, list)
    }
  }
  return conflicts
}
