import { useState } from 'react'
import { dentalRegionLabels, getDentalSurfaceLabel } from '../data/dentalSurfaces'
import {
  conditionCatalog,
  conditionTabs,
  fillingMaterialOptions,
  getChartCondition,
  statusOptions,
  treatmentOptions,
} from '../data/chartConditions'
import type {
  ChartConditionType,
  ChartFinding,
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
  onApply: (finding: Omit<ChartFinding, 'id' | 'tooth'>) => void
}

export function ConditionPicker({
  tooth,
  selectedSurfaces,
  selectedRegion,
  onApply,
}: ConditionPickerProps) {
  const [category, setCategory] = useState('all')
  const [material, setMaterial] = useState<FillingMaterial | ''>('')
  const [treatment, setTreatment] = useState<ChartTreatmentType | ''>('')
  const [status, setStatus] = useState<ChartStatusType>('planned')

  const options =
    category === 'all'
      ? conditionCatalog
      : conditionTabs.find((tab) => tab.id === category)?.items ?? []

  const hasArea = !!selectedRegion || selectedSurfaces.length > 0

  const applyCondition = (condition: ChartConditionType) => {
    const option = getChartCondition(condition)
    if (!tooth || !option || (option.surfaceBased && !hasArea)) return

    onApply({
      condition,
      surfaces: !selectedRegion && option.surfaceBased ? [...selectedSurfaces] : [],
      ...(selectedRegion ? { region: selectedRegion } : {}),
      ...(condition === 'filling' && material ? { material } : {}),
      ...(treatment ? { treatment } : {}),
      status,
      notes: '',
    })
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
          {!tooth ? 'Select a tooth to chart a condition' : selectedRegion ? `Tooth ${tooth.number} · ${dentalRegionLabels[selectedRegion]}` : selectedSurfaces.length > 0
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
            disabled={!tooth || (item.surfaceBased && !hasArea)}
            title={
              !tooth ? 'Select a tooth first' : item.surfaceBased && !hasArea
                ? 'Select one or more tooth surfaces first'
                : `Chart ${item.label} on tooth ${tooth.number}`
            }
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

      <div className="condition-metadata-controls">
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
          <span>Status</span>
          <select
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
