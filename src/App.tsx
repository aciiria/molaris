import { useEffect, useRef, useState } from 'react'
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import { AddedFindings } from './components/AddedFindings'
import { MolarisLogo } from './components/MolarisLogo'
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
type SidebarResizeStart = {
  pointerId: number
  startX: number
  startWidth: number
}

const DEFAULT_SIDEBAR_WIDTH = 360
const MIN_SIDEBAR_WIDTH = 260
const MAX_SIDEBAR_WIDTH = 540

function App() {
  const [activeSection, setActiveSection] =
    useState<WorkspaceSection>('dental-arch-section')
  const [selection, setSelection] = useState<ToothSelection>(() => selectTooth('16'))
  const [findings, setFindings] = useState<ChartFinding[]>([])
  const [jawOpening, setJawOpening] = useState(0)
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH)
  const [isResizingSidebar, setIsResizingSidebar] = useState(false)
  const nextFindingId = useRef(0)
  const sidebarResizeStart = useRef<SidebarResizeStart | null>(null)
  const screenColumnsStyle: CSSProperties & { '--sidebar-width': string } = {
    '--sidebar-width': `${sidebarWidth}px`,
  }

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

  const handleSidebarResizePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    sidebarResizeStart.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startWidth: sidebarWidth,
    }
    setIsResizingSidebar(true)
  }

  const handleSidebarResizePointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const dragStart = sidebarResizeStart.current
    if (!dragStart || dragStart.pointerId !== event.pointerId) return

    const width = Math.round(
      dragStart.startWidth + dragStart.startX - event.clientX,
    )
    setSidebarWidth(
      Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, width)),
    )
  }

  const finishSidebarResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (sidebarResizeStart.current?.pointerId !== event.pointerId) return
    sidebarResizeStart.current = null
    setIsResizingSidebar(false)
  }

  const handleSidebarResizeKeyDown = (
    event: ReactKeyboardEvent<HTMLDivElement>,
  ) => {
    const adjustment = event.shiftKey ? 40 : 16
    let width: number | null = null

    if (event.key === 'ArrowLeft') width = sidebarWidth + adjustment
    if (event.key === 'ArrowRight') width = sidebarWidth - adjustment
    if (event.key === 'Home') width = MIN_SIDEBAR_WIDTH
    if (event.key === 'End') width = MAX_SIDEBAR_WIDTH

    if (width !== null) {
      event.preventDefault()
      setSidebarWidth(
        Math.max(MIN_SIDEBAR_WIDTH, Math.min(MAX_SIDEBAR_WIDTH, width)),
      )
    }
  }

  const handleSelectTooth = (tooth: DentalTooth, additive = false) => {
    setSelection((current) => updateChartSelection(current, tooth, undefined, additive))
  }

  const handleSelectSurface = (tooth: DentalTooth, surface: DentalArea, additive = false, rootSurface?: RootSurface) => {
    setSelection((current) => updateChartSelection(current, tooth, surface, additive, rootSurface))
  }

  const handleClearTooth = (tooth: DentalTooth) => {
    setFindings((current) =>
      current.filter((finding) => finding.tooth !== tooth.number),
    )
    handleSelectTooth(tooth)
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
    setFindings((current) => removeFinding(current, findingId))
  }

  const handleUpdateFindingNotes = (findingId: string, notes: string) => {
    setFindings((current) =>
      current.map((finding) =>
        finding.id === findingId ? { ...finding, notes } : finding,
      ),
    )
  }

  return (
    <main className="main-screen">
      <div className="ambient-backdrop" aria-hidden="true">
        <img className="ambient-backdrop-image" src="/bg-glass.jpg" alt="" />
      </div>
      <div className="workspace-container">
        <header className="screen-titlebar">
          <MolarisLogo className="screen-brand-mark" />
          <div className="screen-brand-copy">
            <h1>Molaris</h1>
            <p>From 2D clinical charting to 3D patient understanding</p>
          </div>
        </header>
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
            2D Odontogram
          </button>
        </nav>
        <div
          className={`screen-columns${isResizingSidebar ? ' is-resizing' : ''}`}
          style={screenColumnsStyle}
        >
          <section className="screen-left" aria-label="Mouth and dental chart">
            <MouthPanel
              jawOpening={jawOpening}
              onJawOpeningChange={setJawOpening}
              findings={findings}
              selection={selection}
              onSelectTooth={handleSelectTooth}
              onSelectSurface={handleSelectSurface}
            />
            <Odontogram
              selection={selection}
              onSelectTooth={handleSelectTooth}
              onClearSelection={() => setSelection(noSelection)}
              findings={findings}
              onSelectSurface={handleSelectSurface}
              onClearTooth={handleClearTooth}
              onApplyFinding={handleChartFinding}
            />
          </section>
          <div
            className="column-resizer"
            role="separator"
            tabIndex={0}
            aria-label="Resize exam findings sidebar"
            aria-orientation="vertical"
            aria-valuemin={MIN_SIDEBAR_WIDTH}
            aria-valuemax={MAX_SIDEBAR_WIDTH}
            aria-valuenow={sidebarWidth}
            aria-valuetext={`${sidebarWidth} pixels`}
            onPointerDown={handleSidebarResizePointerDown}
            onPointerMove={handleSidebarResizePointerMove}
            onPointerUp={finishSidebarResize}
            onPointerCancel={finishSidebarResize}
            onLostPointerCapture={finishSidebarResize}
            onKeyDown={handleSidebarResizeKeyDown}
            onDoubleClick={() => setSidebarWidth(DEFAULT_SIDEBAR_WIDTH)}
          />
          <AddedFindings
            findings={findings}
            onRemove={handleRemoveFinding}
            onUpdateNotes={handleUpdateFindingNotes}
          />
        </div>
      </div>
    </main>
  )
}

export default App
