import { useState } from 'react'
import { clinicalRules } from '../data/clinicalRules'
import type { FindingInput } from '../data/clinicalRules'
import { getSelectionTargets } from '../data/toothSelection'
import type { ToothSelection } from '../data/toothSelection'
import { dentalRegionLabels, getDentalSurfaceLabel } from '../data/dentalSurfaces'
import {
  conditionCatalog,
  conditionTabs,
  fillingMaterialOptions,
  statusOptions,
  treatmentOptions,
} from '../data/chartConditions'
import type {
  ChartConditionType,
  FindingRecordKind,
  MobilityGrade,
  ChartStatusType,
  ChartTreatmentType,
  DentalRegion,
  DentalSurface,
  DentalTooth,
  FillingMaterial,
} from '../types/dental'

interface ConditionPickerProps {
  tooth: DentalTooth | undefined
  selectedSurfaces: readonly DentalSurface[]
  selectedRegion?: DentalRegion
  selection: ToothSelection
  onPrepareRoot: (condition: ChartConditionType | undefined) => void
  onApply: (finding: FindingInput) => string | undefined
}

export function ConditionPicker({
  tooth,
  selectedSurfaces,
  selectedRegion,
  selection,
  onPrepareRoot,
  onApply,
}: ConditionPickerProps) {
  const [category, setCategory] = useState('all')
  const [material, setMaterial] = useState<FillingMaterial | ''>('')
  const [treatment, setTreatment] = useState<ChartTreatmentType | ''>('')
  const [status, setStatus] = useState<ChartStatusType>('planned')
  const [recordKind, setRecordKind] = useState<FindingRecordKind>('existing')
  const [mobilityPending, setMobilityPending] = useState(false)
  const [feedback, setFeedback] = useState('')

  const options =
    category === 'all'
      ? conditionCatalog
      : conditionTabs.find((tab) => tab.id === category)?.items ?? []

  const targetCount = getSelectionTargets(selection).length
  const applyCondition = (condition: ChartConditionType, mobilityGrade?: MobilityGrade) => {
    if (clinicalRules[condition].grade && !mobilityGrade) {
      setMobilityPending(true)
      setFeedback('')
      return
    }
    const error = onApply({
      condition,
      ...(condition === 'filling' && material ? { material } : {}),
      ...(treatment ? { treatment } : {}),
      ...(mobilityGrade ? { mobilityGrade } : {}),
      recordKind,
      ...(recordKind === 'planned' || treatment ? { status } : {}),
    })
    setFeedback(error ?? '')
    setMobilityPending(false)
    onPrepareRoot(undefined)
  }

  return (
    <div className="condition-picker">
      <div className="condition-picker-toolbar">
        <label className="category-select-label">
          <span>Category</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.currentTarget.value)}
          >
            <option value="all">All (default)</option>
            {conditionTabs.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.label}
              </option>
            ))}
          </select>
        </label>
        <span className="condition-selection-summary">
          {targetCount > 1 ? `${targetCount} teeth selected` : !tooth ? 'Select a tooth to chart a condition' : selectedRegion ? `Tooth ${tooth.number} · ${dentalRegionLabels[selectedRegion]}` : selectedSurfaces.length > 0
            ? `Tooth ${tooth.number} · ${selectedSurfaces.map((surface) => `${getDentalSurfaceLabel(tooth, surface)} (${surface})`).join(', ')}`
            : `Tooth ${tooth.number} · Select one or more surfaces for surface findings`}
        </span>
      </div>

      <div className="condition-picker-options" aria-label="Chart conditions">
        {options.map((item) => (
          <button
            type="button"
            key={item.id}
            className="picker-condition-option"
            disabled={!tooth}
            title={tooth ? `Chart ${item.label} on tooth ${tooth.number}` : 'Select a tooth first'}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) {
                onPrepareRoot(clinicalRules[item.id].rootIndicator ? item.id : undefined)
              }
            }}
            onBlur={() => onPrepareRoot(undefined)}
            onClick={() => applyCondition(item.id)}
          >
            <span
              className="picker-condition-symbol"
              style={{ backgroundColor: item.color }}
              aria-hidden="true"
            >
              {item.symbol}
            </span>
            {item.label}
          </button>
        ))}
      </div>

      {feedback && <p className="odontogram-hint" role="status">{feedback}</p>}
      {mobilityPending && tooth && (
        <div className="chart-region-actions" role="group" aria-label="Mobility grade">
          <span>Mobility grade</span>
          {([1, 2, 3] as const).map((grade) => (
            <button key={grade} type="button" aria-label={`Record mobility grade ${grade}`}
              onClick={() => applyCondition('mobility', grade)}>{grade}</button>
          ))}
          <button type="button" onClick={() => setMobilityPending(false)}>Cancel</button>
        </div>
      )}
      <div className="condition-metadata-controls">
        <label className="condition-field">
          <span>Record as</span>
          <select value={recordKind} onChange={(event) =>
            setRecordKind(event.currentTarget.value === 'planned' ? 'planned' : 'existing')}>
            <option value="existing">Existing finding</option>
            <option value="planned">Planned treatment</option>
          </select>
        </label>
        {options.some((item) => item.id === 'filling') && (
          <label className="condition-field">
            <span>Filling material <small>Optional</small></span>
            <select
              value={material}
              onChange={(event) => {
                const option = fillingMaterialOptions.find(
                  (item) => item.value === event.currentTarget.value,
                )
                setMaterial(option?.value ?? '')
              }}
            >
              <option value="">Not specified</option>
              {fillingMaterialOptions.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="condition-field">
          <span>Treatment <small>Optional</small></span>
          <select
            value={treatment}
            onChange={(event) => {
              const option = treatmentOptions.find(
                (item) => item.value === event.currentTarget.value,
              )
              setTreatment(option?.value ?? '')
            }}
          >
            <option value="">None selected</option>
            {treatmentOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="condition-field">
          <span>Treatment status</span>
          <select
            disabled={recordKind === 'existing' && !treatment}
            value={status}
            onChange={(event) => {
              const option = statusOptions.find(
                (item) => item.value === event.currentTarget.value,
              )
              if (option) setStatus(option.value)
            }}
          >
            {statusOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  )
}
