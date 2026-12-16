import { BrandMarkIcon, LockIcon, SlidersIcon } from './Icons';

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
            <span className="brand-mark" aria-hidden="true">
              <BrandMarkIcon />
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
            <SlidersIcon />
          </button>
        </div>

        <div className="privacy-meta">
          <LockIcon />
          <span>Runs locally in your browser</span>
        </div>
      </div>
    </header>
  );
}
