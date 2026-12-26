import { useEffect } from 'react'
import {
  getChartCondition,
  getChartingColor,
  statusOptions,
  treatmentOptions,
} from '../data/chartConditions'
import { getDentalSurfaceLabel } from '../data/dentalSurfaces'
import {
  clinicalRules,
  getRootIndicator,
  getStructuralConflicts,
  rootIndicatorLabels,
  rootIndicatorSymbols,
} from '../data/clinicalRules'
import { getToothDiagram, toothRegionPath } from './toothDiagram'
import { getToothByNumber } from '../data/fdiTeethData'
import type { ChartFinding } from '../types/dental'

interface AddedFindingsProps {
  planning: boolean
  onPlanChange: (value: boolean) => void
  findings: readonly ChartFinding[]
  onRemove: (findingId: string) => void
  focusedFindingId: string | null
  focusPulse: number
  onClearFocusedFinding: () => void
}

type EntryTab = 'findings' | 'treatments'

function FindingToothMap({ finding }: { finding: ChartFinding }) {
  const tooth = getToothByNumber(finding.tooth)
  const scope = clinicalRules[finding.condition].scope
  const indicator = getRootIndicator(finding)
  const isWholeTooth = !indicator && scope !== 'surfaces'
  if (!tooth) return null

  const color = getChartingColor(finding.condition, finding.material)

  return (
    <svg
      className={`finding-tooth-map condition-${finding.condition}`}
      viewBox={indicator ? '0 0 48 63' : '0 0 48 48'}
      aria-label={`Tooth ${finding.tooth} affected area`}
      role="img"
    >
      {getToothDiagram(tooth).map(({ path, surface }) => {
        const surfaceAffected =
          isWholeTooth || finding.surfaces.includes(surface)
        const fill =
          finding.condition === 'missing' ||
          finding.condition === 'crown' ||
          finding.condition === 'impacted'
            ? '#fff'
            : color
        return (
          <path
            key={path}
            d={path}
            fill={surfaceAffected ? fill : '#fff'}
            className={surfaceAffected ? 'is-affected' : ''}
          />
        )
      })}
      {(finding.condition === 'crown' || finding.condition === 'impacted') && (
        <circle
          className={`finding-condition-ring ring-${finding.condition}`}
          cx="24"
          cy="24"
          r="19"
        />
      )}
      {finding.condition === 'missing' && (
        <text className="missing-tooth-mark" x="24" y="25" aria-hidden="true">
          X
        </text>
      )}
      {indicator && (
        <>
          <path d={toothRegionPath} fill={color} className="is-affected" />
          <text className="chart-finding-marker" x="24" y="54" aria-hidden="true">
            {rootIndicatorSymbols[indicator]}
          </text>
        </>
      )}
    </svg>
  )
}

export function AddedFindings({
  findings,
  onRemove,
  planning, onPlanChange,
  focusedFindingId,
  focusPulse,
  onClearFocusedFinding,
}: AddedFindingsProps) {
  const activeTab: EntryTab = planning ? 'treatments' : 'findings'
  const structuralConflicts = getStructuralConflicts(findings)
  const focusedFinding = findings.find(
    (finding) => finding.id === focusedFindingId,
  )

  useEffect(() => {
    if (!focusedFinding || activeTab !== (
      focusedFinding.recordKind === 'planned'
        ? 'treatments'
        : 'findings'
    )) return

    const frame = window.requestAnimationFrame(() => {
      document
        .getElementById(`chart-entry-${focusedFinding.id}`)
        ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [activeTab, focusedFinding])

  const visibleFindings = findings.filter((finding) => {
    const isTreatment = finding.recordKind === 'planned'
    return activeTab === 'treatments' ? isTreatment : finding.recordKind !== 'planned'
  })

  return (
    <aside className="added-panel" aria-labelledby="added-title">
      <div className="added-heading">
        <h2 id="added-title">Chart Entries</h2>
      </div>
      <div className="entry-tabs" role="tablist" aria-label="Chart entry type">
        <button
          id="findings-tab"
          type="button"
          role="tab"
          aria-selected={activeTab === 'findings'}
          aria-controls="findings-panel"
          className={activeTab === 'findings' ? 'is-active' : ''}
          onClick={() => {
            onClearFocusedFinding()
            onPlanChange(false)
          }}
        >
          Current
        </button>
        <button
          id="treatments-tab"
          type="button"
          role="tab"
          aria-selected={activeTab === 'treatments'}
          aria-controls="findings-panel"
          className={activeTab === 'treatments' ? 'is-active' : ''}
          onClick={() => {
            onClearFocusedFinding()
            onPlanChange(true)
          }}
        >
          Proposed
        </button>
      </div>

      {visibleFindings.length === 0 ? (
        <div
          className="added-empty"
          id="findings-panel"
          role="tabpanel"
          aria-labelledby={`${activeTab}-tab`}
        >
          <strong>
            {activeTab === 'findings'
              ? 'No findings added yet'
              : 'No proposed changes yet'}
          </strong>
          <p>
            {activeTab === 'findings'
              ? 'Select a chart surface, then choose a condition.'
              : 'Select a position in the chart and choose the proposed result.'}
          </p>
        </div>
      ) : (
        <div
          className="added-list"
          id="findings-panel"
          role="tabpanel"
          aria-labelledby={`${activeTab}-tab`}
          aria-live="polite"
        >
          {visibleFindings.map((finding) => {
            const option = getChartCondition(finding.condition)
            const tooth = getToothByNumber(finding.tooth)
            const indicator = getRootIndicator(finding)
            const isTreatment =
              finding.recordKind === 'planned' || !!finding.treatment
            const surfaceText = finding.rootSurface && tooth
              ? `${finding.region === 'cervical' ? 'Cervical' : 'Root'} · ${getDentalSurfaceLabel(tooth, finding.rootSurface)}`
              : indicator
                ? rootIndicatorLabels[indicator]
                : finding.surfaces.length > 0
                  ? finding.surfaces.join('')
                  : clinicalRules[finding.condition].scope === 'crown'
                    ? 'Whole crown'
                    : clinicalRules[finding.condition].scope === 'position'
                      ? 'Tooth position'
                      : 'Whole tooth'
            const treatmentLabel = finding.treatment
              ? treatmentOptions.find(
                  (item) => item.value === finding.treatment,
                )?.label
              : option?.label ?? 'Planned treatment'
            const description = isTreatment
              ? [
                  treatmentLabel,
                  finding.status &&
                    statusOptions.find((item) => item.value === finding.status)
                      ?.label,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : finding.condition === 'filling'
                ? finding.material === 'amalgam' ? 'Amalgam' : finding.material === 'composite' ? 'Tooth-coloured' : option?.description
                : option?.description ?? 'Clinical finding'
            const color = getChartingColor(
              finding.condition,
              finding.material,
            )
            const structuralConflict =
              finding.recordKind !== 'planned' &&
              !finding.supersededBy &&
              structuralConflicts.get(finding.tooth)?.has(finding.condition)

            return (
              <article
                id={`chart-entry-${finding.id}`}
                className={`finding-card condition-${finding.condition}${finding.id === focusedFindingId ? ' is-focused' : ''}`}
                key={finding.id === focusedFindingId
                  ? `${finding.id}-${focusPulse}`
                  : finding.id}
              >
                <div className="finding-map-wrap">
                  <FindingToothMap finding={finding} />
                </div>
                <div className="finding-card-copy">
                  <div className="finding-card-topline">
                    <span className="finding-card-title">
                      <span
                        className="finding-color-dot"
                        style={{ backgroundColor: color }}
                        aria-hidden="true"
                      />
                      <strong>
                        {finding.tooth}
                        {surfaceText &&
                          !['Whole crown', 'Whole tooth', 'Tooth position'].includes(
                            surfaceText,
                          )
                          ? ` ${surfaceText}`
                          : ''}
                        {' - '}
                        {option?.label ?? finding.condition}
                      </strong>
                    </span>
                    <button
                      type="button"
                      className="remove-finding"
                      aria-label={`Remove ${option?.label ?? 'finding'} from tooth ${finding.tooth}`}
                      onClick={() => onRemove(finding.id)}
                    >
                      ×
                    </button>
                  </div>
                  <span className="finding-description">{description}</span>
                  {finding.notes && <span className="finding-metadata">{finding.notes}</span>}
                  {structuralConflict && (
                    <span className="finding-metadata">
                      Review: Structural findings on this tooth may conflict.
                    </span>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </aside>
  )
}
