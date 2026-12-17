import { memo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OpenF1Weather } from '../../api/openf1';
import { COLORS } from '../../lib/colors';
import type { WeatherTrendPoint } from '../../lib/types';
import { copy } from '../../copy';
import {
  PanelSelection,
  CardGridSkeleton,
  ChartSkeleton,
  ChartTip,
  Err,
  NoData,
} from '../ui/shared';
import { ChartPanel } from '../ui/ChartPanel';
import {
  AXIS_TICK,
  AXIS_TICK_SOFT,
  CHART_MARGIN,
  evenTicks,
  useXTickCount,
} from '../../lib/chartAxis';

/** One shared Y-axis width keeps the three stacked plots aligned on the same time axis. */
const WEATHER_AXIS_WIDTH = 48;
const AUX_TRACES = [
  { key: 'humidity', name: 'Υγρασία', unit: '%', tickUnit: '%', color: COLORS.weather.humidity },
  { key: 'wind', name: 'Άνεμος', unit: 'm/s', tickUnit: ' m/s', color: COLORS.weather.wind },
] as const;

type Props = {
  loading: boolean;
  error: string | null;
  latestWeather: OpenF1Weather | null;
  sampleCount: number;
  weatherTrend: WeatherTrendPoint[];
  embedMode?: boolean;
  onEmbedPanel?: (panelId: string) => void;
  onRetry?: () => void;
};

export const WeatherTab = memo(function WeatherTab({
  loading,
  error,
  latestWeather,
  sampleCount,
  weatherTrend,
  embedMode = false,
  onEmbedPanel,
  onRetry,
}: Props) {
  const chartGrid = 'var(--chart-grid)';
  const timeTicks = evenTicks(
    weatherTrend.map((point) => point.time),
    useXTickCount(),
  );
  const weatherLegend = [
    { label: 'Αέρας °C', color: COLORS.weather.air },
    { label: 'Πίστα °C', color: COLORS.weather.track },
  ];

  if (loading) {
    return (
      <PanelSelection embedMode={embedMode}>
        <ChartPanel
          lead
          title="Εξέλιξη Καιρού"
          sub="Φόρτωση δειγμάτων καιρού συνεδρίας"
          exportName="conditions-trend"
          legend={weatherLegend}
          panelId="weather-trend"
          embedMode={embedMode}
          onEmbedPanel={onEmbedPanel}
        >
          <div className="mb-6">
            <CardGridSkeleton count={4} label="Φόρτωση μετρήσεων καιρού…" />
          </div>
          <ChartSkeleton label="Φόρτωση γραφήματος καιρού…" className="h-[180px] sm:h-[260px]" />
        </ChartPanel>
      </PanelSelection>
    );
  }
  if (error) return <Err msg={error} onAction={onRetry} />;
  if (!latestWeather) return <NoData msg="Δεν υπάρχουν δεδομένα καιρού για αυτή τη συνεδρία." />;

  return (
    <PanelSelection embedMode={embedMode}>
      <ChartPanel
        lead
        title="Εξέλιξη Καιρού"
        sub="Χρονική εξέλιξη συνθηκών στη διάρκεια της συνεδρίας"
        exportName="conditions-trend"
        legend={weatherLegend}
        panelId="weather-trend"
        embedMode={embedMode}
        onEmbedPanel={onEmbedPanel}
      >
        <div className="weather-stats">
          {[
            [copy.weather.track, latestWeather.track_temperature.toFixed(1), '°C'],
            [copy.weather.air, latestWeather.air_temperature.toFixed(1), '°C'],
            [copy.weather.humidity, latestWeather.humidity.toFixed(0), '%'],
            [copy.weather.wind, latestWeather.wind_speed.toFixed(1), 'm/s'],
          ].map(([label, value, unit]) => (
            <div key={label} className="weather-stat">
              <span>{label}</span>
              <b>
                {value}
                <small>{unit}</small>
              </b>
            </div>
          ))}
        </div>
        {weatherTrend.length > 1 ? (
          <>
            <div className="h-[150px] sm:h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weatherTrend} margin={CHART_MARGIN} syncId="weather-trend">
                  <CartesianGrid vertical={false} stroke={chartGrid} />
                  <XAxis dataKey="time" ticks={timeTicks} interval={0} hide />
                  <YAxis
                    width={WEATHER_AXIS_WIDTH}
                    allowDecimals={false}
                    tick={AXIS_TICK}
                    tickFormatter={(value: number) => `${value}°C`}
                    stroke={chartGrid}
                  />
                  <Tooltip content={<ChartTip unit="°C" />} />
                  <Line
                    type="monotone"
                    dataKey="air"
                    stroke={COLORS.weather.air}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    name="Αέρας"
                  />
                  <Line
                    type="monotone"
                    dataKey="track"
                    stroke={COLORS.weather.track}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    name="Πίστα"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            {AUX_TRACES.map((trace, index) => (
              <div key={trace.key} className="mt-3">
                <div className="text-[10px] uppercase tracking-[0.06em] text-[color:var(--text-muted)]">
                  {trace.name} <span className="normal-case">({trace.unit})</span>
                </div>
                <div
                  className={
                    index === AUX_TRACES.length - 1
                      ? 'h-[88px] sm:h-[104px]'
                      : 'h-[64px] sm:h-[80px]'
                  }
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={weatherTrend} margin={CHART_MARGIN} syncId="weather-trend">
                      <CartesianGrid vertical={false} stroke={chartGrid} />
                      <XAxis
                        dataKey="time"
                        ticks={timeTicks}
                        interval={0}
                        tick={AXIS_TICK}
                        stroke={chartGrid}
                        hide={index !== AUX_TRACES.length - 1}
                      />
                      <YAxis
                        width={WEATHER_AXIS_WIDTH}
                        domain={['auto', 'auto']}
                        tickCount={3}
                        allowDecimals={false}
                        tick={AXIS_TICK_SOFT}
                        tickFormatter={(value: number) => `${value}${trace.tickUnit}`}
                        stroke={chartGrid}
                      />
                      <Tooltip content={<ChartTip unit={trace.unit} />} />
                      <Line
                        type="monotone"
                        dataKey={trace.key}
                        stroke={trace.color}
                        strokeWidth={1.6}
                        dot={false}
                        isAnimationActive={false}
                        name={trace.name}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </>
        ) : (
          <NoData msg="Χρειάζονται περισσότερα δείγματα καιρού για να σχεδιαστεί η τάση της συνεδρίας." />
        )}
      </ChartPanel>
      <p className="weather-metadata">
        Βροχή: {latestWeather.rainfall ? 'ναι' : 'όχι'} · Άνεμος από{' '}
        {latestWeather.wind_direction.toFixed(0)}° · Πίεση {latestWeather.pressure.toFixed(0)} mbar
        · {sampleCount} δείγματα
      </p>
    </PanelSelection>
  );
});
