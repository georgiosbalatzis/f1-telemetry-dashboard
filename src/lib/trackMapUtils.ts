import type { OpenF1Driver, OpenF1Location } from '../api/openf1';
import { teamColor } from './colors';
import { stretchPolylines, stretchWinners } from './trackDominance';

/** SVG canvas dimensions for the track map. Chosen to preserve OpenF1 GPS coordinate aspect ratio. */
export const MAP_W = 600;
export const MAP_H = 380;
export const PADDING = 20;

export type SvgPoint = { nx: number; ny: number };

export function subsample<T>(arr: T[], max: number): T[] {
  if (arr.length <= max) return arr;
  const step = Math.ceil(arr.length / max);
  return arr.filter((_, i) => i % step === 0);
}

/**
 * Builds a GPS-to-SVG projection for the selected lap paths: it bounds all raw
 * OpenF1 x/y samples, scales them into the padded SVG viewport, centers the
 * fitted track, and flips the Y axis so the circuit renders in screen space.
 */
export function buildTransform(
  rawPoints: { x: number; y: number }[],
): ((p: { x: number; y: number }) => SvgPoint) | null {
  if (rawPoints.length === 0) return null;
  const xs = rawPoints.map((p) => p.x);
  const ys = rawPoints.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const rangeX = maxX - minX || 1;
  const rangeY = maxY - minY || 1;
  const scale = Math.min((MAP_W - PADDING * 2) / rangeX, (MAP_H - PADDING * 2) / rangeY);
  const offsetX = PADDING + (MAP_W - PADDING * 2 - rangeX * scale) / 2;
  const offsetY = PADDING + (MAP_H - PADDING * 2 - rangeY * scale) / 2;
  return (p: { x: number; y: number }) => ({
    nx: offsetX + (p.x - minX) * scale,
    ny: MAP_H - (offsetY + (p.y - minY) * scale), // flip Y axis
  });
}

export function toPolyline(pts: SvgPoint[]): string {
  return pts.map((p) => `${p.nx.toFixed(1)},${p.ny.toFixed(1)}`).join(' ');
}

export type MapBox = { x: number; y: number; w: number; h: number };

/** Crops the drawing to the projected track plus a margin, so portrait circuits are not boxed into the landscape canvas. */
export function fitBox(pts: SvgPoint[], margin: number): MapBox {
  if (pts.length === 0) return { x: 0, y: 0, w: MAP_W, h: MAP_H };
  const xs = pts.map((p) => p.nx);
  const ys = pts.map((p) => p.ny);
  const x = Math.min(...xs) - margin;
  const y = Math.min(...ys) - margin;
  return { x, y, w: Math.max(...xs) + margin - x, h: Math.max(...ys) + margin - y };
}

export type TrackDriverMarker = { nx: number; ny: number; label: string };

export type TrackScene = {
  trackPolyline: string;
  refPts: SvgPoint[];
  driverPaths: Partial<Record<number, string>>;
  driverMarkers: Partial<Record<number, TrackDriverMarker>>;
  startPt: SvgPoint | null;
  activeDrivers: number[];
  box: MapBox;
  winners: (number | null)[];
  stretches: string[];
  stretchCounts: number[];
};

export function buildTrackScene(
  driverNums: number[],
  driverMap: Record<number, OpenF1Driver>,
  locationByDriver: Record<number, OpenF1Location[] | null>,
  options: { boxMargin: number; allMax?: number; refMax?: number; driverMax?: number },
): TrackScene {
  const { boxMargin, allMax = 300, refMax = 500, driverMax = 400 } = options;
  const allRaw = driverNums
    .flatMap((n) => subsample(locationByDriver[n] ?? [], allMax))
    .map((p) => ({ x: p.x, y: p.y }));
  const transform = buildTransform(allRaw);
  if (!transform) {
    return {
      trackPolyline: '',
      refPts: [],
      driverPaths: {},
      driverMarkers: {},
      startPt: null,
      activeDrivers: [],
      box: fitBox([], 0),
      winners: [],
      stretches: [],
      stretchCounts: [],
    };
  }

  const refDriver = [...driverNums].sort(
    (a, b) => (locationByDriver[b] ?? []).length - (locationByDriver[a] ?? []).length,
  )[0];
  const refPts = subsample(locationByDriver[refDriver] ?? [], refMax).map((p) =>
    transform({ x: p.x, y: p.y }),
  );
  const driverPaths: Partial<Record<number, string>> = {};
  const driverMarkers: Partial<Record<number, TrackDriverMarker>> = {};
  const activeDrivers: number[] = [];

  for (const n of driverNums) {
    const rawPoints = locationByDriver[n] ?? [];
    const pts = subsample(rawPoints, driverMax).map((p) => transform({ x: p.x, y: p.y }));
    if (pts.length > 1) {
      driverPaths[n] = toPolyline(pts);
      activeDrivers.push(n);
    }
    const last = rawPoints[rawPoints.length - 1];
    if (last) {
      driverMarkers[n] = {
        ...transform({ x: last.x, y: last.y }),
        label: driverMap[n]?.name_acronym?.slice(0, 3) ?? '?',
      };
    }
  }

  const winners = stretchWinners(
    Object.fromEntries(activeDrivers.map((n) => [n, locationByDriver[n] ?? []])),
  );
  const stretches = stretchPolylines(refPts);
  const stretchCounts = activeDrivers.map((n) => winners.filter((w) => w === n).length);

  return {
    trackPolyline: toPolyline(refPts),
    refPts,
    driverPaths,
    driverMarkers,
    startPt: refPts[0] ?? null,
    activeDrivers,
    box: fitBox(allRaw.map(transform), boxMargin),
    winners,
    stretches,
    stretchCounts,
  };
}

/** Dark-panel team colours; lightens a teammate who shares an earlier selected driver's colour. */
export function darkTrackColours(
  driverNums: number[],
  driverMap: Record<number, OpenF1Driver>,
): (driverNumber: number) => string {
  const seen: string[] = [];
  const colours: Record<number, string> = {};
  for (const n of driverNums) {
    const base = teamColor(driverMap[n]?.team_colour);
    colours[n] = seen.includes(base) ? `color-mix(in srgb, ${base} 45%, white)` : base;
    seen.push(base);
  }
  return (n) => colours[n] ?? 'var(--color-driver-fallback)';
}
