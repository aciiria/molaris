import {
  getChartCondition,
  fillingMaterialOptions,
  statusOptions,
  treatmentOptions,
} from '../data/chartConditions'
import { dentalRegionLabels, getDentalSurfaceLabel } from '../data/dentalSurfaces'
import { getConflictingTeeth } from '../data/findingRules'
import { getToothDiagram, toothRegionPath } from './toothDiagram'
import { getToothByNumber } from '../data/fdiTeethData'
import type {
  ChartFinding,
} from '../types/dental'

interface AddedFindingsProps {
  findings: readonly ChartFinding[]
  onRemove: (findingId: string) => void
  onUpdateNotes: (findingId: string, notes: string) => void
}

function FindingToothMap({ finding }: { finding: ChartFinding }) {
  const option = getChartCondition(finding.condition)
  const tooth = getToothByNumber(finding.tooth)
  const isWholeTooth = !finding.region && !option?.surfaceBased
  if (!tooth) return null

  return (
    <svg
      className={`finding-tooth-map condition-${finding.condition}`}
      viewBox={finding.region ? "0 0 48 63" : "0 0 48 48"}
      aria-label={`Tooth ${finding.tooth} affected area`}
      role="img"
    >
      {getToothDiagram(tooth).map(({ path, surface }) => {
        const surfaceAffected =
          isWholeTooth || finding.surfaces.includes(surface)
        return (
          <path
            key={path}
            d={path}
            fill={surfaceAffected ? option?.color ?? '#fff' : '#fff'}
            className={surfaceAffected ? 'is-affected' : ''}
          />
        )
      })}
      {finding.region && <path d={toothRegionPath} fill={option?.color ?? '#fff'} className="is-affected" />}
    </svg>
  )
}

export function AddedFindings({
  findings,
  onRemove,
  onUpdateNotes,
}: AddedFindingsProps) {
  const conflictingTeeth = getConflictingTeeth(findings)

  return (
    <aside className="added-panel" aria-labelledby="added-title">
      <div className="added-heading">
        <div>
          <p className="section-eyebrow">EXAM FINDINGS</p>
          <h2 id="added-title">Added</h2>
        </div>
        <span className="added-count">{findings.length}</span>
      </div>

      {findings.length === 0 ? (
        <div className="added-empty">
          <span className="empty-chart-icon" aria-hidden="true">＋</span>
          <strong>No findings added yet</strong>
          <p>Select a chart surface when needed, then choose a condition.</p>
        </div>
      ) : (
        <div className="added-list" aria-live="polite">
          <h3 className="added-list-heading">Findings</h3>
          {findings.map((finding) => {
            const option = getChartCondition(finding.condition)
            const tooth = getToothByNumber(finding.tooth)
            const surfaceText = finding.region ? dentalRegionLabels[finding.region] :
              finding.surfaces.length > 0
                ? tooth
                  ? finding.surfaces
                      .map((surface) => getDentalSurfaceLabel(tooth, surface))
                      .join(', ')
                  : finding.surfaces.join(', ')
                : 'Whole tooth'

            return (
              <article
                className={`finding-card condition-${finding.condition}`}
                key={finding.id}
              >
                <div className="finding-map-wrap">
                  <FindingToothMap finding={finding} />
                </div>
                <div className="finding-card-copy">
                  <div className="finding-card-topline">
                    <strong>Tooth {finding.tooth}</strong>
                    <button
                      type="button"
                      className="remove-finding"
                      aria-label={`Remove ${option?.label ?? 'finding'} from tooth ${finding.tooth}`}
                      onClick={() => onRemove(finding.id)}
                    >
                      ×
                    </button>
                  </div>
                  <span className="finding-condition-name">
                    {option?.label ?? finding.condition}
                    {finding.material
                      ? ` · ${fillingMaterialOptions.find((item) => item.value === finding.material)?.label ?? finding.material}`
                      : ''}
                  </span>
                  <span className="finding-surfaces">{surfaceText}</span>
                  {(finding.treatment || finding.status) && (
                    <span className="finding-metadata">
                      {finding.treatment &&
                        treatmentOptions.find(
                          (item) => item.value === finding.treatment,
                        )?.label}
                      {finding.treatment && finding.status ? ' · ' : ''}
                      {finding.status &&
                        statusOptions.find(
                          (item) => item.value === finding.status,
                        )?.label}
                    </span>
                  )}
                  {conflictingTeeth.has(finding.tooth) && finding.condition === 'missing' && (
                    <span className="finding-metadata">Review: Missing overlaps with another finding on this tooth.</span>
                  )}
                  <label className="finding-note-field">
                    <span className="sr-only">
                      Notes for {option?.label ?? finding.condition} on tooth{' '}
                      {finding.tooth}
                    </span>
                    <textarea
                      rows={2}
                      value={finding.notes}
                      onChange={(event) =>
                        onUpdateNotes(finding.id, event.currentTarget.value)
                      }
                      placeholder="Add a note to this entry…"
                    />
                  </label>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </aside>
  )
}
