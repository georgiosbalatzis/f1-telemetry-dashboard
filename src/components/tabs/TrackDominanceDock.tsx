import { useMemo, memo } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { OpenF1Location } from '../../api/openf1';
import { copy } from '../../copy';
import { useDriverContext } from '../../contexts/useDriverContext';
import { MINI_SECTORS } from '../../lib/trackDominance';
import { buildTrackScene, darkTrackColours } from '../../lib/trackMapUtils';
import type { DriverLapSummary } from '../../lib/types';
import { fmtLap } from '../../lib/utils';

type Props = {
  lapNum: number;
  locationByDriver: Record<number, OpenF1Location[] | null>;
  locationLoading: boolean;
  lapSummaries: DriverLapSummary[];
  hoverProgress: number | null;
  onOpenTrackMap?: () => void;
};

const BOX_MARGIN = 14;

export const TrackDominanceDock = memo(function TrackDominanceDock({
  lapNum,
  locationByDriver,
  locationLoading,
  lapSummaries,
  hoverProgress,
  onOpenTrackMap,
}: Props) {
  const { driverNums, driverMap, driverDash } = useDriverContext();

  const {
    trackPolyline,
    refPts,
    driverPaths,
    activeDrivers,
    box,
    winners,
    stretches,
    stretchCounts,
  } = useMemo(
    () =>
      buildTrackScene(driverNums, driverMap, locationByDriver, {
        boxMargin: BOX_MARGIN,
        allMax: 240,
        refMax: 360,
        driverMax: 300,
      }),
    [driverMap, driverNums, locationByDriver],
  );

  const colourOf = useMemo(() => darkTrackColours(driverNums, driverMap), [driverMap, driverNums]);

  const cursorPoint = useMemo(() => {
    if (hoverProgress == null || refPts.length === 0) return null;
    const clamped = Math.max(0, Math.min(100, hoverProgress));
    const index = Math.round((clamped / 100) * (refPts.length - 1));
    return refPts[index] ?? null;
  }, [hoverProgress, refPts]);

  return (
    <aside className="track-panel track-dock" aria-label={copy.trackDock.title}>
      <div className="track-dock-head">
        <div>
          <span className="track-dock-kicker">
            {copy.trackDock.title} · L{lapNum}
          </span>
          {hoverProgress != null && (
            <span className="track-dock-sync tabular-nums">
              {copy.trackDock.synced} · {Math.round(hoverProgress)}%
            </span>
          )}
        </div>
        {onOpenTrackMap && (
          <button type="button" className="track-dock-open" onClick={onOpenTrackMap}>
            {copy.trackDock.openFull}
            <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="track-dock-map">
        {locationLoading && !trackPolyline ? (
          <div className="track-dock-status">{copy.trackDock.loading}</div>
        ) : trackPolyline ? (
          <svg
            viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
            width="100%"
            className="track-dock-svg"
            role="img"
            aria-label={`${copy.trackDock.title} — Γύρος ${lapNum}`}
          >
            <polyline
              points={trackPolyline}
              fill="none"
              stroke="var(--surface-track)"
              strokeWidth={10}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {winners.length > 0
              ? stretches.map(
                  (points, k) =>
                    winners[k] != null && (
                      <polyline
                        key={k}
                        points={points}
                        fill="none"
                        stroke={colourOf(winners[k]!)}
                        strokeWidth={5.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ),
                )
              : activeDrivers.map((n) => (
                  <polyline
                    key={n}
                    points={driverPaths[n] ?? ''}
                    fill="none"
                    stroke={colourOf(n)}
                    strokeWidth={3.5}
                    strokeDasharray={driverDash(n)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
            {refPts[0] && (
              <circle
                cx={refPts[0].nx}
                cy={refPts[0].ny}
                r={5}
                fill="var(--color-track-start)"
                stroke="var(--track-halo)"
                strokeWidth={2}
              />
            )}
            {cursorPoint && (
              <circle
                cx={cursorPoint.nx}
                cy={cursorPoint.ny}
                r={7.5}
                fill="var(--signal)"
                stroke="#ffffff"
                strokeWidth={2.5}
              />
            )}
          </svg>
        ) : (
          <div className="track-dock-status">{copy.trackDock.empty}</div>
        )}
      </div>

      {winners.length > 0 && activeDrivers.length >= 2 && (
        <div className="track-dock-legend">
          {activeDrivers.map((n, index) => (
            <span key={n} className="track-dock-legend-item tabular-nums">
              <i style={{ background: colourOf(n) }} />
              <strong>{driverMap[n]?.name_acronym ?? `#${n}`}</strong>
              <span>
                {stretchCounts[index]}/{MINI_SECTORS}
              </span>
            </span>
          ))}
        </div>
      )}

      {lapSummaries.length > 0 && (
        <div className="track-dock-summary">
          <div className="track-dock-kicker">{copy.trackDock.lapSummary}</div>
          <div className="track-dock-rows">
            {lapSummaries.map((summary) => (
              <div key={summary.driverNumber} className="track-dock-row tabular-nums">
                <span className="track-dock-driver">
                  <i style={{ background: colourOf(summary.driverNumber) }} />
                  <strong>{summary.name}</strong>
                </span>
                <span className="track-dock-time">{fmtLap(summary.lapTime)}</span>
                <span className="track-dock-gap">
                  {summary.gapToLeader == null
                    ? '—'
                    : summary.gapToLeader === 0
                      ? copy.summary.reference
                      : `+${summary.gapToLeader.toFixed(3)}s`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
});
