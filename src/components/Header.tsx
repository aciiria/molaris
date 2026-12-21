import { MolarisLogo } from './MolarisLogo'
import type { ViewMode } from '../types/dental'

interface HeaderProps {
  mode: ViewMode
  onModeChange: (mode: ViewMode) => void
  onGenerateReport: () => void
}

export function Header({
  mode,
  onModeChange,
  onGenerateReport,
}: HeaderProps) {
  return (
    <header className="topbar">
      <a className="brand" href="#" aria-label="Molaris home">
        <MolarisLogo className="brand-mark" />
        <span className="brand-copy">
          <strong>Molaris</strong>
          <span>Comprehensive oral care</span>
        </span>
      </a>

      <div className="mode-control" aria-label="Choose viewing mode">
        <button
          type="button"
          className={mode === 'clinician' ? 'mode-option is-active' : 'mode-option'}
          aria-pressed={mode === 'clinician'}
          onClick={() => onModeChange('clinician')}
        >
          Clinician
        </button>
        <button
          type="button"
          className={mode === 'patient' ? 'mode-option is-active' : 'mode-option'}
          aria-pressed={mode === 'patient'}
          onClick={() => onModeChange('patient')}
        >
          Patient
        </button>
        <span className="mode-suffix">Mode</span>
      </div>

      <div className="header-actions">
        <label className="preset-select">
          <span className="sr-only">Load Clinical Preset</span>
          <select value="" disabled>
            <option value="">Load Clinical Preset</option>
          </select>
          <span className="select-chevron" aria-hidden="true">⌄</span>
        </label>
        <button
          type="button"
          className="report-button"
          onClick={onGenerateReport}
        >
          <span className="report-icon" aria-hidden="true">↗</span>
          Generate Patient Report
        </button>
      </div>
    </header>
  )
}
