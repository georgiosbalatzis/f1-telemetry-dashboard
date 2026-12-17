import type { DashboardData } from '../hooks/useDashboard';
import type { DashboardFilterSnapshot } from '../hooks/useDashboardFilters';
import { createDriverDash } from '../lib/colors';
import { cornerMarks } from '../lib/cornerMarks';
import { copy } from '../copy';
import type { EmbedPanelId, FigureData } from './contract';
import type { FigureDraft } from './EmbedComposer';
import { figurePlotData, omitUnavailableFigureDrivers } from './plotModel';

function hasPlottedValues(plot: FigureData, driverNumber: number, index: number): boolean {
  if (plot.axis === 'sample') {
    if (index > 0) return false;
    return plot.points.some((point) =>
      ['speed', 'throttle', 'brake'].some((key) => typeof point[key] === 'number'),
    );
  }
  const suffix = `_${driverNumber}`;
  return plot.points.some((point) =>
    Object.entries(point).some(
      ([key, value]) =>
        key !== 'progress' && key !== 'idx' && key.endsWith(suffix) && typeof value === 'number',
    ),
  );
}

export function buildComposerDrafts(
  data: DashboardData,
  snapshot: Readonly<DashboardFilterSnapshot>,
  initialPanel: string | null,
): {
  drafts: Partial<Record<EmbedPanelId, FigureDraft>>;
  emptyMessage: string;
} {
  const drafts: Partial<Record<EmbedPanelId, FigureDraft>> = {};
  const scopeResolved = Boolean(
    snapshot.circuit && snapshot.sessionKey != null && snapshot.driverNums.length > 0,
  );
  const lapWindowsMatch =
    data.selectionData.telemetryWindows.length === snapshot.driverNums.length &&
    data.selectionData.telemetryWindows.every(
      (win) =>
        data.selectionData.allLaps[win.driverNumber]?.find(
          (lap) => lap.lap_number === snapshot.lapNum,
        )?.date_start === win.lapStart,
    );
  const pending =
    data.anyLoading ||
    data.driversPending ||
    data.lapsPending ||
    data.telemetryLoading ||
    data.lapsLoading ||
    !lapWindowsMatch ||
    !data.comparisonDrivers.every((driver) => !driver.loading && driver.known);

  if (snapshot.tab === 'telemetry' && scopeResolved && !pending) {
    const driverMap = data.selectionData.driverMap;
    const driverDash = createDriverDash(driverMap);
    const drivers = snapshot.driverNums.map((number) => {
      const driver = driverMap[number];
      return {
        number,
        fullName: driver.full_name,
        acronym: driver.name_acronym,
        teamColour: `#${driver.team_colour}`,
        lineDash: driverDash(number),
        brakeDash: driverDash(number, 'brake'),
      };
    });

    const marks = cornerMarks(
      data.viewModel.comparisonSpeedData,
      snapshot.driverNums[0],
      (n) => `C${n}`,
    );
    const speed = figurePlotData(
      'speed',
      drivers,
      data.viewModel.speedData,
      data.viewModel.comparisonSpeedData,
      marks,
    );
    const pedals = figurePlotData(
      'pedals',
      drivers,
      data.viewModel.speedData,
      data.viewModel.comparisonControlData,
      marks,
    );
    const session =
      data.selectionData.sessionOptions.find((option) => option.v === snapshot.sessionKey)?.l ??
      `Session ${snapshot.sessionKey}`;

    const makeDraft = (plot: FigureData): FigureDraft | undefined => {
      if (plot.points.length < 2) return undefined;
      const completeNumbers = new Set(
        plot.drivers
          .filter((driver) => {
            const lap = data.selectionData.allLaps[driver.number]?.find(
              (item) => item.lap_number === snapshot.lapNum,
            );
            return Boolean(
              lap?.lap_duration &&
              lap.lap_duration > 0 &&
              data.telemetryByDriver[driver.number]?.length,
            );
          })
          .map((driver) => driver.number),
      );
      const publishedPlot = omitUnavailableFigureDrivers(plot, completeNumbers);
      const provenanceDrivers = publishedPlot.drivers.map((driver, index) => {
        const complete =
          completeNumbers.has(driver.number) &&
          hasPlottedValues(publishedPlot, driver.number, index);
        return {
          driverNumber: driver.number,
          status: complete ? ('complete' as const) : ('missing' as const),
          sampleCount: complete ? (data.telemetryByDriver[driver.number]?.length ?? 0) : 0,
        };
      });
      if (!provenanceDrivers.some((driver) => driver.status === 'complete')) return undefined;
      return {
        scope: {
          year: snapshot.year,
          circuit: snapshot.circuit as string,
          sessionKey: snapshot.sessionKey as number,
          driverNums: [...snapshot.driverNums],
          lapNum: snapshot.lapNum,
          tab: 'telemetry',
        },
        context: { grandPrix: `${snapshot.circuit} Grand Prix`, session },
        data: publishedPlot,
        provenance: {
          source: 'OpenF1',
          method: `${plot.kind === 'speed' ? 'Speed' : 'Throttle and brake'} car data plotted on the ${publishedPlot.axis === 'progress' ? 'normalized lap-progress axis' : 'sample axis'}.`,
          guideExplanation: publishedPlot.guides.length
            ? 'Vertical guides identify the slow-corner marks inferred by the telemetry repository from the comparison speed trace.'
            : '',
          partialAcknowledged: false,
          drivers: provenanceDrivers,
        },
      };
    };

    const speedDraft = makeDraft(speed);
    const pedalDraft = makeDraft(pedals);
    if (speedDraft) drafts['telemetry-speed-trace'] = structuredClone(speedDraft);
    if (pedalDraft) drafts['telemetry-throttle-brake'] = structuredClone(pedalDraft);
  }

  const emptyMessage =
    snapshot.tab !== 'telemetry' ||
    (initialPanel && !['telemetry-speed-trace', 'telemetry-throttle-brake'].includes(initialPanel))
      ? copy.embed.unsupported
      : !scopeResolved
        ? copy.embed.missingScope
        : pending
          ? copy.embed.waiting
          : copy.embed.noPlot;

  return { drafts, emptyMessage };
}
