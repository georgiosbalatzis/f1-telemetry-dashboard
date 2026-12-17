import { copy } from '../../copy';
import type { Tab } from '../../lib/types';
import { TAB_LABELS, TAB_ORDER } from '../../lib/tabLabels';

const CONTEXTUAL_NEXT: Partial<Record<Tab, readonly [Tab, Tab, Tab]>> = {
  telemetry: ['energy', 'trackmap', 'tires'],
  energy: ['telemetry', 'trackmap', 'broadcast'],
  trackmap: ['telemetry', 'energy', 'positions'],
  positions: ['intervals', 'tires', 'broadcast'],
  intervals: ['positions', 'tires', 'telemetry'],
  tires: ['intervals', 'positions', 'telemetry'],
  radio: ['incidents', 'positions', 'telemetry'],
  incidents: ['radio', 'positions', 'weather'],
  weather: ['tires', 'telemetry', 'incidents'],
  broadcast: ['telemetry', 'positions', 'tires'],
};

/** Three contextual next views below the active analysis. */
export function NextViews({
  activeTab,
  onChange,
}: {
  activeTab: Tab;
  onChange: (tab: Tab) => void;
}) {
  const start = TAB_ORDER.indexOf(activeTab);
  const next =
    CONTEXTUAL_NEXT[activeTab] ??
    Array.from({ length: 3 }, (_, offset) => TAB_ORDER[(start + 1 + offset) % TAB_ORDER.length]);

  const open = (tab: Tab) => {
    onChange(tab);
    document.querySelector('.analysis-navigation')?.scrollIntoView?.({ block: 'start' });
  };

  return (
    <nav className="next-views" aria-label={copy.next.label}>
      <span className="next-views-kicker">{copy.next.label}</span>
      <div className="next-views-grid">
        {next.map((tab, index) => (
          <button key={tab} type="button" onClick={() => open(tab)}>
            <span className="next-num">{String(index + 1).padStart(2, '0')}</span>
            <b>{TAB_LABELS[tab]}</b>
            <small>{copy.next.hints[tab]}</small>
          </button>
        ))}
      </div>
    </nav>
  );
}
