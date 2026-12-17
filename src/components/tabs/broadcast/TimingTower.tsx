import { useDriverContext } from '../../../contexts/useDriverContext';
import type { DriverLapSummary } from '../../../lib/types';
import { EmbedPanelButton, NoData, Panel, TableSkeleton } from '../../ui/shared';
import { fmtLap } from '../../../lib/utils';

type TimingTowerProps = {
  lapNum: number;
  lapsLoading: boolean;
  /** lapSummaries pre-sorted by lap time ascending, with gapToLeader filled in */
  sorted: DriverLapSummary[];
  embedMode?: boolean;
  onEmbedPanel?: (panelId: string) => void;
};

export function TimingTower({
  lapNum,
  lapsLoading,
  sorted,
  embedMode = false,
  onEmbedPanel,
}: TimingTowerProps) {
  const { driverMap } = useDriverContext();
  // The table's rows are display:grid, which makes WebKit/VoiceOver drop the table semantics: the roles below state them explicitly.
  return (
    <Panel
      lead
      title="Ταξινόμηση Γύρου"
      sub={`Γύρος ${lapNum} — επιλεγμένοι οδηγοί κατά χρόνο γύρου`}
      panelId="broadcast-timing-tower"
      headerRight={
        !embedMode && onEmbedPanel ? (
          <EmbedPanelButton onClick={() => onEmbedPanel('broadcast-timing-tower')} />
        ) : undefined
      }
    >
      {sorted.length === 0 ? (
        lapsLoading ? (
          <TableSkeleton rows={6} label="Φόρτωση χρονομέτρησης…" />
        ) : (
          <NoData msg="Δεν υπάρχουν δεδομένα γύρου για τους επιλεγμένους οδηγούς." />
        )
      ) : (
        <table className="bc-tower" aria-label="Timing tower" role="table">
          <thead role="rowgroup">
            <tr className="bc-tower-header" role="row">
              <th scope="col" role="columnheader" className="bc-tower-col-bar">
                <span className="sr-only">Χρώμα ομάδας</span>
              </th>
              <th scope="col" role="columnheader" className="bc-tower-col-pos">
                Θ
              </th>
              <th scope="col" role="columnheader" className="bc-tower-col-driver">
                Οδηγός
              </th>
              <th scope="col" role="columnheader" className="bc-tower-col-time">
                Χρόνος Γύρου
              </th>
              <th scope="col" role="columnheader" className="bc-tower-col-gap">
                Διαφορά
              </th>
              <th scope="col" role="columnheader" className="bc-tower-col-speed">
                Top Speed
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {sorted.map((summary, index) => {
              const pos = index + 1;
              const driver = driverMap[summary.driverNumber];
              const color = summary.color;
              const isLeader = pos === 1;
              const gap = isLeader ? null : summary.gapToLeader;

              return (
                <tr key={summary.driverNumber} className="bc-tower-row" role="row">
                  <td className="bc-tower-col-bar" role="cell">
                    <div className="bc-tower-bar" style={{ backgroundColor: color }} />
                    <span className="sr-only">
                      {driver?.team_name ??
                        driver?.name_acronym ??
                        `Driver ${summary.driverNumber}`}{' '}
                      team colour
                    </span>
                  </td>
                  <td
                    role="cell"
                    className={`bc-tower-col-pos bc-tower-pos${isLeader ? ' bc-tower-pos--leader' : ''}`}
                  >
                    {pos}
                  </td>
                  <th scope="row" role="rowheader" className="bc-tower-col-driver">
                    <div className="bc-tower-driver">
                      {driver?.headshot_url && (
                        <img
                          src={driver.headshot_url}
                          alt={driver.name_acronym}
                          className="bc-tower-avatar"
                          loading="lazy"
                          decoding="async"
                        />
                      )}
                      <div>
                        <div className="bc-tower-acronym">
                          {driver?.name_acronym ?? `#${summary.driverNumber}`}
                        </div>
                        <div className="bc-tower-team">{driver?.team_name ?? ''}</div>
                      </div>
                    </div>
                  </th>
                  <td role="cell" className="bc-tower-col-time bc-tower-laptime">
                    {fmtLap(summary.lapTime)}
                  </td>
                  <td role="cell" className="bc-tower-col-gap">
                    {isLeader ? (
                      <span className="bc-badge-leader">LEADER</span>
                    ) : gap != null ? (
                      <span className="bc-tower-gap">+{gap.toFixed(3)}</span>
                    ) : (
                      <span className="bc-tower-gap">—</span>
                    )}
                  </td>
                  <td role="cell" className="bc-tower-col-speed bc-tower-speed">
                    {summary.topSpeed != null ? (
                      <>
                        <span className="bc-tower-speed-val">{summary.topSpeed.toFixed(0)}</span>
                        <span className="bc-tower-speed-unit">km/h</span>
                      </>
                    ) : (
                      <span className="bc-tower-speed-val" style={{ color: 'var(--text-dim)' }}>
                        —
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
