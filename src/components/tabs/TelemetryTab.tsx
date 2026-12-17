import { SameDriverComparison } from './SameDriverComparison';
import { TrackDominanceDock } from './TrackDominanceDock';
import { useMemo, useState, memo } from 'react';
import type { OpenF1Location } from '../../api/openf1';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { teamColor } from '../../lib/colors';
import { ResponsiveTelemetryPlot } from '../../embeds/TelemetryPlot';
import { figureLegend, figurePlotData } from '../../embeds/plotModel';
import { copy } from '../../copy';
import { useDriverContext } from '../../contexts/useDriverContext';
import type { ComparisonPoint, DriverLapSummary, SectorRow, SpeedPoint } from '../../lib/types';
import {
  PanelSelection,
  ChartSkeleton,
  ChartTip,
  EmbedPanelButton,
  Err,
  NoData,
  Panel,
  TableSkeleton,
} from '../ui/shared';
import { ChartPanel, type ChartLegendItem } from '../ui/ChartPanel';
import { fmtLap } from '../../lib/utils';
import { GapCard } from '../ui/GapCard';
import { SummaryStrip } from '../ui/SummaryStrip';
import { useProgressAxis } from '../../hooks/useProgressAxis';
import { SECTOR_STYLE, buildSectorAnalysis } from './broadcast/broadcastUtils';
import type { GapCardData } from '../../lib/gapCardData';
import {
  AXIS_TICK,
  AXIS_TICK_SOFT,
  CHART_MARGIN,
  evenTicks,
  formatLapAxis,
  useXTickCount,
} from '../../lib/chartAxis';

type Props = {
  sessionKey?: number | null;
  year?: number;
  circuit?: string | null;
  lapNum: number;
  lapsLoading: boolean;
  sectorRows: SectorRow[];
  telemetryLoading: boolean;
  telemetryError: string | null;
  telemetryPoints: number;
  speedData: SpeedPoint[];
  comparisonSpeedData: ComparisonPoint[];
  comparisonControlData: ComparisonPoint[];
  lapTimeData: Array<Record<string, number | string>>;
  lapDeltaData: Array<Record<string, number | string>>;
  lapSummaries: DriverLapSummary[];
  gapCards: GapCardData[];
  locationByDriver?: Record<number, OpenF1Location[] | null>;
  locationLoading?: boolean;
  sessionTitle: string;
  embedMode?: boolean;
  onEmbedPanel?: (panelId: string) => void;
  onOpenTrackMap?: () => void;
  onTelemetryRetry?: () => void;
};

export const TelemetryTab = memo(function TelemetryTab({
  sessionKey,
  year = 2026,
  circuit,
  lapNum,
  lapsLoading,
  sectorRows,
  telemetryLoading,
  telemetryError,
  telemetryPoints,
  speedData,
  comparisonSpeedData,
  comparisonControlData,
  lapTimeData,
  lapDeltaData,
  lapSummaries,
  gapCards,
  locationByDriver = {},
  locationLoading = false,
  sessionTitle,
  embedMode = false,
  onEmbedPanel,
  onOpenTrackMap,
  onTelemetryRetry,
}: Props) {
  const [comparisonMode, setComparisonMode] = useState('drivers');
  const [hoverProgress, setHoverProgress] = useState<number | null>(null);
  const modeControl =
    !embedMode && sessionKey ? (
      <div className="mode-switch" role="group" aria-label="Τρόπος σύγκρισης">
        <button
          type="button"
          aria-pressed={comparisonMode === 'drivers'}
          onClick={() => setComparisonMode('drivers')}
        >
          Οδηγοί · ίδιος γύρος
        </button>
        <button
          type="button"
          aria-pressed={comparisonMode === 'laps'}
          onClick={() => setComparisonMode('laps')}
        >
          Ίδιος οδηγός · δύο γύροι
        </button>
      </div>
    ) : null;
  const { driverNums, driverMap, driverColor, driverDash } = useDriverContext();
  // Purple = quickest of the selected drivers in that sector, green = second quickest.
  const { s1Classes, s2Classes, s3Classes } = useMemo(
    () => buildSectorAnalysis(sectorRows),
    [sectorRows],
  );
  const sectorClasses = [s1Classes, s2Classes, s3Classes];
  const chartGrid = 'var(--chart-grid)';
  const xTickCount = useXTickCount();
  const lapTicks = evenTicks(
    lapTimeData.map((point) => point.lap),
    xTickCount,
  );
  const driverLegend = useMemo<ChartLegendItem[]>(
    () =>
      driverNums
        .filter((driverNumber) =>
          lapTimeData.some((point) => typeof point[`t_${driverNumber}`] === 'number'),
        )
        .map((driverNumber) => ({
          label: driverMap[driverNumber]?.name_acronym || `#${driverNumber}`,
          strokeDasharray: driverDash(driverNumber),
          color: driverColor(driverNumber),
        })),
    [driverColor, driverDash, driverMap, driverNums, lapTimeData],
  );
  const speedDeltaData = useMemo(() => {
    if (comparisonSpeedData.length === 0) return [];
    return comparisonSpeedData.map((point) => {
      const values = driverNums
        .map((driverNumber) => point[`speed_${driverNumber}`])
        .filter((value): value is number => typeof value === 'number');
      const bestValue = values.length > 0 ? Math.max(...values) : null;
      const deltaPoint: Record<string, number> & { progress: number } = {
        progress: point.progress,
      };
      driverNums.forEach((driverNumber) => {
        const value = point[`speed_${driverNumber}`];
        if (bestValue != null && typeof value === 'number') {
          deltaPoint[`delta_${driverNumber}`] = bestValue - value;
        }
      });
      return deltaPoint;
    });
  }, [comparisonSpeedData, driverNums]);

  const {
    axis: progressAxis,
    guides: cornerGuides,
    marks,
  } = useProgressAxis(comparisonSpeedData, driverNums);
  const plotDrivers = driverNums.map((number) => ({
    number,
    fullName: driverMap[number]?.full_name || `#${number}`,
    acronym: driverMap[number]?.name_acronym || `#${number}`,
    teamColour: teamColor(driverMap[number]?.team_colour),
    lineDash: driverDash(number),
    brakeDash: driverDash(number, 'brake') ?? '6 4',
  }));
  const colours = Object.fromEntries(driverNums.map((number) => [number, driverColor(number)]));
  const speedPlot = figurePlotData('speed', plotDrivers, speedData, comparisonSpeedData, marks);
  const pedalPlot = figurePlotData('pedals', plotDrivers, speedData, comparisonControlData, marks);
  const speedTraceLegend = figureLegend(speedPlot, 'light', colours);
  const controlLegend = figureLegend(pedalPlot, 'light', colours);

  if (comparisonMode === 'laps' && sessionKey && !embedMode)
    return (
      <PanelSelection embedMode={false}>
        {modeControl}
        <SameDriverComparison
          key={sessionKey}
          sessionKey={sessionKey}
          year={year}
          circuit={circuit ?? ''}
          sessionTitle={sessionTitle}
        />
      </PanelSelection>
    );

  const speedPanel = (
    <ChartPanel
      lead
      title="Καμπύλη Ταχύτητας"
      sub={
        comparisonSpeedData.length > 0
          ? `${speedTraceLegend.map((item) => item.label).join(' vs ')} — κανονικοποιημένη ανά πρόοδο γύρου`
          : `${driverMap[driverNums[0]]?.full_name || 'Επίλεξε οδηγό'} — Γύρος ${lapNum}${telemetryPoints ? ` (${telemetryPoints} δείγματα)` : ''}`
      }
      className="overflow-hidden"
      exportName={`speed-trace-lap-${lapNum}`}
      legend={speedTraceLegend}
      source={copy.chart.sourceCarData}
      panelId="telemetry-speed-trace"
      embedMode={embedMode}
      onEmbedPanel={onEmbedPanel}
    >
      <SummaryStrip
        title={sessionTitle}
        subtitle={copy.scope.lapOption(lapNum)}
        summaries={lapSummaries}
      />
      {telemetryLoading ? (
        <ChartSkeleton label="Φόρτωση τηλεμετρίας…" className="h-[240px] sm:h-[340px]" />
      ) : telemetryError && !comparisonSpeedData.length && !speedData.length ? (
        <Err msg={telemetryError} onAction={onTelemetryRetry} />
      ) : comparisonSpeedData.length > 0 || speedData.length > 0 ? (
        <ResponsiveTelemetryPlot
          data={speedPlot}
          colours={colours}
          syncId={embedMode ? undefined : 'telemetry-lap'}
          onHoverProgress={embedMode ? undefined : setHoverProgress}
        />
      ) : (
        <NoData msg="Δεν υπάρχουν δεδομένα τηλεμετρίας για αυτή τη συνεδρία ή τον γύρο." />
      )}
    </ChartPanel>
  );

  const pedalsPanel =
    speedData.length > 0 || comparisonControlData.length > 0 ? (
      <ChartPanel
        title="Γκάζι & Φρένο"
        sub="Πάτημα πεντάλ · γκάζι πάνω από τη μεσαία γραμμή, φρένο κάτω"
        className="overflow-hidden"
        exportName={`throttle-brake-lap-${lapNum}`}
        legend={controlLegend}
        source={copy.chart.sourceCarData}
        panelId="telemetry-throttle-brake"
        embedMode={embedMode}
        onEmbedPanel={onEmbedPanel}
      >
        <ResponsiveTelemetryPlot
          data={pedalPlot}
          colours={colours}
          syncId={embedMode ? undefined : 'telemetry-lap'}
          onHoverProgress={embedMode ? undefined : setHoverProgress}
        />
      </ChartPanel>
    ) : null;

  const speedDeltaPanel = (
    <ChartPanel
      title="Διαφορά Ταχύτητας"
      sub={
        speedTraceLegend.length >= 2
          ? 'Διαφορά ανά δείγμα από τον ταχύτερο επιλεγμένο οδηγό στο ίδιο σημείο του γύρου'
          : 'Επίλεξε τουλάχιστον δύο οδηγούς με τηλεμετρία σε αυτόν τον γύρο'
      }
      className="overflow-hidden"
      exportName={`speed-delta-lap-${lapNum}`}
      legend={speedTraceLegend.length >= 2 ? speedTraceLegend : []}
      source={copy.chart.sourceCarData}
      panelId="telemetry-speed-delta"
      embedMode={embedMode}
      onEmbedPanel={onEmbedPanel}
    >
      {speedTraceLegend.length >= 2 ? (
        <div className="h-[160px] sm:h-[210px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={speedDeltaData}
              margin={CHART_MARGIN}
              syncId={embedMode ? undefined : 'telemetry-lap'}
              onMouseMove={
                embedMode
                  ? undefined
                  : (chartState) => {
                      if (typeof chartState.activeLabel === 'number') {
                        setHoverProgress(chartState.activeLabel);
                      }
                    }
              }
              onMouseLeave={embedMode ? undefined : () => setHoverProgress(null)}
            >
              <CartesianGrid vertical={false} stroke={chartGrid} />
              <XAxis dataKey="progress" {...progressAxis} />
              <YAxis
                allowDecimals={false}
                tick={AXIS_TICK}
                stroke={chartGrid}
                label={{ value: 'km/h', angle: -90, position: 'insideLeft', ...AXIS_TICK_SOFT }}
              />
              {cornerGuides}
              <Tooltip
                content={<ChartTip unit="km/h" labelPrefix="Πρόοδος γύρου · " labelSuffix="%" />}
              />
              {driverNums.map((driverNumber) => (
                <Line
                  key={driverNumber}
                  type="monotone"
                  dataKey={`delta_${driverNumber}`}
                  stroke={driverColor(driverNumber)}
                  strokeDasharray={driverDash(driverNumber)}
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                  name={driverMap[driverNumber]?.name_acronym || `#${driverNumber}`}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <NoData msg="Η διαφορά ταχύτητας εμφανίζεται όταν τουλάχιστον δύο επιλεγμένοι οδηγοί έχουν τηλεμετρία στον γύρο." />
      )}
    </ChartPanel>
  );

  const sectorTimesPanel = (
    <Panel
      title="Χρόνοι Sector"
      sub={`Γύρος ${lapNum} — σύγκριση sector μεταξύ των επιλεγμένων οδηγών`}
    >
      {sectorRows.some((row) => row.total) ? (
        <div
          className="overflow-x-auto"
          tabIndex={0}
          role="region"
          aria-label="Χρόνοι sector, οριζόντια κύλιση για όλες τις μετρήσεις"
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>Οδηγός</th>
                <th>S1</th>
                <th>S2</th>
                <th>S3</th>
                <th>Γύρος</th>
                <th>Διαφορά</th>
                <th>
                  ST <span className="opacity-40">km/h</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sectorRows.map((row, index) => {
                const summary = lapSummaries.find((item) => item.name === row.name);
                return (
                  <tr key={row.name} style={{ ['--row-color' as string]: row.color }}>
                    <td>{row.name}</td>
                    {(['s1', 's2', 's3'] as const).map((key, column) => (
                      <td
                        key={key}
                        style={{ color: SECTOR_STYLE[sectorClasses[column][index]].text }}
                      >
                        {row[key]?.toFixed(3) ?? '—'}
                      </td>
                    ))}
                    <td className="total">{fmtLap(row.total ?? null)}</td>
                    <td>
                      {summary?.gapToLeader != null ? `+${summary.gapToLeader.toFixed(3)}` : '—'}
                    </td>
                    <td className="muted">{row.st ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : lapsLoading ? (
        <TableSkeleton rows={6} label="Φόρτωση δεδομένων γύρου…" />
      ) : (
        <NoData msg="Δεν υπάρχουν χρόνοι sector για αυτόν τον γύρο." />
      )}
    </Panel>
  );

  const sectorComparisonPanel = (
    <Panel
      title="Σύγκριση Sector"
      sub="Ποσοστό χρόνου γύρου · S1 / S2 / S3, από αριστερά προς δεξιά · δευτερόλεπτα"
      panelId="telemetry-sector-comparison"
      headerRight={
        !embedMode && onEmbedPanel ? (
          <EmbedPanelButton onClick={() => onEmbedPanel('telemetry-sector-comparison')} />
        ) : undefined
      }
    >
      {sectorRows.some((row) => row.total) ? (
        <div className="space-y-4">
          {sectorRows
            .filter((row) => row.s1 != null || row.s2 != null || row.s3 != null)
            .map((row) => {
              const total = (row.s1 || 0) + (row.s2 || 0) + (row.s3 || 0);
              const s1Width = total > 0 ? ((row.s1 || 0) / total) * 100 : 0;
              const s2Width = total > 0 ? ((row.s2 || 0) / total) * 100 : 0;
              const s3Width = total > 0 ? ((row.s3 || 0) / total) * 100 : 0;
              return (
                <div
                  key={row.name}
                  className="grid gap-2 md:grid-cols-[74px_1fr_88px] md:items-center md:gap-3"
                >
                  <div className="flex items-center justify-between text-xs font-semibold tracking-[0.04em] md:block">
                    <span className="standing-driver">
                      <i className="driver-marker" style={{ background: row.color }} />
                      {row.name}
                    </span>
                    <span className="text-right text-sm font-semibold font-mono text-[color:var(--text-soft)] md:hidden">
                      {fmtLap(row.total ?? null)}
                    </span>
                  </div>
                  <div className="overflow-hidden">
                    <div className="sector-strip">
                      <div style={{ width: `${s1Width}%` }}>{row.s1?.toFixed(3) ?? '—'}</div>
                      <div style={{ width: `${s2Width}%` }}>{row.s2?.toFixed(3) ?? '—'}</div>
                      <div style={{ width: `${s3Width}%` }}>{row.s3?.toFixed(3) ?? '—'}</div>
                    </div>
                  </div>
                  <div className="hidden text-right text-sm font-semibold font-mono text-[color:var(--text-soft)] md:block">
                    {fmtLap(row.total ?? null)}
                  </div>
                </div>
              );
            })}
        </div>
      ) : lapsLoading ? (
        <TableSkeleton rows={4} label="Υπολογισμός sector…" />
      ) : (
        <NoData msg="Δεν υπάρχει διαθέσιμη σύγκριση sector για αυτόν τον γύρο." />
      )}
    </Panel>
  );

  const lapTimesPanel = (
    <ChartPanel
      title="Σύγκριση Χρόνων Γύρου"
      sub={
        lapsLoading
          ? 'Φόρτωση δεδομένων γύρων…'
          : `${driverNums
              .map((num) => driverMap[num]?.name_acronym)
              .filter(Boolean)
              .join(' vs ')} — εξαιρούνται οι γύροι εξόδου από τα pit`
      }
      className="overflow-hidden"
      exportName="lap-times-comparison"
      legend={driverLegend}
      panelId="telemetry-lap-times"
      embedMode={embedMode}
      onEmbedPanel={onEmbedPanel}
    >
      {lapsLoading ? (
        <ChartSkeleton label="Φόρτωση χρόνων γύρου…" className="h-[180px] sm:h-[220px]" />
      ) : lapTimeData.some((point) => Object.keys(point).length > 1) ? (
        <div className="h-[180px] sm:h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={lapTimeData}
              margin={CHART_MARGIN}
              syncId={embedMode ? undefined : 'telemetry-laps'}
            >
              <CartesianGrid vertical={false} stroke={chartGrid} />
              <XAxis
                dataKey="lap"
                ticks={lapTicks}
                interval={0}
                tick={AXIS_TICK}
                stroke={chartGrid}
              />
              <YAxis
                domain={['auto', 'auto']}
                allowDecimals={false}
                tick={AXIS_TICK}
                stroke={chartGrid}
                tickFormatter={formatLapAxis}
              />
              <Tooltip content={<ChartTip unit="s" labelPrefix="Γύρος " />} />
              {driverNums.map((driverNumber) => (
                <Line
                  key={driverNumber}
                  type="monotone"
                  dataKey={`t_${driverNumber}`}
                  stroke={driverColor(driverNumber)}
                  strokeDasharray={driverDash(driverNumber)}
                  strokeWidth={1.5}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                  name={driverMap[driverNumber]?.name_acronym || `#${driverNumber}`}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <NoData msg="Δεν υπάρχουν ακόμη χρόνοι γύρου. Επίλεξε οδηγούς παραπάνω." />
      )}
    </ChartPanel>
  );

  const gapBestPanel = (
    <ChartPanel
      title="Απόσταση από τον Ταχύτερο Γύρο"
      sub="Διαφορά ανά γύρο από τον ταχύτερο επιλεγμένο οδηγό στον ίδιο γύρο"
      className="overflow-hidden"
      exportName="gap-to-best-lap"
      legend={driverLegend}
      panelId="telemetry-gap-best"
      embedMode={embedMode}
      onEmbedPanel={onEmbedPanel}
    >
      {lapsLoading ? (
        <ChartSkeleton label="Φόρτωση διαφορών γύρου…" className="h-[160px] sm:h-[200px]" />
      ) : lapDeltaData.some((point) => Object.keys(point).length > 1) ? (
        <div className="h-[160px] sm:h-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={lapDeltaData}
              margin={CHART_MARGIN}
              syncId={embedMode ? undefined : 'telemetry-laps'}
            >
              <CartesianGrid vertical={false} stroke={chartGrid} />
              <XAxis
                dataKey="lap"
                ticks={lapTicks}
                interval={0}
                tick={AXIS_TICK}
                stroke={chartGrid}
              />
              <YAxis
                allowDecimals={false}
                tick={AXIS_TICK}
                stroke={chartGrid}
                label={{ value: 'ms', angle: -90, position: 'insideLeft', ...AXIS_TICK_SOFT }}
              />
              <Tooltip content={<ChartTip unit="ms" labelPrefix="Γύρος " />} />
              {driverNums.map((driverNumber) => (
                <Line
                  key={driverNumber}
                  type="monotone"
                  dataKey={`d_${driverNumber}`}
                  stroke={driverColor(driverNumber)}
                  strokeDasharray={driverDash(driverNumber)}
                  strokeWidth={1.5}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                  name={driverMap[driverNumber]?.name_acronym || `#${driverNumber}`}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <NoData msg="Η τάση διαφοράς απαιτεί συγκρίσιμους χρόνους γύρου από τουλάχιστον δύο επιλεγμένους οδηγούς." />
      )}
    </ChartPanel>
  );

  if (embedMode) {
    return (
      <PanelSelection embedMode={true}>
        {speedPanel}
        {pedalsPanel}
        {speedDeltaPanel}
        {sectorTimesPanel}
        {sectorComparisonPanel}
        {lapTimesPanel}
        {gapBestPanel}
      </PanelSelection>
    );
  }

  return (
    <PanelSelection embedMode={false}>
      {modeControl}
      <div className="desk-grid">
        <div className="desk-main">
          {speedPanel}
          {pedalsPanel}
          {speedDeltaPanel}
        </div>
        <div className="desk-rail">
          <TrackDominanceDock
            lapNum={lapNum}
            locationByDriver={locationByDriver}
            locationLoading={locationLoading}
            lapSummaries={lapSummaries}
            hoverProgress={hoverProgress}
            onOpenTrackMap={onOpenTrackMap}
          />
          {gapCards.length > 0 && (
            <div className="gap-cards">
              {gapCards.map((card) => (
                <GapCard
                  key={card.driverNumber}
                  card={card}
                  context={`${sessionTitle} · L${lapNum}`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="pair-row">
        {sectorTimesPanel}
        {sectorComparisonPanel}
      </div>
      <div className="pair-row">
        {lapTimesPanel}
        {gapBestPanel}
      </div>
    </PanelSelection>
  );
});
