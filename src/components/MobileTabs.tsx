export type MobileTab = 'json' | 'csharp';

export interface MobileTabsProps {
  activeTab: MobileTab;
  onTabChange: (tab: MobileTab) => void;
}

export function MobileTabs({ activeTab, onTabChange }: MobileTabsProps) {
  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onTabChange(activeTab === 'json' ? 'csharp' : 'json');
    }
  }

  return (
    <div
      className="mobile-tabs"
      role="tablist"
      aria-label="Editor views"
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        id="tab-json"
        role="tab"
        aria-selected={activeTab === 'json'}
        aria-controls="panel-json"
        tabIndex={activeTab === 'json' ? 0 : -1}
        className={`mobile-tab-btn${activeTab === 'json' ? ' is-active' : ''}`}
        onClick={() => onTabChange('json')}
      >
        JSON
      </button>
      <button
        type="button"
        id="tab-csharp"
        role="tab"
        aria-selected={activeTab === 'csharp'}
        aria-controls="panel-csharp"
        tabIndex={activeTab === 'csharp' ? 0 : -1}
        className={`mobile-tab-btn${activeTab === 'csharp' ? ' is-active' : ''}`}
        onClick={() => onTabChange('csharp')}
      >
        C# output
      </button>
    </div>
  );
}
