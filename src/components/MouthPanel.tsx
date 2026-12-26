import { Pencil, Undo2, Redo2, Trash2 } from 'lucide-react'
import type { ToothSelection } from '../data/toothSelection'
import { lazy, Suspense, useRef, useState } from 'react'
import { ViewerErrorBoundary } from '../viewer/ViewerErrorBoundary'
import type { PointerEvent } from 'react'
import type { ChartFinding, DentalArea, DentalTooth, RootSurface } from '../types/dental'

const DentalArch3D = lazy(() =>
  import('./DentalArch3D').then((module) => ({
    default: module.DentalArch3D,
  })),
)

interface MouthPanelProps {
  planning: boolean
  onPlanChange: (planning: boolean) => void
  jawOpening: number
  onJawOpeningChange: (degrees: number) => void
  findings: readonly ChartFinding[]
  selection: ToothSelection
  onFocusFinding: (id: string) => void
  onSelectTooth: (tooth: DentalTooth, additive?: boolean) => void
  onSelectSurface: (tooth: DentalTooth, surface: DentalArea, additive?: boolean, rootSurface?: RootSurface) => void
}

interface DrawingPoint {
  x: number
  y: number
}

interface DrawingStroke {
  id: number
  points: DrawingPoint[]
}

function strokePath(points: DrawingPoint[]) {
  return points
    .map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`)
    .join(' ')
}

export function MouthPanel({
  planning, onPlanChange,
  jawOpening,
  onJawOpeningChange,
  findings,
  selection,
  onSelectTooth,
  onFocusFinding,
  onSelectSurface,
}: MouthPanelProps) {
  const [expanded, setExpanded] = useState(false)
  const [drawingEnabled, setDrawingEnabled] = useState(false)
  const [history, setHistory] = useState<DrawingStroke[][]>([[]])
  const [historyIndex, setHistoryIndex] = useState(0)
  const [activeStroke, setActiveStroke] = useState<DrawingPoint[]>([])
  const nextStrokeId = useRef(0)
  const strokes = history[historyIndex] ?? []

  const getPoint = (event: PointerEvent<SVGSVGElement>): DrawingPoint => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - bounds.left) / bounds.width) * 1000,
      y: ((event.clientY - bounds.top) / bounds.height) * 550,
    }
  }

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (!drawingEnabled) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setActiveStroke([getPoint(event)])
  }

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!drawingEnabled || activeStroke.length === 0) return
    const point = getPoint(event)
    setActiveStroke((points) => [...points, point])
  }

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (!drawingEnabled || activeStroke.length === 0) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const nextStrokes = [
      ...strokes,
      { id: ++nextStrokeId.current, points: activeStroke },
    ]
    const nextHistory = [
      ...history.slice(0, historyIndex + 1),
      nextStrokes,
    ]
    setHistory(nextHistory)
    setHistoryIndex(nextHistory.length - 1)
    setActiveStroke([])
  }

  const undo = () => {
    setHistoryIndex((index) => Math.max(0, index - 1))
    setActiveStroke([])
  }

  const redo = () => {
    setHistoryIndex((index) => Math.min(history.length - 1, index + 1))
    setActiveStroke([])
  }

  const clear = () => {
    if (strokes.length === 0) return
    const nextHistory = [...history.slice(0, historyIndex + 1), []]
    setHistory(nextHistory)
    setHistoryIndex(nextHistory.length - 1)
    setActiveStroke([])
  }

  return (
    <>
      {expanded && <div className="mouth-expanded-scrim" aria-hidden="true" />}
      <section
        id="dental-arch-section"
        className={`mouth-panel${expanded ? ' is-expanded' : ''}`}
        aria-labelledby="mouth-title"
      >
        <div className="mouth-heading">
          <h2 id="mouth-title">3D Dental Arch</h2>
          <button
            type="button"
            className="expand-mouth-button"
            aria-label={
              expanded ? 'Close expanded mouth viewer' : 'Expand mouth viewer'
            }
            aria-pressed={expanded}
            onClick={() => {
              if (expanded) setDrawingEnabled(false)
              setExpanded((value) => !value)
            }}
          >
            <span aria-hidden="true">{expanded ? '×' : '⤢'}</span>
          </button>

          {expanded && (
            <div
              className="drawing-toolbar"
              role="group"
              aria-label="Mouth drawing tools"
            >
              <button
                type="button"
                aria-label="Draw" title="Draw"
                className={drawingEnabled ? 'is-active' : ''}
                aria-pressed={drawingEnabled}
                onClick={() => setDrawingEnabled((value) => !value)}
              >
                <Pencil aria-hidden="true" />
              </button>
              <button type="button" aria-label="Undo drawing" title="Undo drawing" disabled={historyIndex === 0} onClick={undo}>
                <Undo2 aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Redo drawing" title="Redo drawing"
                disabled={historyIndex >= history.length - 1}
                onClick={redo}
              >
                <Redo2 aria-hidden="true" />
              </button>
              <button type="button" aria-label="Clear drawing" title="Clear drawing" disabled={strokes.length === 0} onClick={clear}>
                <Trash2 aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <div className="mouth-viewer">
          <ViewerErrorBoundary>
            <Suspense
              fallback={<div className="mouth-loading">Loading mouth scan…</div>}
            >
              <DentalArch3D
                planning={planning}
                onPlanChange={onPlanChange}
                jawOpening={jawOpening}
                onJawOpeningChange={onJawOpeningChange}
                findings={findings}
                selection={selection}
                onFocusFinding={onFocusFinding}
                onSelectTooth={onSelectTooth}
                onSelectSurface={onSelectSurface}
              />
            </Suspense>
          </ViewerErrorBoundary>
          {expanded && (
            <svg
              className={`mouth-drawing-layer${drawingEnabled ? ' is-enabled' : ''}`}
              viewBox="0 0 1000 550"
              preserveAspectRatio="none"
              aria-label="Drawing overlay for the mouth viewer"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              {[
                ...strokes,
                ...(activeStroke.length
                  ? [{ id: -1, points: activeStroke }]
                  : []),
              ].map((stroke) => (
                <path key={stroke.id} d={strokePath(stroke.points)} />
              ))}
            </svg>
          )}
        </div>
      </section>
    </>
  )
}
