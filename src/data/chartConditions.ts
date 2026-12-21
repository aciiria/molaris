import type {
  ChartConditionType,
  ChartStatusType,
  ChartTreatmentType,
  DentalSurface,
  DentalTooth,
  FillingMaterial,
} from '../types/dental'

export interface ChartConditionDefinition {
  id: ChartConditionType
  label: string
  description: string
  surfaceBased: boolean
  symbol: string
  color: string
}

export interface ChartConditionTab {
  id: string
  label: string
  items: readonly ChartConditionDefinition[]
}

export const conditionTabs: readonly ChartConditionTab[] = [
  {
    id: 'decay-damage',
    label: 'Decay & damage',
    items: [
      {
        id: 'caries',
        label: 'Caries',
        description: 'Decay on selected surface',
        surfaceBased: true,
        symbol: '!',
        color: '#edb166',
      },
      {
        id: 'fracture',
        label: 'Fracture',
        description: 'Tooth fracture; select affected surfaces',
        surfaceBased: true,
        symbol: 'F',
        color: '#d97474',
      },
    ],
  },
  {
    id: 'restorations',
    label: 'Restorations',
    items: [
      {
        id: 'filling',
        label: 'Filling',
        description: 'Amalgam, composite, or GIC restoration',
        surfaceBased: true,
        symbol: 'F',
        color: '#eda4ba',
      },
      {
        id: 'crown',
        label: 'Crown',
        description: 'Full coverage crown',
        surfaceBased: false,
        symbol: 'C',
        color: '#8fc4e5',
      },
      {
        id: 'root-canal-treated',
        label: 'Root canal treated',
        description: 'Tooth has received root canal treatment',
        surfaceBased: false,
        symbol: 'RCT',
        color: '#76a99b',
      },
    ],
  },
  {
    id: 'missing-replacements',
    label: 'Missing & replacements',
    items: [
      {
        id: 'missing',
        label: 'Missing',
        description: 'Tooth is absent',
        surfaceBased: false,
        symbol: '×',
        color: '#b8c2ce',
      },
      {
        id: 'implant',
        label: 'Implant',
        description: 'Implant-supported tooth',
        surfaceBased: false,
        symbol: 'I',
        color: '#7fa9c5',
      },
      {
        id: 'retained-root',
        label: 'Retained root',
        description: 'Root remains present',
        surfaceBased: false,
        symbol: 'R',
        color: '#c4a77b',
      },
    ],
  },
  {
    id: 'eruption-position',
    label: 'Eruption & position',
    items: [
      {
        id: 'impacted',
        label: 'Impacted',
        description: 'Tooth is prevented from erupting normally',
        surfaceBased: false,
        symbol: 'IM',
        color: '#aa91c6',
      },
      {
        id: 'unerupted',
        label: 'Unerupted',
        description: 'Tooth has not erupted',
        surfaceBased: false,
        symbol: 'U',
        color: '#91a5cf',
      },
    ],
  },
]

export const conditionCatalog = conditionTabs.flatMap((tab) => tab.items)

const quickChartConditionIds: readonly ChartConditionType[] = [
  'missing',
  'filling',
  'crown',
  'implant',
  'retained-root',
  'caries',
]

export const chartConditionOptions = quickChartConditionIds.map((id) => {
  const definition = conditionCatalog.find((item) => item.id === id)

  if (!definition) {
    throw new Error(`Missing chart condition definition: ${id}`)
  }

  return {
    ...definition,
    scope: definition.surfaceBased ? ('surface' as const) : ('tooth' as const),
  }
})

export const fillingMaterialOptions: {
  value: FillingMaterial
  label: string
}[] = [
  { value: 'amalgam', label: 'Amalgam' },
  { value: 'composite', label: 'Composite' },
  { value: 'gic', label: 'GIC' },
]

export const treatmentOptions: {
  value: ChartTreatmentType
  label: string
}[] = [
  { value: 'monitor', label: 'Monitor' },
  { value: 'preventive', label: 'Preventive care' },
  { value: 'restorative', label: 'Restorative' },
  { value: 'endodontic', label: 'Endodontic' },
  { value: 'surgical', label: 'Surgical' },
  { value: 'replacement', label: 'Replacement' },
  { value: 'other', label: 'Other' },
]

export const statusOptions: {
  value: ChartStatusType
  label: string
}[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'deferred', label: 'Deferred' },
]

export function getChartCondition(condition: ChartConditionType) {
  return conditionCatalog.find((item) => item.id === condition)
}

export function getDentalSurfaceLabel(
  tooth: DentalTooth,
  surface: DentalSurface,
) {
  if (surface === 'B') return tooth.position <= 3 ? 'Labial' : 'Buccal'
  if (surface === 'L') return tooth.arch === 'upper' ? 'Palatal' : 'Lingual'
  if (surface === 'O') return 'Occlusal'
  if (surface === 'I') return 'Incisal'
  return surface === 'M' ? 'Mesial' : 'Distal'
}
