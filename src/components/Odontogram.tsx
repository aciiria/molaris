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
} from '../types/dental'

interface OdontogramProps {
  selection: ToothSelection
  onSelectTooth: (tooth: DentalTooth, additive?: boolean) => void
  onClearSelection: () => void
  findings: readonly ChartFinding[]
  onSelectSurface: (tooth: DentalTooth, surface: DentalArea, additive?: boolean, rootSurface?: RootSurface) => void
  onClearTooth: (tooth: DentalTooth, additive?: boolean) => void
  onApplyFinding: (finding: FindingInput) => string | undefined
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
  const positionMark = structure === 'missing' ? '×' : structure === 'implant' ? 'I' : null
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
      onClick={(event) => onSelectTooth(tooth, additive(event))}
    >
      {tooth.number}
    </button>
  )

  return (
    <div
      className={`tooth-cell${isWholeToothSelected ? ' is-whole-selected' : ''}${structure === 'retained-root' || structure === 'implant' ? ' has-absent-crown' : ''}`}
      onDoubleClick={(event) => {
        event.preventDefault()
        onClearTooth(tooth)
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
                if (event.detail !== 2) onSelectSurface(tooth, surface, additive(event))
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelectSurface(tooth, surface, additive(event))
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
            fill={regionCondition ? getChartCondition(regionCondition)?.color
              : displayedRootFinding && isExistingFinding(displayedRootFinding) ? getChartCondition(displayedRootFinding.condition)?.color
                : selectedRegion ? '#a8cfee' : '#f5fafc'}
            role="button"
            tabIndex={0}
            aria-label={`Tooth ${tooth.number} — ${regionLabel}`}
            aria-pressed={!!selectedRegion}
            onClick={(event) => {
              if (event.detail !== 2) onSelectSurface(tooth, chartRegion, additive(event))
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelectSurface(tooth, chartRegion, additive(event))
              }
            }}
          >
            <title>{[regionLabel, ...rootFindings.map((finding) => `${finding.recordKind === 'planned' ? 'Planned ' : ''}${getChartCondition(finding.condition)?.label}`)].join(', ')}</title>
          </path>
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
}: OdontogramProps) {
  const [additiveMode, setAdditiveMode] = useState(false)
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
      />
    )
  }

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
            {batch.length > 1 ? `Selected: ${batch.map(({ tooth }) => tooth).join(', ')}` : selectedTooth && activeRegion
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
          {upperTeeth.map(renderTooth)}
        </div>
        <div className="chart-midline" aria-hidden="true" />
        <div className="chart-row lower-chart-row" aria-label="Lower teeth">
          {lowerTeeth.map(renderTooth)}
        </div>
      </div>
      <div className="odontogram-context">
        <p className="odontogram-hint">Click surfaces to chart · Double-click a tooth to clear</p>
        <div className="chart-region-actions"><button type="button" aria-pressed={additiveMode} onClick={() => setAdditiveMode(!additiveMode)}>Add teeth</button></div>
        {selectedTooth && (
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
      {selectedTooth && activeRegion === 'root' && (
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
      <ConditionPicker
        tooth={selectedTooth}
        selectedSurfaces={activeSurfaces}
        selectedRegion={activeRegion}
        selection={selection}
        onPrepareRoot={setPreviewCondition}
        onApply={onApplyFinding}
      />
    </section>
  )
}
