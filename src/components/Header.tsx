export interface HeaderProps {
  mobileOptionsOpen: boolean;
  onToggleMobileOptions: () => void;
}

export function Header({
  mobileOptionsOpen,
  onToggleMobileOptions,
}: HeaderProps) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <div className="brand-row">
          <div className="brand">
            <span className="brand-badge" aria-hidden="true">
              C#
            </span>
            <span className="brand-title">JSON to C#</span>
          </div>

          <button
            type="button"
            className={`mobile-options-btn${mobileOptionsOpen ? ' is-active' : ''}`}
            onClick={onToggleMobileOptions}
            aria-label="Toggle generation options"
            aria-expanded={mobileOptionsOpen}
            aria-controls="generation-options"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="4" y1="21" x2="4" y2="14" />
              <line x1="4" y1="10" x2="4" y2="3" />
              <line x1="12" y1="21" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12" y2="3" />
              <line x1="20" y1="21" x2="20" y2="16" />
              <line x1="20" y1="12" x2="20" y2="3" />
              <line x1="1" y1="14" x2="7" y2="14" />
              <line x1="9" y1="8" x2="15" y2="8" />
              <line x1="17" y1="16" x2="23" y2="16" />
            </svg>
          </button>
        </div>

        <div className="privacy-pill">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>Runs in your browser. Nothing is uploaded or saved.</span>
        </div>
      </div>
    </header>
  );
}
