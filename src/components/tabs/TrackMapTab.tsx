import { useMemo, memo } from 'react';
import type { OpenF1Location } from '../../api/openf1';
import { useDriverContext } from '../../contexts/useDriverContext';
import { PanelSelection, ChartSkeleton, EmbedPanelButton, NoData, Panel } from '../ui/shared';
import { MINI_SECTORS } from '../../lib/trackDominance';
import {
  MAP_W,
  buildTrackScene,
  darkTrackColours,
  type MapBox,
  type TrackDriverMarker,
} from '../../lib/trackMapUtils';

type Props = {
  lapNum: number;
  locationByDriver: Record<number, OpenF1Location[] | null>;
  locationLoading: boolean;
  embedMode?: boolean;
  onEmbedPanel?: (panelId: string) => void;
};

/** Map units within which two end markers' labels would collide at mobile scale (~0.55px per unit). */
const LABEL_CLEARANCE_X = 60;
const LABEL_CLEARANCE_Y = 26;

/** Map units kept around the track so the 10-unit track stroke and edge markers are not clipped. */
const BOX_MARGIN = 12;
/** Tallest the drawing may grow; width follows from the track's own aspect ratio. */
const MAX_MAP_HEIGHT = 400;

function mapPosition(point: { nx: number; ny: number }, box: MapBox) {
  return {
    left: `${((point.nx - box.x) / box.w) * 100}%`,
    top: `${((point.ny - box.y) / box.h) * 100}%`,
  };
}

export const TrackMapTab = memo(function TrackMapTab({
  lapNum,
  locationByDriver,
  locationLoading,
  embedMode = false,
  onEmbedPanel,
}: Props) {
  const { driverNums, driverMap, driverDash } = useDriverContext();
  const {
    trackPolyline,
    driverPaths,
    driverMarkers,
    startPt,
    activeDrivers,
    box,
    winners,
    stretches,
    stretchCounts,
  } = useMemo(
    () => buildTrackScene(driverNums, driverMap, locationByDriver, { boxMargin: BOX_MARGIN }),
    [driverMap, driverNums, locationByDriver],
  );
  const colourOf = useMemo(() => darkTrackColours(driverNums, driverMap), [driverMap, driverNums]);
  const svgLabel = useMemo(() => {
    const describedDrivers = (activeDrivers.length > 0 ? activeDrivers : driverNums)
      .map((driverNumber) => driverMap[driverNumber]?.full_name ?? `#${driverNumber}`)
      .join(', ');
    return `Track map για τον γύρο ${lapNum}. Οδηγοί: ${describedDrivers}.`;
  }, [activeDrivers, driverMap, driverNums, lapNum]);

  const labelledMarkers = useMemo(() => {
    const placed: { n: number; marker: TrackDriverMarker; stack: number; flip: boolean }[] = [];
    for (const n of [...activeDrivers].sort(
      (a, b) => (driverMarkers[a]?.ny ?? 0) - (driverMarkers[b]?.ny ?? 0),
    )) {
      const marker = driverMarkers[n];
      if (!marker) continue;
      const stack = placed.filter(
        (p) =>
          Math.abs(p.marker.nx - marker.nx) < LABEL_CLEARANCE_X &&
          Math.abs(p.marker.ny - marker.ny) < LABEL_CLEARANCE_Y,
      ).length;
      placed.push({ n, marker, stack, flip: marker.nx > box.x + box.w * 0.85 });
    }
    return placed;
  }, [activeDrivers, box, driverMarkers]);

  if (locationLoading) {
    return (
      <Panel lead title={`Track Map — Γύρος ${lapNum}`} sub="Φόρτωση δεδομένων θέσης GPS">
        <ChartSkeleton label="Φόρτωση δεδομένων θέσης GPS…" className="h-[260px] sm:h-[360px]" />
      </Panel>
    );
  }
  if (!trackPolyline) {
    return (
      <Panel lead title={`Track Map — Γύρος ${lapNum}`}>
        <NoData msg="Δεν υπάρχουν δεδομένα θέσης για αυτόν τον γύρο. Είναι διαθέσιμα για τις περισσότερες συνεδρίες από το 2023 και μετά." />
      </Panel>
    );
  }

  return (
    <PanelSelection embedMode={embedMode}>
      <Panel
        lead
        title={`Track Map — Γύρος ${lapNum}`}
        sub={
          activeDrivers.length >= 2
            ? `Διαδρομές GPS για ${activeDrivers
                .map((n) => driverMap[n]?.name_acronym)
                .filter(Boolean)
                .join(' vs ')} πάνω στη χάραξη της πίστας`
            : `Χάραξη πίστας από GPS · ${(locationByDriver[driverNums[0]] ?? []).length} δείγματα`
        }
        panelId="trackmap-lap-map"
        headerRight={
          !embedMode && onEmbedPanel ? (
            <EmbedPanelButton onClick={() => onEmbedPanel('trackmap-lap-map')} />
          ) : undefined
        }
      >
        <div className="track-panel">
          <div
            className="relative mx-auto"
            style={{
              aspectRatio: `${box.w} / ${box.h}`,
              width: `min(100%, ${(MAX_MAP_HEIGHT * box.w) / box.h}px, ${MAP_W}px)`,
            }}
          >
            <svg
              viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
              width="100%"
              height="100%"
              style={{ display: 'block' }}
              aria-label={svgLabel}
              role="img"
            >
              <title>{svgLabel}</title>
              {/* Track base */}
              <polyline
                points={trackPolyline}
                fill="none"
                stroke="var(--surface-track)"
                strokeWidth={10}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Centre dashes */}
              <polyline
                points={trackPolyline}
                fill="none"
                stroke="var(--track-reference)"
                strokeWidth={1}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="8 5"
              />

              {/* Who was quicker through each stretch (two or more drivers), else each driver's own path */}
              {winners.length > 0 &&
                stretches.map(
                  (points, k) =>
                    winners[k] != null && (
                      <polyline
                        key={k}
                        points={points}
                        fill="none"
                        stroke={colourOf(winners[k] as number)}
                        strokeWidth={5}
                        strokeLinejoin="round"
                      />
                    ),
                )}
              {winners.length === 0 &&
                activeDrivers.map((n) => (
                  <polyline
                    key={n}
                    points={driverPaths[n]}
                    fill="none"
                    stroke={colourOf(n)}
                    strokeDasharray={driverDash(n)}
                    strokeWidth={activeDrivers.length >= 2 ? 2.5 : 3.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.88}
                  />
                ))}
            </svg>

            {/* Annotations sit outside the scaled SVG so they keep their pixel size at any map width. */}
            <div aria-hidden="true">
              {startPt && (
                <span
                  className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[color:var(--track-halo)] bg-[color:var(--color-track-start)]"
                  style={mapPosition(startPt, box)}
                />
              )}
              {labelledMarkers.map(({ n, marker, stack, flip }) => (
                <span key={n} className="absolute" style={mapPosition(marker, box)}>
                  <span
                    className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[color:var(--track-halo)]"
                    style={{ background: colourOf(n) }}
                  />
                  <span
                    className="absolute whitespace-nowrap text-[12px] font-medium leading-none text-[color:var(--text-strong)] [text-shadow:0_0_3px_var(--track-halo),0_0_3px_var(--track-halo)]"
                    style={{ [flip ? 'right' : 'left']: 9, top: -6 + stack * 14 }}
                  >
                    {marker.label}
                  </span>
                </span>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.1em] text-[color:var(--text-dim)]">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[color:var(--color-track-start)]" />
              Start / Finish
            </div>
            {activeDrivers.map((n, index) => (
              <div
                key={n}
                className="flex items-center gap-2 text-[10px] uppercase tracking-[0.1em] text-[color:var(--text-muted)]"
              >
                <svg width="32" height="8" aria-hidden="true">
                  <line
                    x1="0"
                    y1="4"
                    x2="32"
                    y2="4"
                    stroke={colourOf(n)}
                    strokeWidth="3"
                    strokeDasharray={winners.length > 0 ? undefined : driverDash(n)}
                  />
                </svg>
                {driverMap[n]?.name_acronym}
                {winners.length > 0 && ` · ${stretchCounts[index]} / ${MINI_SECTORS}`}
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <div className="data-note">
        <div className="text-[10px] uppercase tracking-[0.06em] text-[color:var(--text-dim)]">
          Σημείωση δεδομένων
        </div>
        <p className="mt-1 text-[12px] leading-[1.55] text-[color:var(--text-muted)]">
          Δεδομένα GPS από OpenF1{' '}
          <code className="font-mono text-[color:var(--text-soft)]">/location</code> (~3.7 Hz).{' '}
          {winners.length > 0
            ? `Η γραμμή παίρνει το χρώμα του οδηγού που κάλυψε ταχύτερα καθένα από τα ${MINI_SECTORS} ίσα τμήματα του γύρου ${lapNum}.`
            : `Οι χρωματιστές γραμμές δείχνουν τη διαδρομή κάθε οδηγού στον γύρο ${lapNum}.`}{' '}
          Οι κουκκίδες δείχνουν την τελευταία καταγεγραμμένη θέση.
        </p>
      </div>
    </PanelSelection>
  );
});
