import { chartColorForTheme, COLORS } from '../lib/colors';
import type { ExportChartLegendItem } from '../lib/exportChart';
import type { ComparisonPoint, SpeedPoint } from '../lib/types';
import type { FigureData, FigureDriver, FigureGuide, FigureTheme } from './contract';

export function figurePlotData(
  kind: FigureData['kind'],
  drivers: FigureDriver[],
  samples: SpeedPoint[],
  comparison: ComparisonPoint[],
  guides: FigureGuide[],
): FigureData {
  const axis = comparison.length ? 'progress' : 'sample';
  const channels = kind === 'speed' ? ['speed'] : ['throttle', 'brake'];
  const keys =
    axis === 'progress'
      ? [
          'progress',
          ...channels.flatMap((channel) => drivers.map((driver) => `${channel}_${plotId(driver)}`)),
        ]
      : ['idx', ...channels];

  const source = axis === 'progress' ? comparison : samples;
  const points = source.map((point) =>
    Object.fromEntries(
      keys.map((key) => [
        key,
        (point as unknown as Record<string, number | undefined>)[key] ?? null,
      ]),
    ),
  );

  return {
    kind,
    axis,
    drivers,
    points,
    guides: axis === 'progress' ? guides : [],
  };
}

/** Omits telemetry from a selected lap that OpenF1 marks incomplete (for example, a DNF lap). */
export function omitUnavailableFigureDrivers(
  data: FigureData,
  availableNumbers: ReadonlySet<number>,
): FigureData {
  const channels = data.kind === 'speed' ? ['speed'] : ['throttle', 'brake'];
  const unavailable = data.drivers.filter((driver) => !availableNumbers.has(driver.number));
  if (!unavailable.length) return data;

  return {
    ...data,
    points: data.points.map((point) => {
      const next = { ...point };
      for (const driver of unavailable) {
        for (const channel of channels) {
          const key = data.axis === 'sample' ? channel : `${channel}_${plotId(driver)}`;
          if (key in next) next[key] = null;
        }
      }
      return next;
    }),
  };
}

export const plotId = (driver: FigureDriver) => driver.lap?.id ?? driver.number;

export function plotDriverColour(
  data: FigureData,
  number: number | string,
  theme: FigureTheme,
  colours?: Record<number, string>,
) {
  const explicit = typeof number === 'number' ? colours?.[number] : undefined;
  const fallback =
    data.drivers.find((driver) => plotId(driver) === number)?.teamColour ?? COLORS.driverFallback;
  return explicit ?? chartColorForTheme(fallback, theme);
}

/** Same legend used by the dashboard and the saved renderer; only plotted channels are advertised. */
export function figureLegend(
  data: FigureData,
  theme: FigureTheme = 'light',
  colours?: Record<number, string>,
): ExportChartLegendItem[] {
  if (data.axis === 'sample' && data.kind === 'pedals') {
    return [
      { label: 'Throttle', color: COLORS.success, variant: 'area' },
      { label: 'Brake', color: COLORS.danger, variant: 'area' },
    ];
  }

  return data.drivers.flatMap((driver, index) => {
    if (data.axis === 'sample' && index > 0) return [];
    const id = plotId(driver);
    const color = plotDriverColour(data, id, theme, colours);
    const channels = data.kind === 'speed' ? ['speed'] : ['throttle', 'brake'];

    return channels
      .filter((channel) => {
        const key = data.axis === 'sample' ? channel : `${channel}_${id}`;
        return data.points.some((point) => typeof point[key] === 'number');
      })
      .map((channel) => {
        const pedalSuffix =
          channel === 'throttle' ? 'Throttle' : data.axis === 'distance' ? 'Brake on/off' : 'Brake';
        return {
          label: data.kind === 'speed' ? driver.acronym : `${driver.acronym} ${pedalSuffix}`,
          color,
          strokeDasharray: channel === 'brake' ? driver.brakeDash : driver.lineDash,
        };
      });
  });
}
