import { useState } from 'react'
import { clinicalRules } from '../data/clinicalRules'
import type { FindingInput } from '../data/clinicalRules'
import { getSelectionTargets } from '../data/toothSelection'
import type { ToothSelection } from '../data/toothSelection'
import { getDentalSurfaceLabel } from '../data/dentalSurfaces'
import {
  conditionCatalog,
  getChartingColor,
} from '../data/chartConditions'
import type { ChartConditionDefinition } from '../data/chartConditions'
import type {
  ChartConditionType,
  DentalRegion,
  DentalSurface,
  DentalTooth,
  FillingMaterial,
  MobilityGrade,
} from '../types/dental'

interface ConditionPickerProps {
  planning: boolean
  tooth: DentalTooth | undefined
  selectedSurfaces: readonly DentalSurface[]
  selectedRegion?: DentalRegion
  selection: ToothSelection
  onPrepareRoot: (condition: ChartConditionType | undefined) => void
  onApply: (finding: FindingInput) => string | undefined
}

interface PaletteItem extends ChartConditionDefinition {
  material?: FillingMaterial
  mobilityGrade?: MobilityGrade
}

const mobilityColors: Record<MobilityGrade, string> = {
  1: '#f5ced8',
  2: '#ce0068',
  3: '#803000',
}

const paletteLabels: Partial<Record<ChartConditionType, string>> = {
  'non-carious-lesion': 'Non-Carious Lesion',
  fracture: 'Fractured',
  'apical-infection': 'Apical Infection',
  'retained-root': 'Retained Root',
  'root-canal-treated': 'RCT',
}

const paletteOrder: ChartConditionType[] = [
  'caries',
  'non-carious-lesion',
  'filling',
  'filling',
  'missing',
  'fracture',
  'impacted',
  'implant',
  'crown',
  'root-canal-treated',
  'apical-infection',
  'retained-root',
  'unerupted',
  'mobility',
  'mobility',
  'mobility',
]

const paletteOptions: PaletteItem[] = conditionCatalog.flatMap((item) => {
  if (item.id === 'filling') {
    return [
      {
        ...item,
        label: 'Filling (Tooth-Coloured)',
        symbol: '',
        material: 'composite',
        color: getChartingColor('filling', 'composite'),
      },
      {
        ...item,
        label: 'Filling (Amalgam)',
        symbol: '',
        material: 'amalgam',
        color: getChartingColor('filling', 'amalgam'),
      },
    ]
  }
  if (item.id === 'mobility') {
    return ([3, 2, 1] as const).map((grade) => ({
      ...item,
      label: `Grade ${grade} Mobility`,
      symbol: '',
      mobilityGrade: grade,
      color: mobilityColors[grade],
    }))
  }

  return [
    {
      ...item,
      symbol: item.id === 'missing' ? 'X' : '',
      label: paletteLabels[item.id] ?? item.label,
      color: getChartingColor(item.id),
    },
  ]
}).sort(
  (first, second) =>
    paletteOrder.indexOf(first.id) - paletteOrder.indexOf(second.id),
)

export function ConditionPicker({
  planning,
  tooth,
  selectedSurfaces,
  selectedRegion,
  selection,
  onPrepareRoot,
  onApply,
}: ConditionPickerProps) {
  const [query, setQuery] = useState('')
  const [feedback, setFeedback] = useState('')

  const targetCount = getSelectionTargets(selection).length
  const filteredOptions = paletteOptions.filter((item) =>
    item.label.toLowerCase().includes(query.trim().toLowerCase()),
  )

  const applyCondition = (
    condition: ChartConditionType,
    mobilityGrade?: MobilityGrade,
    material?: FillingMaterial,
  ) => {
    if (clinicalRules[condition].grade && !mobilityGrade) return
    const error = onApply({
      condition,
      ...(condition === 'filling' && material ? { material } : {}),
      ...(planning ? { status: 'planned' as const } : {}),
      recordKind: planning ? 'planned' : 'existing',
      ...(mobilityGrade ? { mobilityGrade } : {}),
    })
    setFeedback(error ?? '')
    onPrepareRoot(undefined)
  }

  const selectionSummary =
    targetCount > 1
      ? `${targetCount} teeth selected`
      : !tooth
        ? 'Select a tooth to chart a condition'
        : selectedRegion
          ? `Tooth ${tooth.number} · ${selectedRegion}`
          : selectedSurfaces.length > 0
            ? `Tooth ${tooth.number} · ${selectedSurfaces.map((surface) => getDentalSurfaceLabel(tooth, surface)).join(', ')}`
            : `Tooth ${tooth.number} · Select one or more surfaces`

  return (
    <div className="condition-picker">
      <div className="condition-picker-options" aria-label="Chart conditions">
        <label className="condition-search">
          <span className="sr-only">Search chart conditions</span>
          <input
            type="search"
            value={query}
            placeholder="Search..."
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        {filteredOptions.map((item) => (
          <button
            type="button"
            key={`${item.id}-${item.material ?? item.mobilityGrade ?? 'default'}`}
            className={`picker-condition-option condition-${item.id}`}
            disabled={!tooth}
            title={tooth ? `Chart ${item.label} on tooth ${tooth.number}` : 'Select a tooth first'}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) {
                onPrepareRoot(
                  clinicalRules[item.id].rootIndicator ? item.id : undefined,
                )
              }
            }}
            onBlur={() => onPrepareRoot(undefined)}
            onClick={() =>
              applyCondition(item.id, item.mobilityGrade, item.material)
            }
          >
            <span
              className="picker-condition-symbol"
              style={{ backgroundColor: item.color, borderColor: item.color }}
              aria-hidden="true"
            >
              {item.symbol}
            </span>
            {item.label}
          </button>
        ))}
      </div>

      <span className="condition-selection-summary">
        {planning && 'Proposed · '}{selectionSummary}
      </span>
      {feedback && (
        <p className="odontogram-hint" role="status">
          {feedback}
        </p>
      )}
    </div>
  )
}
