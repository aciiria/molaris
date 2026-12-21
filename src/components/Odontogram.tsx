import { fdiTeeth } from '../data/fdiTeethData'
import {
  getChartCondition,
  getDentalSurfaceLabel,
} from '../data/chartConditions'
import { ConditionPicker } from './ConditionPicker'
import type {
  ChartFinding,
  DentalSurface,
  DentalTooth,
  FdiToothNumber,
} from '../types/dental'

interface OdontogramProps {
  selectedTooth: DentalTooth
  selectedSurfaces: {
    tooth: FdiToothNumber
    surfaces: readonly DentalSurface[]
  } | null
  findings: readonly ChartFinding[]
  onSelectSurface: (tooth: DentalTooth, surface: DentalSurface) => void
  onClearTooth: (tooth: DentalTooth) => void
  onApplyFinding: (
    finding: Omit<ChartFinding, 'id' | 'tooth'>,
  ) => void
}

interface ToothCellProps {
  tooth: DentalTooth
  findings: readonly ChartFinding[]
  selectedSurfaces: readonly DentalSurface[]
  onSelectSurface: (tooth: DentalTooth, surface: DentalSurface) => void
  onClearTooth: (tooth: DentalTooth) => void
}

const surfaceShape: Record<DentalSurface, string> = {
  B: 'M2 2H46L31 17H17Z',
  D: 'M46 2V46L31 31V17Z',
  L: 'M2 46H46L31 31H17Z',
  M: 'M2 2V46L17 31V17Z',
  O: 'M17 17H31V31H17Z',
  I: 'M17 17H31V31H17Z',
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

function getSurfaceCondition(
  findings: readonly ChartFinding[],
  tooth: DentalTooth,
  surface: DentalSurface,
) {
  for (let index = findings.length - 1; index >= 0; index--) {
    const finding = findings[index]
    if (finding.tooth !== tooth.number) continue

    const option = getChartCondition(finding.condition)
    if (
      (option && !option.surfaceBased) ||
      finding.surfaces.includes(surface)
    ) {
      return finding.condition
    }
  }

  return null
}

function ToothCell({
  tooth,
  findings,
  selectedSurfaces,
  onSelectSurface,
  onClearTooth,
}: ToothCellProps) {
  const toothFindings = findings.filter((finding) => finding.tooth === tooth.number)
  const wholeToothFinding = [...toothFindings].reverse().find(
    (finding) => !getChartCondition(finding.condition)?.surfaceBased,
  )
  const isUpper = tooth.arch === 'upper'
  const isMesialOnRight = tooth.quadrant === 1 || tooth.quadrant === 4
  const topSurface: DentalSurface = isUpper ? 'B' : 'L'
  const bottomSurface: DentalSurface = isUpper ? 'L' : 'B'
  const centralSurface: DentalSurface = tooth.position >= 4 ? 'O' : 'I'
  const surfaces: DentalSurface[] = isMesialOnRight
    ? [topSurface, 'M', bottomSurface, 'D', centralSurface]
    : [topSurface, 'D', bottomSurface, 'M', centralSurface]

  return (
    <div
      className="tooth-cell"
      onDoubleClick={(event) => {
        event.preventDefault()
        onClearTooth(tooth)
      }}
    >
      {!isUpper && <span className="tooth-cell-number">{tooth.number}</span>}
      <svg
        className="tooth-surface-map"
        viewBox="0 0 48 48"
        role="group"
        aria-label={`Tooth ${tooth.number} chart surfaces`}
      >
        {surfaces.map((surface) => {
          const condition = getSurfaceCondition(findings, tooth, surface)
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
              d={surfaceShape[surface]}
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
        {wholeToothFinding?.condition === 'missing' && (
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
      {isUpper && <span className="tooth-cell-number">{tooth.number}</span>}
    </div>
  )
}

export function Odontogram({
  selectedTooth,
  selectedSurfaces,
  findings,
  onSelectSurface,
  onClearTooth,
  onApplyFinding,
}: OdontogramProps) {
  const upperTeeth = getTeethInChartOrder('upper')
  const lowerTeeth = getTeethInChartOrder('lower')
  const activeSurfaces =
    selectedSurfaces?.tooth === selectedTooth.number
      ? selectedSurfaces.surfaces
      : []

  return (
    <section
      id="odontogram-section"
      className="chart-panel"
      aria-labelledby="odontogram-title"
    >
      <div className="section-title-row">
        <h2 id="odontogram-title">2D Odontogram</h2>
        <div className="chart-heading-detail">
          <span className="chart-tip">
            {activeSurfaces.length > 0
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
              selectedSurfaces={
                selectedSurfaces?.tooth === tooth.number
                  ? selectedSurfaces.surfaces
                  : []
              }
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
              selectedSurfaces={
                selectedSurfaces?.tooth === tooth.number
                  ? selectedSurfaces.surfaces
                  : []
              }
              onSelectSurface={onSelectSurface}
              onClearTooth={onClearTooth}
            />
          ))}
        </div>
      </div>
      <p className="odontogram-hint">
        Click surfaces to chart · Double-click a tooth to clear
      </p>
      <ConditionPicker
        tooth={selectedTooth}
        selectedSurfaces={
          activeSurfaces
        }
        onApply={onApplyFinding}
      />
    </section>
  )
}
