import { Plus, Undo2, Redo2 } from 'lucide-react'
import { useState } from 'react'
import { clinicalRules, getRootIndicator, isExistingFinding, rootIndicatorLabels, rootIndicatorSymbols } from '../data/clinicalRules'
import type { FindingInput, RootIndicator } from '../data/clinicalRules'
import { dentalRegionLabels, getDentalSurfaceLabel } from '../data/dentalSurfaces'
import { getStructuralAppearance, getVisualCondition } from '../data/findingRules'
import { getSelectedTarget, getSelectionTargets } from '../data/toothSelection'
import type { ToothSelection } from '../data/toothSelection'
import { getToothDiagram, toothRegionPath } from './toothDiagram'
import { fdiTeeth, getToothByNumber } from '../data/fdiTeethData'
import {
  getChartingColor,
  getChartCondition,
} from '../data/chartConditions'
import { ConditionPicker } from './ConditionPicker'
import type {
  ChartConditionType,
  ChartFinding,
  DentalArea,
  RootSurface,
  DentalRegion,
  DentalSurface,
  DentalTooth,
  FdiToothNumber,
} from '../types/dental'

interface OdontogramProps {
  additiveMode: boolean
  setAdditiveMode: (enabled: boolean) => void
  planning: boolean
  onNewExamination: () => void
  onRedo: () => void
  canRedo: boolean
  hasInformation: boolean
  selection: ToothSelection
  onSelectTooth: (tooth: DentalTooth, additive?: boolean) => void
  onClearSelection: () => void
  findings: readonly ChartFinding[]
  onSelectSurface: (tooth: DentalTooth, surface: DentalArea, additive?: boolean, rootSurface?: RootSurface) => void
  onClearTooth: (tooth: DentalTooth, additive?: boolean) => void
  onApplyFinding: (finding: FindingInput) => string | undefined
  onUndo: () => void
  canUndo: boolean
  onClearAll: () => void
  onDeleteTeeth: (teeth: readonly FdiToothNumber[]) => void
}

interface ToothCellProps {
  tooth: DentalTooth
  findings: readonly ChartFinding[]
  selectedSurfaces: readonly DentalSurface[]
  selectedRegion?: DentalRegion
  previewIndicator?: RootIndicator
  additiveMode: boolean
  isWholeToothSelected: boolean
  onSelectTooth: (tooth: DentalTooth, additive?: boolean) => void
  onSelectSurface: (tooth: DentalTooth, surface: DentalArea, additive?: boolean, rootSurface?: RootSurface) => void
  onClearTooth: (tooth: DentalTooth, additive?: boolean) => void
  deleteMode: boolean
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
  previewIndicator,
  additiveMode,
  isWholeToothSelected,
  onSelectTooth,
  onSelectSurface,
  onClearTooth,
  deleteMode,
}: ToothCellProps) {
  const toothFindings = findings.filter((finding) => finding.tooth === tooth.number)
  const structure = getStructuralAppearance(toothFindings)
  const rootFindings = toothFindings.filter((finding) => getRootIndicator(finding))
    .sort((a, b) => Number(isExistingFinding(b)) - Number(isExistingFinding(a)) ||
      clinicalRules[b.condition].priority - clinicalRules[a.condition].priority)
  const indicator = selectedRegion ?? previewIndicator ?? (rootFindings[0] && getRootIndicator(rootFindings[0]))
  const chartRegion = indicator === 'cervical' ? 'cervical' : 'root'
  const displayedRootFinding = rootFindings.find((finding) => getRootIndicator(finding) === indicator)
  const regionCondition = indicator && (chartRegion === indicator
    ? getVisualCondition(toothFindings.filter((finding) => getRootIndicator(finding) === indicator), chartRegion)
    : undefined)
  const regionLabel = indicator && rootIndicatorLabels[indicator]
  const markers = [...new Set(rootFindings.map((finding) => {
    const symbol = rootIndicatorSymbols[getRootIndicator(finding)!]
    return finding.recordKind === 'planned' ? `P:${symbol}` : symbol
  }))]
  const positionMark = structure === 'missing' ? 'X' : structure === 'implant' ? 'I' : null
  const ringCondition = toothFindings.find(
    (finding) =>
      (finding.condition === 'crown' || finding.condition === 'impacted') &&
      isExistingFinding(finding),
  )?.condition
  const mobility = toothFindings.find((finding) => finding.condition === 'mobility' && isExistingFinding(finding))
  const hasPlan = toothFindings.some((finding) => finding.recordKind === 'planned')
  function additive(event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) {
    return additiveMode || event.shiftKey || event.ctrlKey || event.metaKey
  }
  const isUpper = tooth.arch === 'upper'
  const toothNumber = (
    <button
      type="button"
      className="tooth-cell-number"
      aria-label={`Select whole tooth ${tooth.number}`}
      aria-pressed={isWholeToothSelected}
      onClick={(event) => onSelectTooth(tooth, deleteMode || additive(event))}
    >
      {tooth.number}
    </button>
  )

  return (
    <div
      className={`tooth-cell${isWholeToothSelected ? ' is-whole-selected' : ''}${structure === 'retained-root' || structure === 'implant' ? ' has-absent-crown' : ''}`}
      onDoubleClick={(event) => {
        event.preventDefault()
        if (!deleteMode) onClearTooth(tooth)
      }}
    >
      {!isUpper && toothNumber}
      <svg
        className={indicator ? "tooth-surface-map has-region" : "tooth-surface-map"}
        viewBox={indicator ? "0 0 48 63" : "0 0 48 48"}
        role="group"
        aria-label={`Tooth ${tooth.number} chart surfaces`}
      >
        {getToothDiagram(tooth).map(({ surface, path }) => {
          const condition = structure === 'retained-root' || structure === 'implant' ? undefined : getVisualCondition(toothFindings, surface)
          const isFocused = selectedSurfaces.includes(surface)
          const label = getDentalSurfaceLabel(tooth, surface)
          const isCentral = surface === 'O' || surface === 'I'
          const filling =
            condition === 'filling'
              ? toothFindings.find(
                  (finding) =>
                    finding.condition === 'filling' &&
                    isExistingFinding(finding) &&
                    !finding.region &&
                    finding.surfaces.includes(surface),
                )
              : undefined
          const fill =
            condition === 'missing' ||
            condition === 'crown' ||
            condition === 'impacted'
              ? '#fff'
              : condition
                ? getChartingColor(condition, filling?.material)
                : '#fff'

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
              fill={fill}
              role="button"
              tabIndex={0}
              aria-label={`Tooth ${tooth.number} — ${label} (${surface})`}
              aria-pressed={isFocused}
              onClick={(event) => {
                if (event.detail === 2) return
                if (deleteMode) onSelectTooth(tooth, true)
                else onSelectSurface(tooth, surface, additive(event))
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  if (deleteMode) onSelectTooth(tooth, true)
                  else onSelectSurface(tooth, surface, additive(event))
                }
              }}
            >
              <title>{`Tooth ${tooth.number} — ${label} (${surface})`}</title>
            </path>
          )
        })}
        {indicator && (
          <path
            className={`chart-surface-zone chart-region-zone${selectedRegion ? ' is-focused' : ''}`}
            d={toothRegionPath}
            fill={regionCondition ? getChartingColor(regionCondition, displayedRootFinding?.material)
              : displayedRootFinding && isExistingFinding(displayedRootFinding) ? getChartingColor(displayedRootFinding.condition, displayedRootFinding.material)
                : selectedRegion ? '#a8cfee' : '#f5fafc'}
            role="button"
            tabIndex={0}
            aria-label={`Tooth ${tooth.number} — ${regionLabel}`}
            aria-pressed={!!selectedRegion}
            onClick={(event) => {
              if (event.detail === 2) return
              if (deleteMode) onSelectTooth(tooth, true)
              else onSelectSurface(tooth, chartRegion, additive(event))
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                if (deleteMode) onSelectTooth(tooth, true)
                else onSelectSurface(tooth, chartRegion, additive(event))
              }
            }}
          >
            <title>{[regionLabel, ...rootFindings.map((finding) => `${finding.recordKind === 'planned' ? 'Planned ' : ''}${getChartCondition(finding.condition)?.label}`)].join(', ')}</title>
          </path>
        )}
        {ringCondition && (
          <circle
            className={`chart-condition-ring ring-${ringCondition}`}
            cx="24"
            cy="24"
            r="19"
            aria-hidden="true"
          />
        )}
        {indicator && markers.length > 0 && (
          <text className="chart-finding-marker" x="24" y="54" aria-hidden="true">{markers.join(' · ')}</text>
        )}
        {positionMark && (
          <text
            className="missing-tooth-mark"
            x="24"
            y="29"
            aria-hidden="true"
          >
            {positionMark}
          </text>
        )}
        {(mobility || hasPlan) && (
          <text className="chart-finding-marker" x="24" y="10" aria-hidden="true">
            {[mobility && `M${mobility.mobilityGrade}`, hasPlan && 'P'].filter(Boolean).join(' · ')}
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
  additiveMode, setAdditiveMode, planning, onRedo, canRedo, hasInformation,
  onNewExamination,
  onUndo,
  canUndo,
  onClearAll,
  onDeleteTeeth,
}: OdontogramProps) {
  const [deleteMode, setDeleteMode] = useState(false)
  const [previewCondition, setPreviewCondition] = useState<ChartConditionType>()
  const batch = getSelectionTargets(selection)
  const upperTeeth = getTeethInChartOrder('upper')
  const lowerTeeth = getTeethInChartOrder('lower')
  const selectedTooth = selection.kind === 'none' ? undefined : getToothByNumber(selection.tooth)
  const activeTarget = selectedTooth && getSelectedTarget(selection, selectedTooth.number)
  const activeRegion = activeTarget?.kind === 'region' ? activeTarget.region : undefined
  const activeSurfaces = activeTarget?.kind === 'surfaces' ? activeTarget.surfaces : []
  const previewIndicator = previewCondition && clinicalRules[previewCondition].rootIndicator

  function renderTooth(tooth: DentalTooth) {
    const target = getSelectedTarget(selection, tooth.number)
    return (
      <ToothCell
        key={tooth.number}
        tooth={tooth}
        findings={findings}
        additiveMode={additiveMode}
        selectedSurfaces={target?.kind === 'surfaces' ? target.surfaces : []}
        selectedRegion={target?.kind === 'region' ? target.region : undefined}
        previewIndicator={target && previewIndicator || undefined}
        isWholeToothSelected={target?.kind === 'tooth'}
        onSelectTooth={onSelectTooth}
        onSelectSurface={onSelectSurface}
        onClearTooth={onClearTooth}
        deleteMode={deleteMode}
      />
    )
  }

  return (
    <section
      id="odontogram-section"
      className="chart-panel"
      aria-labelledby="odontogram-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          onClearSelection()
          setDeleteMode(false)
        }
      }}
    >
      <div className="section-title-row">
        <h2 id="odontogram-title">2D Charting</h2>
        <div className="chart-heading-detail">
          <span className="chart-tip">
            {deleteMode
              ? `Select teeth to delete${batch.length ? ` · ${batch.length} selected` : ''}`
              : batch.length > 1 ? `Selected: ${batch.map(({ tooth }) => tooth).join(', ')}` : selectedTooth && activeRegion
              ? `Selected: tooth ${selectedTooth.number} · ${dentalRegionLabels[activeRegion]}`
              : selectedTooth && activeSurfaces.length > 0
              ? `Selected: tooth ${selectedTooth.number} · ${activeSurfaces.map((surface) => getDentalSurfaceLabel(selectedTooth, surface)).join(', ')}`
              : 'Select one or more surfaces, then choose a condition'}
          </span>
          <span className="teeth-count">32 teeth</span>
        </div>
        <button className="new-examination" type="button" onClick={onNewExamination}>
          <Plus size={17} aria-hidden="true" /> New Examination
        </button>
      </div>
      <div className="straight-odontogram">
        <div className="chart-row upper-chart-row" aria-label="Upper teeth">
          {upperTeeth.map(renderTooth)}
        </div>
        <div className="chart-midline" aria-hidden="true" />
        <div className="chart-row lower-chart-row" aria-label="Lower teeth">
          {lowerTeeth.map(renderTooth)}
        </div>
      </div>
      <div className="odontogram-context">
        <p className="odontogram-hint">
          {deleteMode
            ? 'Select teeth on the chart, then confirm deletion'
            : 'Click surfaces to chart · Double-click a tooth to clear'}
        </p>
        <div className="chart-region-actions chart-management-actions" role="group" aria-label="Tooth selection and deletion">
          {!deleteMode && (
            <button type="button" aria-pressed={additiveMode} onClick={() => setAdditiveMode(!additiveMode)}>
              Select multiple
            </button>
          )}
          <button type="button" disabled={!batch.length} onClick={onClearSelection}>Clear Selection</button>
          <button type="button" aria-label="Undo" title="Undo chart change" disabled={!canUndo} onClick={onUndo}><Undo2 size={16} /></button>
          <button type="button" aria-label="Redo" title="Redo chart change" disabled={!canRedo} onClick={onRedo}><Redo2 size={16} /></button>
          {deleteMode ? (
            <>
              <button
                type="button"
                className="is-destructive"
                disabled={batch.length === 0}
                onClick={() => {
                  onDeleteTeeth(batch.map(({ tooth }) => tooth))
                  onClearSelection()
                  setDeleteMode(false)
                }}
              >
                Delete selected{batch.length ? ` (${batch.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearSelection()
                  setDeleteMode(false)
                }}
              >
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setAdditiveMode(false)
                  onClearSelection()
                  setDeleteMode(true)
                }}
              >
                Delete
              </button>
              <button type="button" disabled={!hasInformation} onClick={onClearAll}>
                Clear All
              </button>
            </>
          )}
        </div>
        {!deleteMode && selectedTooth && (
          <div className="chart-region-actions" role="group" aria-label={`Chart regions for tooth ${selectedTooth.number}`}>
            {(['root', 'cervical'] as const).map((region) => (
              <button key={region} type="button" aria-pressed={activeRegion === region}
                onClick={() => onSelectSurface(selectedTooth, region, additiveMode || batch.length > 1)}>
                {dentalRegionLabels[region]}
              </button>
            ))}
          </div>
        )}
      </div>
      {!deleteMode && selectedTooth && activeRegion === 'root' && (
        <div className="chart-region-actions" role="group" aria-label="Exposed root surfaces">
          {(['M', 'D', 'B', 'L'] as const).map((side) => (
            <button key={side} type="button"
              aria-pressed={activeTarget?.kind === 'region' && activeTarget.rootSurface === side}
              onClick={() => onSelectSurface(selectedTooth, 'root', additiveMode || batch.length > 1, side)}>
              Root · {getDentalSurfaceLabel(selectedTooth, side)}
            </button>
          ))}
        </div>
      )}
      {deleteMode ? (
        <div className="delete-selection-message" role="status">
          {batch.length
            ? `${batch.length} tooth${batch.length === 1 ? '' : 's'} selected`
            : 'Choose one or more teeth to remove their chart entries.'}
        </div>
      ) : (
        <ConditionPicker
          planning={planning}
          tooth={selectedTooth}
          selectedSurfaces={activeSurfaces}
          selectedRegion={activeRegion}
          selection={selection}
          onPrepareRoot={setPreviewCondition}
          onApply={onApplyFinding}
        />
      )}
    </section>
  )
}
