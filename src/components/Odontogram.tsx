import { dentalRegionLabels, getDentalSurfaceLabel } from '../data/dentalSurfaces'
import { getVisualCondition } from '../data/findingRules'
import type { ToothSelection } from '../data/toothSelection'
import { getToothDiagram, toothRegionPath } from './toothDiagram'
import { fdiTeeth, getToothByNumber } from '../data/fdiTeethData'
import {
  getChartCondition,
} from '../data/chartConditions'
import { ConditionPicker } from './ConditionPicker'
import type {
  ChartFinding,
  DentalArea,
  DentalRegion,
  DentalSurface,
  DentalTooth,
} from '../types/dental'

interface OdontogramProps {
  selection: ToothSelection
  onSelectTooth: (tooth: DentalTooth) => void
  onClearSelection: () => void
  findings: readonly ChartFinding[]
  onSelectSurface: (tooth: DentalTooth, surface: DentalArea) => void
  onClearTooth: (tooth: DentalTooth) => void
  onApplyFinding: (
    finding: Omit<ChartFinding, 'id' | 'tooth'>,
  ) => void
}

interface ToothCellProps {
  tooth: DentalTooth
  findings: readonly ChartFinding[]
  selectedSurfaces: readonly DentalSurface[]
  selectedRegion?: DentalRegion
  isWholeToothSelected: boolean
  onSelectTooth: (tooth: DentalTooth) => void
  onSelectSurface: (tooth: DentalTooth, surface: DentalArea) => void
  onClearTooth: (tooth: DentalTooth) => void
}

function getTeethInChartOrder(arch: DentalTooth['arch']) {
  const archTeeth = fdiTeeth.filter((tooth) => tooth.arch === arch)
  const patientRightQuadrant = arch === 'upper' ? 1 : 4
  const patientLeftQuadrant = arch === 'upper' ? 2 : 3

  return [
    ...archTeeth
      .filter((tooth) => tooth.quadrant === patientRightQuadrant)
      .sort((a, b) => b.position - a.position),
    ...archTeeth
      .filter((tooth) => tooth.quadrant === patientLeftQuadrant)
      .sort((a, b) => a.position - b.position),
  ]
}

function ToothCell({
  tooth,
  findings,
  selectedSurfaces,
  selectedRegion,
  isWholeToothSelected,
  onSelectTooth,
  onSelectSurface,
  onClearTooth,
}: ToothCellProps) {
  const toothFindings = findings.filter((finding) => finding.tooth === tooth.number)
  const regionCondition = selectedRegion && getVisualCondition(toothFindings, selectedRegion)
  const regionLabel = selectedRegion && dentalRegionLabels[selectedRegion]
  const isUpper = tooth.arch === 'upper'
  const toothNumber = (
    <button
      type="button"
      className="tooth-cell-number"
      aria-label={`Select whole tooth ${tooth.number}`}
      aria-pressed={isWholeToothSelected}
      onClick={() => onSelectTooth(tooth)}
    >
      {tooth.number}
    </button>
  )

  return (
    <div
      className={isWholeToothSelected ? "tooth-cell is-whole-selected" : "tooth-cell"}
      onDoubleClick={(event) => {
        event.preventDefault()
        onClearTooth(tooth)
      }}
    >
      {!isUpper && toothNumber}
      <svg
        className={selectedRegion ? "tooth-surface-map has-region" : "tooth-surface-map"}
        viewBox={selectedRegion ? "0 0 48 63" : "0 0 48 48"}
        role="group"
        aria-label={`Tooth ${tooth.number} chart surfaces`}
      >
        {getToothDiagram(tooth).map(({ surface, path }) => {
          const condition = getVisualCondition(toothFindings, surface)
          const isFocused = selectedSurfaces.includes(surface)
          const label = getDentalSurfaceLabel(tooth, surface)
          const isCentral = surface === 'O' || surface === 'I'

          return (
            <path
              key={surface}
              className={[
                'chart-surface-zone',
                isCentral ? 'is-central' : '',
                condition ? `has-${condition}` : '',
                isFocused ? 'is-focused' : '',
              ].filter(Boolean).join(' ')}
              d={path}
              fill={
                (condition && getChartCondition(condition)?.color) ?? '#fff'
              }
              role="button"
              tabIndex={0}
              aria-label={`Tooth ${tooth.number} — ${label} (${surface})`}
              aria-pressed={isFocused}
              onClick={(event) => {
                if (event.detail !== 2) onSelectSurface(tooth, surface)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelectSurface(tooth, surface)
                }
              }}
            >
              <title>{`Tooth ${tooth.number} — ${label} (${surface})`}</title>
            </path>
          )
        })}
        {selectedRegion && (
          <path
            className="chart-surface-zone chart-region-zone is-focused"
            d={toothRegionPath}
            fill={regionCondition ? getChartCondition(regionCondition)?.color : '#a8cfee'}
            role="button"
            tabIndex={0}
            aria-label={`Tooth ${tooth.number} — ${regionLabel}`}
            aria-pressed={true}
            onClick={(event) => {
              if (event.detail !== 2) onSelectSurface(tooth, selectedRegion)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelectSurface(tooth, selectedRegion)
              }
            }}
          >
            <title>{regionLabel}</title>
          </path>
        )}
        {getVisualCondition(toothFindings) === 'missing' && (
          <text
            className="missing-tooth-mark"
            x="24"
            y="29"
            aria-hidden="true"
          >
            ×
          </text>
        )}
      </svg>
      {isUpper && toothNumber}
    </div>
  )
}

export function Odontogram({
  selection,
  onSelectTooth,
  onClearSelection,
  findings,
  onSelectSurface,
  onClearTooth,
  onApplyFinding,
}: OdontogramProps) {
  const upperTeeth = getTeethInChartOrder('upper')
  const lowerTeeth = getTeethInChartOrder('lower')
  const selectedTooth = selection.kind === 'none' ? undefined : getToothByNumber(selection.tooth)
  const activeRegion = selection.kind === 'region' ? selection.region : undefined
  const activeSurfaces = selection.kind === 'surfaces' ? selection.surfaces : []

  return (
    <section
      id="odontogram-section"
      className="chart-panel"
      aria-labelledby="odontogram-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClearSelection()
      }}
    >
      <div className="section-title-row">
        <h2 id="odontogram-title">2D Odontogram</h2>
        <div className="chart-heading-detail">
          <span className="chart-tip">
            {selectedTooth && activeRegion
              ? `Selected: tooth ${selectedTooth.number} · ${dentalRegionLabels[activeRegion]}`
              : selectedTooth && activeSurfaces.length > 0
              ? `Selected: tooth ${selectedTooth.number} · ${activeSurfaces.map((surface) => getDentalSurfaceLabel(selectedTooth, surface)).join(', ')}`
              : 'Select one or more surfaces, then choose a condition'}
          </span>
          <span className="teeth-count">32 teeth</span>
        </div>
      </div>
      <div className="straight-odontogram">
        <div className="chart-row upper-chart-row" aria-label="Upper teeth">
          {upperTeeth.map((tooth) => (
            <ToothCell
              key={tooth.number}
              tooth={tooth}
              findings={findings}
              selectedSurfaces={selectedTooth?.number === tooth.number ? activeSurfaces : []}
              selectedRegion={selectedTooth?.number === tooth.number ? activeRegion : undefined}
              isWholeToothSelected={selection.kind === 'tooth' && selection.tooth === tooth.number}
              onSelectTooth={onSelectTooth}
              onSelectSurface={onSelectSurface}
              onClearTooth={onClearTooth}
            />
          ))}
        </div>
        <div className="chart-midline" aria-hidden="true" />
        <div className="chart-row lower-chart-row" aria-label="Lower teeth">
          {lowerTeeth.map((tooth) => (
            <ToothCell
              key={tooth.number}
              tooth={tooth}
              findings={findings}
              selectedSurfaces={selectedTooth?.number === tooth.number ? activeSurfaces : []}
              selectedRegion={selectedTooth?.number === tooth.number ? activeRegion : undefined}
              isWholeToothSelected={selection.kind === 'tooth' && selection.tooth === tooth.number}
              onSelectTooth={onSelectTooth}
              onSelectSurface={onSelectSurface}
              onClearTooth={onClearTooth}
            />
          ))}
        </div>
      </div>
      <div className="odontogram-context">
        <p className="odontogram-hint">Click surfaces to chart · Double-click a tooth to clear</p>
        {selectedTooth && (
          <div className="chart-region-actions" role="group" aria-label={`Chart regions for tooth ${selectedTooth.number}`}>
            {(['root', 'cervical'] as const).map((region) => (
              <button key={region} type="button" aria-pressed={activeRegion === region}
                onClick={() => onSelectSurface(selectedTooth, region)}>
                {dentalRegionLabels[region]}
              </button>
            ))}
          </div>
        )}
      </div>
      <ConditionPicker
        tooth={selectedTooth}
        selectedSurfaces={activeSurfaces}
        selectedRegion={activeRegion}
        onApply={onApplyFinding}
      />
    </section>
  )
}
