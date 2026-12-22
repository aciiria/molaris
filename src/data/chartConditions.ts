import type {
  ChartConditionType,
  ChartStatusType,
  ChartTreatmentType,
  FillingMaterial,
} from '../types/dental'

export interface ChartConditionDefinition {
  id: ChartConditionType
  label: string
  description: string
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
        symbol: '!',
        color: '#edb166',
      },
      {
        id: 'non-carious-lesion',
        label: 'Non-carious lesion',
        description: 'Selected crown surfaces or cervical region',
        symbol: 'N',
        color: '#c6a390',
      },
      {
        id: 'fracture',
        label: 'Fracture',
        description: 'Tooth fracture; select affected surfaces',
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
        symbol: 'F',
        color: '#eda4ba',
      },
      {
        id: 'crown',
        label: 'Crown',
        description: 'Full coverage crown',
        symbol: 'C',
        color: '#8fc4e5',
      },
      {
        id: 'root-canal-treated',
        label: 'Root canal treated',
        description: 'Tooth has received root canal treatment',
        symbol: 'RCT',
        color: '#76a99b',
      },
      {
        id: 'apical-infection', label: 'Apical infection',
        description: 'Apical finding without a modeled lesion', symbol: 'A', color: '#dd9386',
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
        symbol: '×',
        color: '#b8c2ce',
      },
      {
        id: 'implant',
        label: 'Implant',
        description: 'Implant-supported tooth',
        symbol: 'I',
        color: '#7fa9c5',
      },
      {
        id: 'retained-root',
        label: 'Retained root',
        description: 'Root remains present',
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
        id: 'mobility', label: 'Mobility',
        description: 'Record one current grade per tooth', symbol: 'M', color: '#a295c1',
      },
      {
        id: 'impacted',
        label: 'Impacted',
        description: 'Tooth is prevented from erupting normally',
        symbol: 'IM',
        color: '#aa91c6',
      },
      {
        id: 'unerupted',
        label: 'Unerupted',
        description: 'Tooth has not erupted',
        symbol: 'U',
        color: '#91a5cf',
      },
    ],
  },
]

export const conditionCatalog = conditionTabs.flatMap((tab) => tab.items)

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
