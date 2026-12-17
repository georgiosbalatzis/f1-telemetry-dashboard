import { useMemo, memo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OpenF1Position } from '../../api/openf1';
import { teamColor } from '../../lib/colors';
import { useDriverContext } from '../../contexts/useDriverContext';
import {
  PanelSelection,
  CardGridSkeleton,
  ChartSkeleton,
  ChartTip,
  NoData,
  Panel,
} from '../ui/shared';
import { ChartPanel } from '../ui/ChartPanel';
import type { ChartLegendItem } from '../ui/ChartPanel';
import { AXIS_TICK, CHART_MARGIN, evenTicks, useXTickCount } from '../../lib/chartAxis';
import { buildPositionChartData } from '../../lib/positionsUtils';

type Props = {
  positions: OpenF1Position[] | null;
  positionsLoading: boolean;
  embedMode?: boolean;
  onEmbedPanel?: (panelId: string) => void;
};

export const PositionsTab = memo(function PositionsTab({
  positions,
  positionsLoading,
  embedMode = false,
  onEmbedPanel,
}: Props) {
  const { driverNums, driverMap, driverColor, driverDash } = useDriverContext();
  const chartGrid = 'var(--chart-grid)';
  const chartAxis = 'var(--chart-axis)';

  const { chartData, totalLaps, driverCount } = useMemo(
    () => buildPositionChartData(positions ?? []),
    [positions],
  );
  const sessionTicks = evenTicks(
    chartData.map((point) => point.t),
    useXTickCount(),
  );
  const lastPosition = (positions ?? []).reduce(
    (max, entry) => Math.max(max, entry.position),
    Math.max(driverCount, 2),
  );
  const positionTicks = [
    1,
    ...Array.from({ length: Math.floor(lastPosition / 5) }, (_, index) => (index + 1) * 5),
  ];
  if (!positionTicks.includes(lastPosition)) positionTicks.push(lastPosition);

  const legend = useMemo<ChartLegendItem[]>(
    () =>
      driverNums.map((n) => ({
        label: driverMap[n]?.name_acronym || `#${n}`,
        strokeDasharray: driverDash(n),
        color: driverColor(n),
      })),
    [driverNums, driverMap, driverColor, driverDash],
  );

  // Current lap position table
  const positionTable = useMemo(() => {
    if (!positions || positions.length === 0) return [];
    const latest: Record<number, OpenF1Position> = {};
    for (const p of positions) {
      if (!latest[p.driver_number] || p.date > latest[p.driver_number].date) {
        latest[p.driver_number] = p;
      }
    }
    return Object.values(latest).sort((a, b) => a.position - b.position);
  }, [positions]);

  if (positionsLoading) {
    return (
      <PanelSelection embedMode={embedMode}>
        <Panel lead title="Τρέχουσα Κατάταξη" sub="Φόρτωση τελευταίων καταγεγραμμένων θέσεων">
          <CardGridSkeleton count={10} label="Φόρτωση θέσεων αγώνα…" />
        </Panel>
        <ChartPanel
          title="Εξέλιξη Θέσεων"
          sub="Φόρτωση ιστορικού θέσεων"
          exportName="position-history"
          legend={legend}
          panelId="positions-history"
          embedMode={embedMode}
          onEmbedPanel={onEmbedPanel}
        >
          <ChartSkeleton label="Φόρτωση ιστορικού θέσεων…" className="h-[200px] sm:h-[280px]" />
        </ChartPanel>
      </PanelSelection>
    );
  }
  if (!positions || positions.length === 0) {
    return (
      <Panel lead title="Θέσεις Αγώνα">
        <NoData msg="Δεν υπάρχουν δεδομένα θέσεων για αυτή τη συνεδρία. Είναι διαθέσιμα σε αγώνες και sprint." />
      </Panel>
    );
  }

  return (
    <PanelSelection embedMode={embedMode}>
      {/* Position history chart */}
      <ChartPanel
        lead
        title="Εξέλιξη Θέσεων"
        sub={`${driverNums
          .map((n) => driverMap[n]?.name_acronym)
          .filter(Boolean)
          .join(' vs ')} — θέση κατά τη διάρκεια της συνεδρίας`}
        exportName="position-history"
        legend={legend}
        panelId="positions-history"
        embedMode={embedMode}
        onEmbedPanel={onEmbedPanel}
      >
        {chartData.length > 0 ? (
          <div className="h-[200px] sm:h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={CHART_MARGIN}>
                <CartesianGrid vertical={false} stroke={chartGrid} />
                <XAxis
                  dataKey="t"
                  ticks={sessionTicks}
                  interval={0}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                  label={{
                    value: 'Session progress →',
                    position: 'insideBottomRight',
                    offset: -4,
                    fill: chartAxis,
                    fontSize: 10,
                  }}
                />
                <YAxis
                  reversed
                  domain={[1, lastPosition]}
                  ticks={positionTicks}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                  label={{
                    value: 'Position',
                    angle: -90,
                    position: 'insideLeft',
                    fill: chartAxis,
                    fontSize: 10,
                  }}
                />
                <Tooltip content={<ChartTip discrete labelPrefix="Δείγμα συνεδρίας · " />} />
                {driverNums.map((n) => (
                  <Line
                    key={n}
                    type="monotone"
                    dataKey={`p_${n}`}
                    stroke={driverColor(n)}
                    strokeDasharray={driverDash(n)}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                    name={driverMap[n]?.name_acronym || `#${n}`}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <NoData msg="Δεν υπάρχουν αρκετά δεδομένα θέσεων για να σχεδιαστεί το γράφημα." />
        )}
      </ChartPanel>

      {/* Current standings */}
      <Panel
        title="Τρέχουσα Κατάταξη"
        sub={`Τελευταίες καταγεγραμμένες θέσεις · ${driverCount} οδηγοί`}
      >
        <div className="standings-tables">
          {[
            positionTable.slice(0, Math.ceil(positionTable.length / 2)),
            positionTable.slice(Math.ceil(positionTable.length / 2)),
          ]
            .filter((rows) => rows.length > 0)
            .map((rows, index) => (
              <table key={index} className="data-table" style={{ minWidth: 0 }}>
                <thead>
                  <tr>
                    <th className="left">Θ</th>
                    <th className="left">Οδηγός</th>
                    <th className="left">Ομάδα</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((entry) => {
                    const driver = driverMap[entry.driver_number];
                    return (
                      <tr
                        key={entry.driver_number}
                        className="standing-row"
                        style={{ ['--row-color' as string]: teamColor(driver?.team_colour) }}
                      >
                        <td className="pos">{entry.position}</td>
                        <td className="left">
                          <b>{driver?.name_acronym ?? `#${entry.driver_number}`}</b>{' '}
                          <span className="muted">{driver?.last_name ?? ''}</span>
                        </td>
                        <td className="left muted">{driver?.team_name ?? ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ))}
        </div>
      </Panel>

      <div className="data-note">
        <div className="text-[10px] uppercase tracking-[0.06em] text-[color:var(--text-dim)]">
          Σημείωση δεδομένων
        </div>
        <p className="mt-1 text-[12px] leading-[1.55] text-[color:var(--text-muted)]">
          Θέσεις αγώνα από OpenF1{' '}
          <code className="font-mono text-[color:var(--text-soft)]">/position</code>.
          {totalLaps > 0 && ` Εκτιμώμενοι ${totalLaps} γύροι δεδομένων.`} Ο οριζόντιος άξονας
          δείχνει χρονικά δείγματα κατά τη διάρκεια της συνεδρίας. Επίλεξε οδηγούς παραπάνω για να
          ξεχωρίσεις τις γραμμές τους.
        </p>
      </div>
    </PanelSelection>
  );
});
