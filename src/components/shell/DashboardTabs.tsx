import { useEffect, useRef } from 'react';
import type { Tab } from '../../lib/types';
import { TAB_LABELS, WORKSPACES, workspaceForTab } from '../../lib/tabLabels';

export function DashboardTabs({
  activeTab,
  onChange,
}: {
  activeTab: Tab;
  onChange: (tab: Tab) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  const activeWorkspace = workspaceForTab(activeTab);

  // On narrow screens the strip scrolls sideways: keep the active workspace centred without page scroll.
  useEffect(() => {
    const centre = () => {
      const el = strip.current;
      const active = el?.querySelector<HTMLElement>('[aria-current="true"], [aria-current="page"]');
      if (el && active)
        el.scrollLeft = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2;
    };
    centre();
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) centre();
    });
    return () => {
      cancelled = true;
    };
  }, [activeWorkspace.id]);

  return (
    <nav className="analysis-navigation" aria-label="Analysis views">
      <div
        className="tab-strip workspace-strip"
        ref={strip}
        onFocus={(event) => {
          if (event.target instanceof HTMLButtonElement)
            event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }}
      >
        {WORKSPACES.map((workspace) => {
          const isCurrent = workspace.id === activeWorkspace.id;
          const isSingleTab = workspace.tabs.length === 1;
          return (
            <button
              key={workspace.id}
              type="button"
              aria-current={isCurrent ? (isSingleTab ? 'page' : 'true') : undefined}
              aria-controls="analysis-content"
              onClick={() => {
                if (!isCurrent) onChange(workspace.tabs[0]);
              }}
            >
              {workspace.label}
            </button>
          );
        })}
      </div>

      {activeWorkspace.tabs.length > 1 && (
        <div className="subview-strip" role="group" aria-label={activeWorkspace.label}>
          {activeWorkspace.tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              className="subview-button"
              aria-current={activeTab === tab ? 'page' : undefined}
              aria-controls="analysis-content"
              onClick={() => onChange(tab)}
            >
              {TAB_LABELS[tab]}
            </button>
          ))}
        </div>
      )}
    </nav>
  );
}
