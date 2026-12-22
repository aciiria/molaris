export type ToothType = 'molar' | 'premolar' | 'canine' | 'incisor'

export type ToothQuadrant = 1 | 2 | 3 | 4
export type ToothPosition = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
export type FdiToothNumber = `${ToothQuadrant}${ToothPosition}`
export type DentalArch = 'upper' | 'lower'
export type DentalSide = 'right' | 'left'
export type ViewMode = 'clinician' | 'patient'
export type DentalSurface = 'B' | 'L' | 'M' | 'D' | 'O' | 'I'
export type DentalRegion = 'root' | 'cervical'
export type RootSurface = 'M' | 'D' | 'B' | 'L'
export type DentalArea = DentalSurface | DentalRegion
export type DentalFindingSeverity = 'urgent' | 'moderate' | 'preventive'
export type ChartConditionType =
  | 'missing'
  | 'filling'
  | 'crown'
  | 'implant'
  | 'retained-root'
  | 'caries'
  | 'fracture'
  | 'root-canal-treated'
  | 'impacted'
  | 'unerupted'
  | 'apical-infection'
  | 'non-carious-lesion'
  | 'mobility'
export type ChartTreatmentType =
  | 'monitor'
  | 'preventive'
  | 'restorative'
  | 'endodontic'
  | 'surgical'
  | 'replacement'
  | 'other'
export type ChartStatusType =
  | 'planned'
  | 'in-progress'
  | 'completed'
  | 'deferred'
export type FillingMaterial = 'amalgam' | 'composite' | 'gic'
export type DecayDepth = 'enamel' | 'dentin' | 'pulp'
export type WisdomToothImpaction = 'mesioangular' | 'horizontal' | 'other'

export type FindingRecordKind = 'existing' | 'planned'
export type MobilityGrade = 1 | 2 | 3

export interface ChartFinding {
  id: string
  tooth: FdiToothNumber
  condition: ChartConditionType
  surfaces: readonly DentalSurface[]
  region?: DentalRegion
  rootSurface?: RootSurface
  recordKind?: FindingRecordKind
  mobilityGrade?: MobilityGrade
  supersededBy?: string
  material?: FillingMaterial
  treatment?: ChartTreatmentType
  status?: ChartStatusType
  notes: string
}

export interface DentalRiskDetails {
  decayDepth?: DecayDepth
  periodontalPocketMm?: number
  highIanNerveRisk?: boolean
  wisdomImpaction?: WisdomToothImpaction
  gingivitis?: boolean
}

export type DentalRiskDetailsByTooth = Partial<
  Record<FdiToothNumber, DentalRiskDetails>
>
export type DentalFindings = Partial<
  Record<FdiToothNumber, readonly DentalSurface[]>
>

export interface DentalTooth {
  number: FdiToothNumber
  universalNumber: number
  name: string
  type: ToothType
  quadrant: ToothQuadrant
  position: ToothPosition
  arch: DentalArch
  side: DentalSide
  surfaces: readonly DentalSurface[]
}

export type DiagnosticLens =
  | 'restorative'
  | 'periodontal'
  | 'wisdom'
  | 'alignment'
