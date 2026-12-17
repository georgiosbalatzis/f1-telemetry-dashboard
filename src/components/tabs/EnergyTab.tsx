import { useMemo, memo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDriverContext } from '../../contexts/useDriverContext';
import type { ComparisonPoint, DriverLapSummary, SpeedPoint } from '../../lib/types';
import { PanelSelection, ChartSkeleton, ChartTip, NoData } from '../ui/shared';
import { ChartPanel, type ChartLegendItem } from '../ui/ChartPanel';
import {
  AXIS_TICK,
  CHART_MARGIN,
  evenTicks,
  useXTickCount,
  formatDrsState,
} from '../../lib/chartAxis';
import { useProgressAxis } from '../../hooks/useProgressAxis';
import { copy } from '../../copy';
import { fmtLap } from '../../lib/utils';

type Props = {
  lapNum: number;
  speedData: SpeedPoint[];
  comparisonEnergyData: ComparisonPoint[];
  lapSummaries: DriverLapSummary[];
  telemetryLoading: boolean;
  embedMode?: boolean;
  onEmbedPanel?: (panelId: string) => void;
};

export const EnergyTab = memo(function EnergyTab({
  lapNum,
  speedData,
  comparisonEnergyData,
  lapSummaries,
  telemetryLoading,
  embedMode = false,
  onEmbedPanel,
}: Props) {
  const { driverNums, driverMap, driverColor, driverDash } = useDriverContext();
  const chartGrid = 'var(--chart-grid)';
  const sampleTicks = evenTicks(
    speedData.map((point) => point.idx),
    useXTickCount(),
  );
  const chartRpm = 'var(--chart-rpm)';
  const comparisonDriverNums = useMemo(
    () =>
      driverNums.filter((driverNumber) =>
        comparisonEnergyData.some(
          (point) =>
            point[`drs_${driverNumber}`] != null ||
            point[`gear_${driverNumber}`] != null ||
            point[`rpm_${driverNumber}`] != null,
        ),
      ),
    [comparisonEnergyData, driverNums],
  );
  const comparisonMode = comparisonDriverNums.length > 0;
  const energyLegend = useMemo<ChartLegendItem[]>(
    () =>
      (comparisonMode ? comparisonDriverNums : driverNums.slice(0, 1)).map((driverNumber) => ({
        label: driverMap[driverNumber]?.name_acronym || `#${driverNumber}`,
        strokeDasharray: driverDash(driverNumber),
        color: driverColor(driverNumber),
      })),
    [comparisonDriverNums, comparisonMode, driverColor, driverDash, driverMap, driverNums],
  );
  const { axis: progressAxis, guides: cornerGuides } = useProgressAxis(
    comparisonEnergyData,
    driverNums,
  );
  const primaryDriverNumber = driverNums[0];
  const primaryDriverLabel = driverMap[primaryDriverNumber]?.name_acronym || '—';

  return (
    <PanelSelection embedMode={embedMode}>
      <ChartPanel
        lead
        title="Ενεργοποίηση DRS"
        sub={
          comparisonMode
            ? `${comparisonDriverNums.map((driverNumber) => driverMap[driverNumber]?.name_acronym || `#${driverNumber}`).join(' vs ')} — κανονικοποιημένη ανά πρόοδο γύρου`
            : `${primaryDriverLabel} — Γύρος ${lapNum} · τιμές DRS ≥ 10 = ενεργό`
        }
        exportName={`drs-activation-lap-${lapNum}`}
        legend={
          comparisonMode
            ? energyLegend
            : speedData.length > 0
              ? [{ label: 'DRS', color: 'var(--color-drs)', variant: 'area' }]
              : []
        }
        source={copy.chart.sourceCarData}
        panelId="energy-drs-activation"
        embedMode={embedMode}
        onEmbedPanel={onEmbedPanel}
      >
        {lapSummaries.length > 0 && (
          <div
            className="overflow-x-auto mb-6"
            tabIndex={0}
            role="region"
            aria-label={`Γύρος ${lapNum}: σύνοψη DRS, ταχύτητας, RPM και φρένου`}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th>Οδηγός</th>
                  <th>Γύρος</th>
                  <th>DRS</th>
                  <th>Σχέση</th>
                  <th>RPM</th>
                  <th>Φρένο</th>
                </tr>
              </thead>
              <tbody>
                {lapSummaries.map((summary) => (
                  <tr
                    key={summary.driverNumber}
                    className="energy-summary"
                    style={{ ['--row-color' as string]: summary.color }}
                  >
                    <td>{summary.name}</td>
                    <td className="total">{fmtLap(summary.lapTime)}</td>
                    <td>{summary.drsOpenPct != null ? `${summary.drsOpenPct}%` : '—'}</td>
                    <td>{summary.peakGear ?? '—'}</td>
                    <td>{summary.peakRpm?.toFixed(0) ?? '—'}</td>
                    <td>{summary.avgBrake != null ? `${summary.avgBrake.toFixed(0)}%` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {telemetryLoading ? (
          <ChartSkeleton label="Φόρτωση δεδομένων DRS…" className="h-[120px] sm:h-[160px]" />
        ) : comparisonMode ? (
          <div className="h-[120px] sm:h-[160px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparisonEnergyData} margin={CHART_MARGIN} syncId="energy-lap">
                <CartesianGrid vertical={false} stroke={chartGrid} />
                <XAxis dataKey="progress" {...progressAxis} />
                <YAxis
                  domain={[0, 1.1]}
                  ticks={[0, 1]}
                  tickFormatter={formatDrsState}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                />
                {cornerGuides}
                <Tooltip
                  content={
                    <ChartTip
                      format={formatDrsState}
                      labelPrefix="Πρόοδος γύρου · "
                      labelSuffix="%"
                    />
                  }
                />
                {comparisonDriverNums.map((driverNumber) => (
                  <Line
                    key={driverNumber}
                    type="stepAfter"
                    dataKey={`drs_${driverNumber}`}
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
        ) : speedData.length > 0 ? (
          <div className="h-[110px] sm:h-[140px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={speedData} margin={CHART_MARGIN} syncId="energy-lap">
                <CartesianGrid vertical={false} stroke={chartGrid} />
                <XAxis
                  dataKey="idx"
                  ticks={sampleTicks}
                  interval={0}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                />
                <YAxis
                  domain={[0, 1.2]}
                  ticks={[0, 1]}
                  tickFormatter={formatDrsState}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                />
                <Tooltip content={<ChartTip format={formatDrsState} labelPrefix="Δείγμα · " />} />
                <Area
                  type="stepAfter"
                  dataKey="drs"
                  stroke="var(--color-drs)"
                  fill="var(--color-drs)"
                  fillOpacity={0.14}
                  strokeWidth={2}
                  isAnimationActive={false}
                  name="DRS"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <NoData msg="Δεν υπάρχουν δεδομένα μονοθεσίου για αυτόν τον γύρο." />
        )}
      </ChartPanel>

      <ChartPanel
        title="Σχέσεις Κιβωτίου"
        sub={
          comparisonMode
            ? `${comparisonDriverNums.map((driverNumber) => driverMap[driverNumber]?.name_acronym || `#${driverNumber}`).join(' vs ')} — αλλαγές σχέσεων ανά πρόοδο γύρου`
            : `${primaryDriverLabel} — Γύρος ${lapNum}`
        }
        exportName={`gear-trace-lap-${lapNum}`}
        legend={
          comparisonMode
            ? energyLegend
            : speedData.length > 0
              ? [{ label: 'Gear', color: 'var(--chart-gear)' }]
              : []
        }
        source={copy.chart.sourceCarData}
        panelId="energy-gear-trace"
        embedMode={embedMode}
        onEmbedPanel={onEmbedPanel}
      >
        {telemetryLoading ? (
          <ChartSkeleton label="Φόρτωση σχέσεων κιβωτίου…" className="h-[140px] sm:h-[180px]" />
        ) : comparisonMode ? (
          <div className="h-[140px] sm:h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparisonEnergyData} margin={CHART_MARGIN} syncId="energy-lap">
                <CartesianGrid vertical={false} stroke={chartGrid} />
                <XAxis dataKey="progress" {...progressAxis} />
                <YAxis
                  domain={[0, 9]}
                  ticks={[1, 2, 3, 4, 5, 6, 7, 8]}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                />
                {cornerGuides}
                <Tooltip
                  content={<ChartTip discrete labelPrefix="Πρόοδος γύρου · " labelSuffix="%" />}
                />
                {comparisonDriverNums.map((driverNumber) => (
                  <Line
                    key={driverNumber}
                    type="stepAfter"
                    dataKey={`gear_${driverNumber}`}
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
        ) : speedData.length > 0 ? (
          <div className="h-[140px] sm:h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={speedData} margin={CHART_MARGIN} syncId="energy-lap">
                <CartesianGrid vertical={false} stroke={chartGrid} />
                <XAxis
                  dataKey="idx"
                  ticks={sampleTicks}
                  interval={0}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                />
                <YAxis
                  domain={[0, 9]}
                  ticks={[1, 2, 3, 4, 5, 6, 7, 8]}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                />
                <Tooltip content={<ChartTip discrete labelPrefix="Δείγμα · " />} />
                <Line
                  type="stepAfter"
                  dataKey="gear"
                  stroke="var(--chart-gear)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                  name="Σχέση"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <NoData msg="Δεν υπάρχουν δεδομένα." />
        )}
      </ChartPanel>

      <ChartPanel
        title="Στροφές Κινητήρα (RPM)"
        sub={
          comparisonMode
            ? `${comparisonDriverNums.map((driverNumber) => driverMap[driverNumber]?.name_acronym || `#${driverNumber}`).join(' vs ')} — στροφές κινητήρα ανά πρόοδο γύρου`
            : `${primaryDriverLabel} — Γύρος ${lapNum}`
        }
        exportName={`rpm-trace-lap-${lapNum}`}
        legend={
          comparisonMode
            ? energyLegend
            : speedData.length > 0
              ? [{ label: 'RPM', color: chartRpm }]
              : []
        }
        source={copy.chart.sourceCarData}
        panelId="energy-rpm-trace"
        embedMode={embedMode}
        onEmbedPanel={onEmbedPanel}
      >
        {telemetryLoading ? (
          <ChartSkeleton label="Φόρτωση στροφών RPM…" className="h-[140px] sm:h-[180px]" />
        ) : comparisonMode ? (
          <div className="h-[140px] sm:h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparisonEnergyData} margin={CHART_MARGIN} syncId="energy-lap">
                <CartesianGrid vertical={false} stroke={chartGrid} />
                <XAxis dataKey="progress" {...progressAxis} />
                <YAxis
                  domain={[0, 15000]}
                  ticks={[0, 5000, 10000, 15000]}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                  tickFormatter={(value: number) => `${value / 1000}k`}
                />
                {cornerGuides}
                <Tooltip
                  content={
                    <ChartTip unit="rpm" discrete labelPrefix="Πρόοδος γύρου · " labelSuffix="%" />
                  }
                />
                {comparisonDriverNums.map((driverNumber) => (
                  <Line
                    key={driverNumber}
                    type="monotone"
                    dataKey={`rpm_${driverNumber}`}
                    stroke={driverColor(driverNumber)}
                    strokeDasharray={driverDash(driverNumber)}
                    strokeWidth={1.8}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                    name={driverMap[driverNumber]?.name_acronym || `#${driverNumber}`}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : speedData.length > 0 ? (
          <div className="h-[140px] sm:h-[180px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={speedData} margin={CHART_MARGIN} syncId="energy-lap">
                <CartesianGrid vertical={false} stroke={chartGrid} />
                <XAxis
                  dataKey="idx"
                  ticks={sampleTicks}
                  interval={0}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                />
                <YAxis
                  domain={[0, 15000]}
                  ticks={[0, 5000, 10000, 15000]}
                  tick={AXIS_TICK}
                  stroke={chartGrid}
                  tickFormatter={(value: number) => `${value / 1000}k`}
                />
                <Tooltip content={<ChartTip unit="rpm" discrete labelPrefix="Δείγμα · " />} />
                <Line
                  type="monotone"
                  dataKey="rpm"
                  stroke={chartRpm}
                  strokeWidth={1.2}
                  dot={false}
                  isAnimationActive={false}
                  name="RPM"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <NoData msg="Δεν υπάρχουν δεδομένα." />
        )}
      </ChartPanel>
    </PanelSelection>
  );
});
