import { Suspense, lazy, useMemo } from 'react';
import type { DashboardData } from '../../hooks/useDashboard';
import type { OpenF1Lap } from '../../api/openf1';
import type { Tab } from '../../lib/types';
import { TAB_LABELS } from '../../lib/tabLabels';
import { ErrorBoundary } from './ErrorBoundary';
import { DashboardHeader } from './DashboardHeader';
import { SignalBand } from './SignalBand';
import { CardBar } from './CardBar';
import { NextViews } from './NextViews';
import { LapStrip } from './LapStrip';
import { TabLeadContext } from '../../lib/tabLeadContext';
import { safetyCarLaps } from '../../lib/lapStripUtils';
import { buildGapCards } from '../../lib/gapCardData';
import { buildHeadline } from '../../lib/headlines';
import { SiteFooter } from './SiteFooter';
import { pickNextMeeting } from '../../lib/nextMeeting';
import { copy } from '../../copy';
import { DashboardSelectors } from './DashboardSelectors';
import { DashboardTabs } from './DashboardTabs';
import { DriverSelector } from './DriverSelector';
import { ChartSkeleton, Err } from '../ui/shared';
import { FIRST_SEASON_YEAR } from '../../lib/utils';

const TelemetryTab = lazy(() =>
  import('../tabs/TelemetryTab').then((m) => ({ default: m.TelemetryTab })),
);
const TrackMapTab = lazy(() =>
  import('../tabs/TrackMapTab').then((m) => ({ default: m.TrackMapTab })),
);
const StrategyTab = lazy(() =>
  import('../tabs/StrategyTab').then((m) => ({ default: m.StrategyTab })),
);
const EnergyTab = lazy(() => import('../tabs/EnergyTab').then((m) => ({ default: m.EnergyTab })));
const RadioTab = lazy(() => import('../tabs/RadioTab').then((m) => ({ default: m.RadioTab })));
const IncidentsTab = lazy(() =>
  import('../tabs/IncidentsTab').then((m) => ({ default: m.IncidentsTab })),
);
const WeatherTab = lazy(() =>
  import('../tabs/WeatherTab').then((m) => ({ default: m.WeatherTab })),
);
const PositionsTab = lazy(() =>
  import('../tabs/PositionsTab').then((m) => ({ default: m.PositionsTab })),
);
const IntervalsTab = lazy(() =>
  import('../tabs/IntervalsTab').then((m) => ({ default: m.IntervalsTab })),
);
const BroadcastTab = lazy(() =>
  import('../tabs/BroadcastTab').then((m) => ({ default: m.BroadcastTab })),
);

function TabLoadingPlaceholder({
  label,
  skeletonClassName = 'h-32',
}: {
  label: string;
  skeletonClassName?: string;
}) {
  return (
    <div className="dashboard-panel p-6 text-sm text-[color:var(--text-muted)] sm:p-8">
      <ChartSkeleton label={label} className={skeletonClassName} />
    </div>
  );
}

type DashboardShellProps = {
  data: DashboardData;
  splitMode: boolean;
  embedMode: boolean;
  themeMode: 'dark' | 'light';
  presetName: string;
  presetNames: string[];
  feedback: string | null;
  embedTitle: string;
  openDashboardUrl: string;
  onPresetNameChange: (name: string) => void;
  onSavePreset: () => void;
  onShareTab: (tab: Tab) => Promise<void>;
  onEmbedTab: (tab: Tab) => void;
  onEmbedPanel: (panelId: string) => void;
  onPrint: () => void;
  onToggleSplit: () => void;
  onToggleTheme: () => void;
  onBack: () => void;
};

export function DashboardShell({
  data,
  splitMode,
  embedMode,
  themeMode,
  presetName,
  presetNames,
  feedback,
  embedTitle,
  openDashboardUrl,
  onPresetNameChange,
  onSavePreset,
  onShareTab,
  onEmbedTab,
  onEmbedPanel,
  onPrint,
  onToggleSplit,
  onToggleTheme,
  onBack,
}: DashboardShellProps) {
  const {
    filters,
    meetings,
    sessions,
    drivers,
    stints,
    pits,
    weather,
    raceControl,
    teamRadio,
    positions,
    intervals,
    primaryTelemetry,
    comparisonDrivers,
    selectionData,
    viewModel,
    locationByDriver,
    anyLoading,
    lapsLoading,
    locationLoading,
    telemetryLoading,
    totalLaps,
    canStepBackward,
    canStepForward,
    stepLap,
    driversPending,
    lapsPending,
    expectsDrivers,
  } = data;

  const contentLayoutClass = splitMode ? 'analysis-content analysis-split' : 'analysis-content';
  const pageShellClass = embedMode ? 'page-shell page-shell-embed' : 'page-shell';
  const tabBoundaryResetKey = `${filters.tab}:${filters.sessionKey ?? 'none'}:${filters.lapNum}:${filters.driverNums.join(',')}`;

  const failedEmbedDrivers = embedMode
    ? comparisonDrivers.filter((driver) => driver.status !== 'Loaded' && !driver.loading)
    : [];
  const loadedEmbedDrivers = comparisonDrivers.filter(
    (driver) => driver.status === 'Loaded',
  ).length;
  const hideFailedEmbedContent =
    failedEmbedDrivers.length > 0 &&
    loadedEmbedDrivers === 0 &&
    !comparisonDrivers.some((driver) => driver.loading);
  const embedRetries = [
    ...new Set(failedEmbedDrivers.flatMap((driver) => (driver.retry ? [driver.retry] : []))),
  ];

  const gapCards = useMemo(
    () => buildGapCards(viewModel.lapSummaries, viewModel.sectorRows, viewModel.cornerSplits),
    [viewModel.cornerSplits, viewModel.lapSummaries, viewModel.sectorRows],
  );
  const headline = useMemo(
    () =>
      buildHeadline(filters.tab, {
        lapNum: filters.lapNum,
        driverNums: filters.driverNums,
        nameOf: (driverNumber) =>
          selectionData.driverMap[driverNumber]?.last_name ||
          selectionData.driverMap[driverNumber]?.name_acronym ||
          `#${driverNumber}`,
        summaries: viewModel.lapSummaries,
        gapCards,
        stintsByDriver: viewModel.stintsByDriver,
        positions: positions.data,
      }),
    [
      filters.driverNums,
      filters.lapNum,
      filters.tab,
      gapCards,
      positions.data,
      selectionData.driverMap,
      viewModel.lapSummaries,
      viewModel.stintsByDriver,
    ],
  );

  const tabLead = useMemo(
    () =>
      embedMode
        ? { kicker: '', cardBar: null, headline }
        : {
            kicker: [
              TAB_LABELS[filters.tab],
              LAP_TABS.includes(filters.tab) && copy.scope.lapOption(filters.lapNum),
            ]
              .filter(Boolean)
              .join(' · '),
            cardBar: (
              <CardBar
                tabLabel={TAB_LABELS[filters.tab]}
                onShare={() => void onShareTab(filters.tab)}
                onEmbed={() => void onEmbedTab(filters.tab)}
              />
            ),
            headline,
          },
    [embedMode, filters.lapNum, filters.tab, headline, onEmbedTab, onShareTab],
  );

  const stripDriver = filters.driverNums[0];
  const stripLaps = selectionData.allLaps[stripDriver];
  const stripSafetyCar = useMemo(
    () => safetyCarLaps(raceControl.data, totalLaps ?? 0),
    [raceControl.data, totalLaps],
  );

  const nextMeeting = useMemo(() => pickNextMeeting(meetings.data), [meetings.data]);

  const header = (
    <DashboardHeader
      presetName={presetName}
      presetNames={presetNames}
      splitMode={splitMode}
      embedMode={embedMode}
      themeMode={themeMode}
      openDashboardUrl={openDashboardUrl}
      heroSubtitle={`${embedTitle} · ${copy.hero.lap(filters.lapNum, totalLaps ?? 0)}`}
      nextMeeting={nextMeeting}
      onPresetNameChange={onPresetNameChange}
      onSavePreset={onSavePreset}
      onPrint={onPrint}
      onToggleSplit={onToggleSplit}
      onToggleTheme={onToggleTheme}
      onBack={onBack}
    />
  );

  return (
    <div
      className={['dashboard-app', embedMode ? 'embed-mode' : 'min-h-dvh']
        .filter(Boolean)
        .join(' ')}
    >
      {!embedMode && (
        <a href="#main-content" className="skip-link">
          {copy.skipToContent}
        </a>
      )}
      {!embedMode && header}
      {!embedMode && (
        <SignalBand
          loading={anyLoading}
          feedback={feedback}
          lapNum={filters.lapNum}
          totalLaps={totalLaps}
          drivers={comparisonDrivers}
          expectDrivers={expectsDrivers}
          lapsPending={lapsPending}
        />
      )}
      <div className={pageShellClass}>
        {embedMode && header}

        <main id="main-content" tabIndex={-1}>
          {!embedMode && (
            <>
              <DashboardSelectors
                year={filters.year}
                circuit={filters.circuit}
                sessionKey={filters.sessionKey}
                lapNum={filters.lapNum}
                totalLaps={totalLaps}
                yearOptions={YEAR_OPTIONS}
                circuitOptions={selectionData.circuitOptions}
                sessionOptions={selectionData.sessionOptions}
                lapOptions={selectionData.lapOptions}
                meetingsLoading={meetings.loading}
                sessionsLoading={sessions.loading}
                lapsLoading={lapsLoading}
                canStepBackward={canStepBackward}
                canStepForward={canStepForward}
                onYearChange={filters.handleYearChange}
                onCircuitChange={filters.handleCircuitChange}
                onSessionChange={filters.handleSessionChange}
                onLapChange={filters.setLapNum}
                onStepLap={stepLap}
              >
                <DriverSelector
                  drivers={selectionData.driverList}
                  selectedDrivers={filters.driverNums}
                  pending={driversPending}
                  onToggle={filters.toggleDriver}
                />
              </DashboardSelectors>

              {meetings.error && (
                <Err
                  msg={`Failed to load calendar: ${meetings.error}`}
                  onAction={meetings.refetch}
                />
              )}
              {sessions.error && (
                <Err
                  msg={`Failed to load sessions: ${sessions.error}`}
                  onAction={sessions.refetch}
                />
              )}
              {drivers.error && (
                <Err msg={`Failed to load drivers: ${drivers.error}`} onAction={drivers.refetch} />
              )}

              <LapStrip
                driverName={selectionData.driverMap[stripDriver]?.name_acronym || `#${stripDriver}`}
                laps={stripLaps ?? NO_LAPS}
                safetyCar={stripSafetyCar}
                lapNum={filters.lapNum}
                onSelect={filters.setLapNum}
                pending={lapsPending}
              />

              <DashboardTabs activeTab={filters.tab} onChange={filters.setTab} />
            </>
          )}
          <ErrorBoundary label={TAB_LABELS[filters.tab]} resetKey={tabBoundaryResetKey}>
            {failedEmbedDrivers.length > 0 && (
              <Err
                msg={primaryTelemetry?.error || ''}
                title={loadedEmbedDrivers > 0 ? copy.errors.partialTitle : copy.errors.title}
                details={copy.errors.comparison(
                  loadedEmbedDrivers,
                  comparisonDrivers.length,
                  failedEmbedDrivers.map((driver) => driver.name).join(', '),
                )}
                onAction={
                  embedRetries.length ? () => embedRetries.forEach((retry) => retry()) : undefined
                }
              />
            )}
            <TabLeadContext.Provider value={tabLead}>
              {!hideFailedEmbedContent && (
                <div
                  id="analysis-content"
                  aria-label={TAB_LABELS[filters.tab]}
                  className={contentLayoutClass}
                >
                  {filters.tab === 'telemetry' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder
                          label={copy.loading.view(TAB_LABELS.telemetry)}
                          skeletonClassName="h-[240px] sm:h-[380px]"
                        />
                      }
                    >
                      <TelemetryTab
                        sessionKey={filters.sessionKey}
                        year={filters.year}
                        circuit={filters.circuit}
                        lapNum={filters.lapNum}
                        lapsLoading={lapsLoading}
                        sectorRows={viewModel.sectorRows}
                        telemetryLoading={telemetryLoading}
                        telemetryError={embedMode ? null : primaryTelemetry?.error || null}
                        telemetryPoints={primaryTelemetry?.data?.length || 0}
                        speedData={viewModel.speedData}
                        comparisonSpeedData={viewModel.comparisonSpeedData}
                        comparisonControlData={viewModel.comparisonControlData}
                        lapTimeData={viewModel.lapTimeData}
                        lapDeltaData={viewModel.lapDeltaData}
                        lapSummaries={viewModel.lapSummaries}
                        gapCards={gapCards}
                        locationByDriver={locationByDriver}
                        locationLoading={locationLoading}
                        sessionTitle={embedTitle}
                        embedMode={embedMode}
                        onEmbedPanel={onEmbedPanel}
                        onOpenTrackMap={() => filters.setTab('trackmap')}
                        onTelemetryRetry={primaryTelemetry?.refetch}
                      />
                    </Suspense>
                  )}

                  {filters.tab === 'tires' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder label={copy.loading.view(TAB_LABELS.tires)} />
                      }
                    >
                      <StrategyTab
                        lapNum={filters.lapNum}
                        stintsLoading={stints.loading}
                        stintsByDriver={viewModel.stintsByDriver}
                        pitsLoading={pits.loading}
                        filteredPits={viewModel.filteredPits}
                        embedMode={embedMode}
                        onEmbedPanel={onEmbedPanel}
                      />
                    </Suspense>
                  )}

                  {filters.tab === 'energy' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder label={copy.loading.view(TAB_LABELS.energy)} />
                      }
                    >
                      <EnergyTab
                        lapNum={filters.lapNum}
                        speedData={viewModel.speedData}
                        comparisonEnergyData={viewModel.comparisonEnergyData}
                        lapSummaries={viewModel.lapSummaries}
                        telemetryLoading={telemetryLoading}
                        embedMode={embedMode}
                        onEmbedPanel={onEmbedPanel}
                      />
                    </Suspense>
                  )}

                  {filters.tab === 'radio' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder label={copy.loading.view(TAB_LABELS.radio)} />
                      }
                    >
                      <RadioTab
                        loading={teamRadio.loading}
                        error={teamRadio.error}
                        messages={viewModel.filteredRadio}
                        onRetry={teamRadio.refetch}
                      />
                    </Suspense>
                  )}

                  {filters.tab === 'incidents' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder label={copy.loading.view(TAB_LABELS.incidents)} />
                      }
                    >
                      <IncidentsTab
                        loading={raceControl.loading}
                        error={raceControl.error}
                        messages={viewModel.raceControlMessages}
                        onRetry={raceControl.refetch}
                      />
                    </Suspense>
                  )}

                  {filters.tab === 'weather' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder label={copy.loading.view(TAB_LABELS.weather)} />
                      }
                    >
                      <WeatherTab
                        loading={weather.loading}
                        error={weather.error}
                        latestWeather={viewModel.latestWeather}
                        sampleCount={weather.data?.length || 0}
                        weatherTrend={viewModel.weatherTrend}
                        embedMode={embedMode}
                        onEmbedPanel={onEmbedPanel}
                        onRetry={weather.refetch}
                      />
                    </Suspense>
                  )}

                  {filters.tab === 'trackmap' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder
                          label={copy.loading.view(TAB_LABELS.trackmap)}
                          skeletonClassName="h-[260px] sm:h-[360px]"
                        />
                      }
                    >
                      <TrackMapTab
                        lapNum={filters.lapNum}
                        locationByDriver={locationByDriver}
                        locationLoading={locationLoading}
                        embedMode={embedMode}
                        onEmbedPanel={onEmbedPanel}
                      />
                    </Suspense>
                  )}

                  {filters.tab === 'positions' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder label={copy.loading.view(TAB_LABELS.positions)} />
                      }
                    >
                      <PositionsTab
                        positions={positions.data}
                        positionsLoading={positions.loading}
                        embedMode={embedMode}
                        onEmbedPanel={onEmbedPanel}
                      />
                    </Suspense>
                  )}

                  {filters.tab === 'intervals' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder label={copy.loading.view(TAB_LABELS.intervals)} />
                      }
                    >
                      <IntervalsTab
                        intervals={intervals.data}
                        intervalsLoading={intervals.loading}
                        embedMode={embedMode}
                        onEmbedPanel={onEmbedPanel}
                      />
                    </Suspense>
                  )}

                  {filters.tab === 'broadcast' && (
                    <Suspense
                      fallback={
                        <TabLoadingPlaceholder label={copy.loading.view(TAB_LABELS.broadcast)} />
                      }
                    >
                      <BroadcastTab
                        lapNum={filters.lapNum}
                        lapsLoading={lapsLoading}
                        sectorRows={viewModel.sectorRows}
                        lapSummaries={viewModel.lapSummaries}
                        gapCards={gapCards}
                        sessionTitle={embedTitle}
                        embedMode={embedMode}
                        onEmbedPanel={onEmbedPanel}
                      />
                    </Suspense>
                  )}
                </div>
              )}
            </TabLeadContext.Provider>
          </ErrorBoundary>
          {!embedMode && <NextViews activeTab={filters.tab} onChange={filters.setTab} />}
        </main>
      </div>
      {!embedMode && <SiteFooter />}
    </div>
  );
}

const NO_LAPS: OpenF1Lap[] = [];
const LAP_TABS: Tab[] = ['telemetry', 'energy', 'trackmap', 'broadcast'];
const YEAR_OPTIONS = Array.from(
  { length: new Date().getFullYear() - FIRST_SEASON_YEAR + 1 },
  (_, index) => FIRST_SEASON_YEAR + index,
);
