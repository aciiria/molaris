import { projectChart } from './viewer/clinical/projection.mjs'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AddedFindings } from './components/AddedFindings'
import { planFindingTargets } from './data/clinicalRules'
import type { FindingInput } from './data/clinicalRules'
import { updateChartSelection } from './data/toothSelection'
import { MouthPanel } from './components/MouthPanel'
import { Odontogram } from './components/Odontogram'
import { appendFinding, removeFinding } from './data/findingRules'
import { noSelection, selectTooth } from './data/toothSelection'
import type { ToothSelection } from './data/toothSelection'
import type {
  ChartFinding,
  DentalArea,
  RootSurface,
  DentalTooth,
} from './types/dental'
import './App.css'

type WorkspaceSection = 'dental-arch-section' | 'odontogram-section'

function App() {
  const [activeSection, setActiveSection] =
    useState<WorkspaceSection>('dental-arch-section')
  const [selection, setSelection] = useState<ToothSelection>(() => selectTooth('16'))
  const [exam, setExam] = useState(0)
  const [additiveMode, setAdditiveMode] = useState(false)
  const [planning, setPlanning] = useState(false)
  const [history, setHistory] = useState<{ entries: ChartFinding[] }[]>(() => [{ entries: [] }])
  const [future, setFuture] = useState<typeof history>([])
  const snapshot = history[history.length - 1]
  const findings = snapshot.entries
  const visibleChart = useMemo(() => projectChart(findings, planning ? 'proposed' : 'current'), [findings, planning])
  const hasInformation = findings.length > 0

  useEffect(() => {
    if (!hasInformation) return
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [hasInformation])

  function startExamination() {
    if (hasInformation && !window.confirm('Start a new examination? This discards all unsaved chart entries.')) return
    setFuture([])
    setHistory([{ entries: [] }])
    setFocusedFindingId(null)
    setPlanning(false)
    setAdditiveMode(false)
    setSelection(noSelection)
    setJawOpening(20)
    setExam((id) => id + 1)
  }
  function setFindings(change: ChartFinding[] | ((entries: ChartFinding[]) => ChartFinding[])) {
    setFuture([])
    setHistory((previous) => {
      const last = previous[previous.length - 1]
      const current = last.entries
      const next = typeof change === 'function' ? change(current) : change
      if (next === current || (!next.length && !current.length)) return previous
      return [...previous.slice(-49), { ...last, entries: next }]
    })
  }
  function redoChart() {
    const next = future.at(-1)
    if (!next) return
    setHistory((previous) => [...previous, next])
    setFuture((previous) => previous.slice(0, -1))
    setFocusedFindingId(null)
    setSelection(noSelection)
  }
  function undoChart() {
    if (history.length < 2) return
    setFuture((previous) => [...previous, snapshot])
    setHistory((previous) => {
      if (previous.length <= 1) return previous
      const restored = previous[previous.length - 2]
      return [...previous.slice(0, -2), restored]
    })
    setFocusedFindingId(null)
    setSelection(noSelection)
  }
  const [focusedFindingId, setFocusedFindingId] = useState<string | null>(null)
  const [focusPulse, setFocusPulse] = useState(0)
  const [jawOpening, setJawOpening] = useState(20)
  const nextFindingId = useRef(0)

  useEffect(() => {
    const sectionIds: WorkspaceSection[] = [
      'dental-arch-section',
      'odontogram-section',
    ]
    let animationFrame = 0

    const updateActiveSection = () => {
      animationFrame = 0
      const activationLine = window.innerHeight * 0.4
      const sections = sectionIds
        .map((id) => {
          const element = document.getElementById(id)
          return element
            ? { id, rect: element.getBoundingClientRect() }
            : null
        })
        .filter(
          (
            section,
          ): section is {
            id: WorkspaceSection
            rect: DOMRect
          } => section !== null,
        )
      const activeSection =
        sections.find(
          ({ rect }) =>
            rect.top <= activationLine && rect.bottom > activationLine,
        ) ??
        sections.reduce((closest, section) => {
          const distance = Math.min(
            Math.abs(section.rect.top - activationLine),
            Math.abs(section.rect.bottom - activationLine),
          )
          const closestDistance = Math.min(
            Math.abs(closest.rect.top - activationLine),
            Math.abs(closest.rect.bottom - activationLine),
          )
          return distance < closestDistance ? section : closest
        })

      if (activeSection) setActiveSection(activeSection.id)
    }

    const scheduleActiveSectionUpdate = () => {
      if (animationFrame !== 0) return
      animationFrame = window.requestAnimationFrame(updateActiveSection)
    }

    window.addEventListener('scroll', scheduleActiveSectionUpdate, {
      passive: true,
    })
    window.addEventListener('resize', scheduleActiveSectionUpdate)
    updateActiveSection()

    return () => {
      window.removeEventListener('scroll', scheduleActiveSectionUpdate)
      window.removeEventListener('resize', scheduleActiveSectionUpdate)
      if (animationFrame !== 0) {
        window.cancelAnimationFrame(animationFrame)
      }
    }
  }, [])

  const scrollToSection = (sectionId: WorkspaceSection) => {
    document.getElementById(sectionId)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    })
  }

  const handleSelectTooth = (tooth: DentalTooth, additive = false) => {
    setSelection((current) => updateChartSelection(current, tooth, undefined, additive || additiveMode))
  }

  const handleSelectSurface = (tooth: DentalTooth, surface: DentalArea, additive = false, rootSurface?: RootSurface) => {
    setSelection((current) => updateChartSelection(current, tooth, surface, additive || additiveMode, rootSurface))
  }

  function editable(entry: ChartFinding) {
    return (entry.recordKind === 'planned') === planning
  }
  function changeMode(next: boolean) {
    setFocusedFindingId(null)
    setPlanning(next)
  }

  const handleClearTooth = (tooth: DentalTooth) => {
    if (findings.some((item) => editable(item) && item.tooth === tooth.number) &&
        !window.confirm('Remove entries in this mode for tooth ' + tooth.number + '?')) return
    setFindings((current) =>
      current.filter((finding) => !editable(finding) || finding.tooth !== tooth.number),
    )
    setFocusedFindingId((current) =>
      current && findings.some(
        (finding) => finding.id === current && finding.tooth === tooth.number,
      )
        ? null
        : current,
    )
    handleSelectTooth(tooth)
  }

  const handleClearAllFindings = () => {
    if (!window.confirm(planning ? 'Clear all proposed entries?' : 'Clear all clinical findings and treatment plans?')) return
    setFuture([])
    setHistory((previous) => [...previous.slice(-49), { entries: planning ? findings.filter(entry => entry.recordKind !== 'planned') : [] }])
    setSelection(noSelection)
    setFocusedFindingId(null)
  }

  const handleDeleteTeeth = (teeth: readonly DentalTooth['number'][]) => {
    const deletedTeeth = new Set(teeth)
    if (findings.some((finding) => editable(finding) && deletedTeeth.has(finding.tooth)) && !window.confirm('Remove entries in this mode for the selected teeth?')) return
    setFindings((current) =>
      current.filter((finding) => !editable(finding) || !deletedTeeth.has(finding.tooth)),
    )
    setFocusedFindingId((current) =>
      current && findings.some(
        (finding) => finding.id === current && deletedTeeth.has(finding.tooth),
      )
        ? null
        : current,
    )
  }

  const handleChartFinding = (finding: FindingInput) => {
    const result = planFindingTargets(selection, finding)
    if (!result.targets) return result.error
    const additions = result.targets.map((target) => ({
      ...finding, ...target, notes: '', id: 'finding-' + ++nextFindingId.current,
    }))
    setFindings((current) => additions.reduce(appendFinding, current))
    setSelection(noSelection)
  }

  const handleRemoveFinding = (findingId: string) => {
    if (!window.confirm('Remove this chart entry and its notes?')) return
    setFindings((current) => removeFinding(current, findingId))
    setFocusedFindingId((current) => current === findingId ? null : current)
  }

  const handleFocusFinding = (findingId: string) => {
    setFocusedFindingId(findingId)
    setPlanning(findings.find((finding) => finding.id === findingId)?.recordKind === 'planned')
    setFocusPulse((current) => current + 1)
  }

  return (
    <main className="main-screen">
      <div className="ambient-backdrop" aria-hidden="true">
        <img className="ambient-backdrop-image" src="/bg-glass.jpg" alt="" />
      </div>
      <div className="workspace-container">
        <header className="screen-titlebar">
          <div className="screen-brand-copy">
            <h1>MOLARIS</h1>
          </div>
          <nav className="section-anchor-nav" aria-label="Workspace sections">
            <button
              type="button"
              className={
                activeSection === 'dental-arch-section'
                  ? 'section-anchor-tab is-active'
                  : 'section-anchor-tab'
              }
              aria-current={
                activeSection === 'dental-arch-section' ? 'location' : undefined
              }
              onClick={() => scrollToSection('dental-arch-section')}
            >
              3D Dental Arch
            </button>
            <button
              type="button"
              className={
                activeSection === 'odontogram-section'
                  ? 'section-anchor-tab is-active'
                  : 'section-anchor-tab'
              }
              aria-current={
                activeSection === 'odontogram-section' ? 'location' : undefined
              }
              onClick={() => scrollToSection('odontogram-section')}
            >
              2D Charting
            </button>
          </nav>
        </header>
        <div className="screen-columns">
          <section className="screen-left" aria-label="Mouth and dental chart">
            <MouthPanel
              planning={planning}
              onPlanChange={changeMode}
              key={`viewer-${exam}`}
              jawOpening={jawOpening}
              onJawOpeningChange={setJawOpening}
              findings={visibleChart}
              selection={selection}
              onSelectTooth={handleSelectTooth}
              onSelectSurface={handleSelectSurface}
              onFocusFinding={handleFocusFinding}
            />
            <Odontogram
              onNewExamination={startExamination}
              key={`chart-${exam}`}
              additiveMode={additiveMode}
              setAdditiveMode={setAdditiveMode}
              planning={planning}
              onRedo={redoChart}
              canRedo={future.length > 0}
              hasInformation={planning ? findings.some(editable) : hasInformation}
              selection={selection}
              onSelectTooth={handleSelectTooth}
              onClearSelection={() => setSelection(noSelection)}
              findings={visibleChart}
              onSelectSurface={handleSelectSurface}
              onClearTooth={handleClearTooth}
              onApplyFinding={handleChartFinding}
              onUndo={undoChart}
              canUndo={history.length > 1}
              onClearAll={handleClearAllFindings}
              onDeleteTeeth={handleDeleteTeeth}
            />
          </section>
          <AddedFindings
            findings={findings}
            planning={planning}
            onPlanChange={changeMode}
            onRemove={handleRemoveFinding}
            focusedFindingId={focusedFindingId}
            focusPulse={focusPulse}
            onClearFocusedFinding={() => setFocusedFindingId(null)}
          />
        </div>
      </div>
      <footer className="site-footer">
        <strong>MOLARIS</strong>
        <span>© 2026 Andrea Chua</span>
      </footer>
    </main>
  )
}

export default App
