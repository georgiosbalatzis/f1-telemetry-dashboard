import { useEffect, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { COLORS } from '../lib/colors';
import {
  AXIS_TICK,
  AXIS_TICK_SOFT,
  CHART_MARGIN,
  PEDAL_TICKS,
  PROGRESS_TICKS,
  evenTicks,
  formatPedalAxis,
} from '../lib/chartAxis';
import type { FigureData, FigureTheme } from './contract';
import { plotDriverColour, plotId } from './plotModel';

type Props = {
  data: FigureData;
  width: number;
  height?: number;
  theme?: FigureTheme;
  colours?: Record<number, string>;
  axisFontSize?: number;
  syncId?: string;
  onHoverProgress?: (progress: number | null) => void;
};

type FigureTooltipProps = {
  active?: boolean;
  payload?: { color?: string; name?: string; value?: unknown }[];
  label?: string | number;
  unit: string;
  prefix: string;
  suffix: string;
  absolute?: boolean;
  binaryBrake?: boolean;
};

function FigureTooltip({
  active,
  payload,
  label,
  unit,
  prefix,
  suffix,
  absolute,
  binaryBrake,
}: FigureTooltipProps) {
  if (!active || !payload?.length) return null;

  return (
    <div className="chart-tooltip">
      <div className="tooltip-label">
        {prefix}
        {label}
        {suffix}
      </div>
      {payload.map((item, index) => {
        let value: string;
        if (binaryBrake && /brake/i.test(item.name ?? '') && typeof item.value === 'number') {
          value = item.value === 0 ? 'OFF' : 'ON';
        } else if (typeof item.value === 'number') {
          const numeric = absolute ? Math.abs(item.value) : item.value;
          value = numeric.toFixed(1).replace(/\.0$/, '');
        } else {
          value = String(item.value ?? '');
        }

        return (
          <div key={index} className="tooltip-row">
            <span className="driver-marker" style={{ backgroundColor: item.color }} />
            <span>{item.name}</span>
            <strong>
              {value}
              {unit}
            </strong>
          </div>
        );
      })}
    </div>
  );
}

function PedalHalvesLabel({
  viewBox,
  fontSize = AXIS_TICK_SOFT.fontSize,
}: {
  viewBox?: { x: number; y: number; height: number };
  fontSize?: number;
}) {
  if (!viewBox) return null;
  const x = viewBox.x + AXIS_TICK_SOFT.fontSize;
  const labels: Array<[string, number]> = [
    ['Throttle', 0.25],
    ['Brake', 0.75],
  ];

  return (
    <g fill={AXIS_TICK_SOFT.fill} fontSize={fontSize} textAnchor="middle">
      {labels.map(([text, share]) => {
        const y = viewBox.y + viewBox.height * share;
        return (
          <text key={text} x={x} y={y} transform={`rotate(-90 ${x} ${y})`}>
            {text}
          </text>
        );
      })}
    </g>
  );
}

/** Pure, explicitly sized plot. No page selection, providers, API calls or document theme reads. */
export function TelemetryPlot({
  data,
  width,
  height,
  theme = 'light',
  colours,
  axisFontSize = AXIS_TICK.fontSize,
  syncId,
  onHoverProgress,
}: Props) {
  if (width <= 0) return null;

  const distance = data.axis === 'distance';
  const progress = data.axis !== 'sample';
  const speed = data.kind === 'speed';
  const narrow = width < 640;
  const tickCount = narrow ? 5 : 10;
  const named = !distance && progress && data.guides.length > 0;
  const xKey = distance ? 'distance' : progress ? 'progress' : 'idx';

  const ticks = distance
    ? undefined
    : named
      ? evenTicks(
          data.guides.map((guide) => guide.progress),
          tickCount,
        )
      : progress
        ? PROGRESS_TICKS
        : evenTicks(
            data.points.map((point) => point.idx as number),
            tickCount,
          );

  const defaultHeight = speed
    ? narrow
      ? 240
      : 380
    : progress
      ? narrow
        ? 160
        : 200
      : narrow
        ? 140
        : 180;
  const plotHeight = height ?? defaultHeight;

  const Chart = !speed && !progress ? ComposedChart : LineChart;
  const tickStyle = { ...AXIS_TICK, fontSize: axisFontSize };
  const softTickStyle = { ...AXIS_TICK_SOFT, fontSize: axisFontSize };
  const margin = distance ? { ...CHART_MARGIN, right: 32, bottom: 16 } : CHART_MARGIN;
  const distanceSpan = distance ? data.distanceAxis!.domain[1] - data.distanceAxis!.domain[0] : 0;

  const xAxisProps = distance
    ? {
        type: 'number' as const,
        domain: data.distanceAxis!.domain,
        allowDataOverflow: true,
        label: {
          value: 'Distance (m)',
          position: 'insideBottom' as const,
          offset: -4,
          ...softTickStyle,
        },
      }
    : progress
      ? {
          type: 'number' as const,
          domain: [0, 100] as [number, number],
          unit: named ? undefined : '%',
          tickFormatter: named
            ? (value: number) => data.guides.find((guide) => guide.progress === value)?.label ?? ''
            : undefined,
        }
      : {};

  const distanceFocusCorners = distance
    ? data.distanceAxis!.corners.filter(
        (corner) =>
          (corner.label === 'T1' || corner.label === 'T3') &&
          corner.start >= data.distanceAxis!.domain[0] &&
          corner.end <= data.distanceAxis!.domain[1],
      )
    : [];

  const handleMouseMove = onHoverProgress
    ? (chartState: { activeLabel?: string | number; activeTooltipIndex?: number }) => {
        if (progress && typeof chartState.activeLabel === 'number' && !distance) {
          onHoverProgress(chartState.activeLabel);
        } else if (typeof chartState.activeTooltipIndex === 'number' && data.points.length > 1) {
          onHoverProgress(
            Math.round((chartState.activeTooltipIndex / (data.points.length - 1)) * 100),
          );
        }
      }
    : undefined;

  return (
    <Chart
      width={width}
      height={plotHeight}
      data={data.points}
      margin={margin}
      syncId={syncId}
      onMouseMove={handleMouseMove}
      onMouseLeave={onHoverProgress ? () => onHoverProgress(null) : undefined}
    >
      <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
      <XAxis
        dataKey={xKey}
        ticks={ticks}
        interval={0}
        tick={tickStyle}
        stroke="var(--chart-grid)"
        {...xAxisProps}
      />

      {speed ? (
        <YAxis
          domain={distance ? data.distanceAxis!.speedDomain : [0, 370]}
          ticks={distance ? data.distanceAxis!.speedTicks : [0, 100, 200, 300]}
          allowDataOverflow={distance}
          tick={tickStyle}
          stroke="var(--chart-grid)"
          label={{ value: 'km/h', angle: -90, position: 'insideLeft', ...softTickStyle }}
        />
      ) : (
        <YAxis
          domain={[-105, 105]}
          ticks={PEDAL_TICKS}
          tick={tickStyle}
          stroke="var(--chart-grid)"
          label={<PedalHalvesLabel fontSize={axisFontSize} />}
          tickFormatter={
            distance
              ? (value: number) => (value < 0 ? (value === -100 ? 'ON' : '') : String(value))
              : formatPedalAxis
          }
        />
      )}

      {!speed && <ReferenceLine y={0} stroke="var(--chart-reference)" strokeDasharray="4 4" />}

      {distanceFocusCorners.map((corner) => (
        <ReferenceArea
          key={corner.label}
          x1={corner.start}
          x2={corner.end}
          fill="var(--chart-reference)"
          fillOpacity={0.06}
        />
      ))}

      {progress &&
        data.guides.map((guide) => {
          const showLabel =
            distance && (guide.label === 'T1' || guide.label === 'T3' || distanceSpan < 1000);
          return (
            <ReferenceLine
              key={guide.progress}
              x={guide.progress}
              stroke="var(--chart-grid)"
              strokeDasharray="2 4"
              label={
                showLabel
                  ? {
                      value: guide.label,
                      position: 'insideTopRight',
                      ...softTickStyle,
                      dy: guide.label === 'T3' && distanceSpan > 1000 ? 22 : 0,
                    }
                  : undefined
              }
            />
          );
        })}

      <Tooltip
        content={
          <FigureTooltip
            binaryBrake={distance && !speed}
            unit={speed ? ' km/h' : distance ? '' : '%'}
            absolute={!speed}
            prefix={distance ? 'Distance · ' : progress ? 'Lap progress · ' : 'Sample · '}
            suffix={distance ? ' m' : progress ? '%' : ''}
          />
        }
      />

      {progress ? (
        (speed ? ['speed'] : ['throttle', 'brake']).flatMap((channel) =>
          data.drivers.map((driver) => {
            const id = plotId(driver);
            const isBrake = channel === 'brake';
            const channelSuffix =
              channel === 'throttle'
                ? distance
                  ? 'Throttle (%)'
                  : 'Throttle'
                : distance
                  ? 'Brake on/off'
                  : 'Brake';

            return (
              <Line
                key={`${channel}-${id}`}
                type={distance ? (isBrake ? 'stepAfter' : 'linear') : 'monotone'}
                dataKey={`${channel}_${id}`}
                stroke={plotDriverColour(data, id, theme, colours)}
                strokeDasharray={isBrake ? driver.brakeDash : driver.lineDash}
                strokeWidth={isBrake ? 1.6 : 2}
                dot={false}
                connectNulls={!distance}
                isAnimationActive={false}
                name={speed ? driver.acronym : `${driver.acronym} ${channelSuffix}`}
              />
            );
          }),
        )
      ) : speed ? (
        <Line
          type="monotone"
          dataKey="speed"
          stroke={plotDriverColour(data, data.drivers[0].number, theme, colours)}
          strokeDasharray={data.drivers[0].lineDash}
          strokeWidth={1.8}
          dot={false}
          isAnimationActive={false}
          name="Speed (km/h)"
        />
      ) : (
        (['throttle', 'brake'] as const).map((channel) => {
          const color = channel === 'throttle' ? COLORS.success : COLORS.danger;
          return (
            <Area
              key={channel}
              type="monotone"
              dataKey={channel}
              stroke={color}
              fill={color}
              fillOpacity={0.08}
              strokeWidth={1.5}
              isAnimationActive={false}
              name={channel === 'throttle' ? 'Throttle %' : 'Brake'}
            />
          );
        })
      )}
    </Chart>
  );
}

/** Dashboard adapter: measures this chart's container, including split mode and inline article columns. */
export function ResponsiveTelemetryPlot(props: Omit<Props, 'width'>) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} style={{ width: '100%', minWidth: 0 }}>
      <TelemetryPlot {...props} width={width} />
    </div>
  );
}
