import { useMemo, memo } from 'react';
import type { OpenF1Pit, OpenF1Stint } from '../../api/openf1';
import { COLORS, teamColor } from '../../lib/colors';
import { useDriverContext } from '../../contexts/useDriverContext';
import {
  PanelSelection,
  CardGridSkeleton,
  EmbedPanelButton,
  NoData,
  Panel,
  TableSkeleton,
} from '../ui/shared';

const COMPOUND_COLORS: Record<string, string> = COLORS.compound;

type Props = {
  lapNum: number;
  stintsLoading: boolean;
  stintsByDriver: Record<number, OpenF1Stint[]>;
  pitsLoading: boolean;
  filteredPits: OpenF1Pit[];
  embedMode?: boolean;
  onEmbedPanel?: (panelId: string) => void;
};

type StrategyRow = {
  driverNumber: number;
  acronym: string;
  teamColor: string;
  stintCount: number;
  segments: Array<{
    key: string;
    width: number;
    color: string;
    compound: string;
    title: string;
    rangeLabel: string;
  }>;
};

type TyreLifeCard = {
  driverNumber: number;
  acronym: string;
  teamColor: string;
  compound: string;
  compoundColor: string;
  remaining: number;
  stintAge: number;
  stopEstimate: number;
};

type PitStopCard = {
  key: string;
  acronym: string;
  teamColor: string;
  stopDuration: string;
  pitLaneDuration: string;
  lapNumber: number;
};

function stintCountLabel(count: number) {
  return `${count} stint${count > 1 ? 's' : ''}`;
}

export const StrategyTab = memo(function StrategyTab({
  lapNum,
  stintsLoading,
  stintsByDriver,
  pitsLoading,
  filteredPits,
  embedMode = false,
  onEmbedPanel,
}: Props) {
  const { driverNums, driverMap } = useDriverContext();
  const fallbackDriverNums = useMemo(
    () => Object.keys(stintsByDriver).map(Number),
    [stintsByDriver],
  );
  const strategyDriverNums = useMemo(
    () => (driverNums.length > 0 ? driverNums : fallbackDriverNums.slice(0, 6)),
    [driverNums, fallbackDriverNums],
  );
  const tyreLifeDriverNums = useMemo(
    () => (driverNums.length > 0 ? driverNums : fallbackDriverNums.slice(0, 4)),
    [driverNums, fallbackDriverNums],
  );
  const strategyRows = useMemo<StrategyRow[]>(
    () =>
      strategyDriverNums
        .map((driverNumber) => {
          const driver = driverMap[driverNumber];
          const driverStints = stintsByDriver[driverNumber];
          if (!driver || !driverStints?.length) return null;

          const maxLap = Math.max(...driverStints.map((stint) => stint.lap_end || 0), 1);
          return {
            driverNumber,
            acronym: driver.name_acronym,
            teamColor: teamColor(driver.team_colour),
            stintCount: driverStints.length,
            segments: driverStints.map((stint, index) => {
              const compound = (stint.compound || 'UNKNOWN').toUpperCase();
              const color = COMPOUND_COLORS[compound] || COMPOUND_COLORS.UNKNOWN;
              return {
                key: `${driverNumber}-${index}`,
                width: Math.max(3, ((stint.lap_end - stint.lap_start + 1) / maxLap) * 100),
                color,
                compound,
                title: `${compound}: Lap ${stint.lap_start}-${stint.lap_end}`,
                rangeLabel: `${stint.lap_start}–${stint.lap_end}`,
              };
            }),
          };
        })
        .filter((row): row is StrategyRow => row != null),
    [driverMap, strategyDriverNums, stintsByDriver],
  );
  const tyreLifeCards = useMemo<TyreLifeCard[]>(
    () =>
      tyreLifeDriverNums
        .map((driverNumber) => {
          const driver = driverMap[driverNumber];
          const activeStint = stintsByDriver[driverNumber]?.find(
            (stint) => lapNum >= stint.lap_start && lapNum <= stint.lap_end,
          );
          if (!driver || !activeStint) return null;

          const compound = (activeStint.compound || 'UNKNOWN').toUpperCase();
          return {
            driverNumber,
            acronym: driver.name_acronym,
            teamColor: teamColor(driver.team_colour),
            compound,
            compoundColor: COMPOUND_COLORS[compound] || COMPOUND_COLORS.UNKNOWN,
            remaining: Math.max(0, activeStint.lap_end - lapNum),
            stintAge: lapNum - activeStint.lap_start + 1,
            stopEstimate: activeStint.lap_end,
          };
        })
        .filter((card): card is TyreLifeCard => card != null),
    [driverMap, lapNum, stintsByDriver, tyreLifeDriverNums],
  );
  const pitStopCards = useMemo<PitStopCard[]>(
    () =>
      filteredPits.map((pit, index) => {
        const driver = driverMap[pit.driver_number];
        const pitTeamColor = teamColor(driver?.team_colour);
        return {
          key: `${pit.driver_number}-${pit.lap_number}-${pit.date}-${index}`,
          acronym: driver?.name_acronym || `#${pit.driver_number}`,
          teamColor: pitTeamColor,
          stopDuration: pit.stop_duration?.toFixed(1) || '—',
          pitLaneDuration: pit.pit_duration?.toFixed(1) || '—',
          lapNumber: pit.lap_number,
        };
      }),
    [driverMap, filteredPits],
  );

  return (
    <PanelSelection embedMode={embedMode}>
      <Panel
        lead
        title="Στρατηγική Ελαστικών"
        sub={`Χάρτης stints έως τον γύρο ${lapNum}`}
        panelId="strategy-tyre-strategy"
        headerRight={
          !embedMode && onEmbedPanel ? (
            <EmbedPanelButton onClick={() => onEmbedPanel('strategy-tyre-strategy')} />
          ) : undefined
        }
      >
        {stintsLoading ? (
          <TableSkeleton rows={6} label="Φόρτωση δεδομένων stint…" />
        ) : strategyRows.length > 0 ? (
          <div className="space-y-3">
            {strategyRows.map((row) => (
              <div
                key={row.driverNumber}
                className="grid gap-2 sm:grid-cols-[64px_1fr_56px] sm:items-center sm:gap-4"
              >
                <div className="flex items-baseline gap-3 sm:block sm:text-right">
                  <span className="standing-driver text-xs font-bold tracking-[0.04em] sm:justify-end">
                    <i className="driver-marker" style={{ background: row.teamColor }} />
                    {row.acronym}
                  </span>
                  <span className="stint-count sm:hidden">{stintCountLabel(row.stintCount)}</span>
                </div>
                <div className="stint-map">
                  {row.segments.map((segment) => (
                    <div
                      key={segment.key}
                      className="stint-segment"
                      style={{ width: `${segment.width}%` }}
                    >
                      <div
                        className="stint-bar"
                        style={{ borderTopColor: segment.color }}
                        title={segment.title}
                      >
                        <span className="sm:hidden">{segment.compound.charAt(0)}</span>
                        <span className="hidden sm:inline">
                          {segment.compound} · {segment.rangeLabel}
                        </span>
                      </div>
                      <span className="stint-range">L{segment.rangeLabel}</span>
                    </div>
                  ))}
                </div>
                <div className="stint-count hidden text-right sm:block">
                  {stintCountLabel(row.stintCount)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <NoData msg="Δεν υπάρχουν δεδομένα stint για αυτή τη συνεδρία. Συνήθως είναι διαθέσιμα σε αγώνες και sprint." />
        )}
      </Panel>

      <Panel title="Τρέχον Stint" sub="Εικόνα του τρέχοντος stint στον επιλεγμένο γύρο">
        {stintsLoading ? (
          <CardGridSkeleton count={4} label="Φόρτωση δεδομένων stint…" />
        ) : tyreLifeCards.length > 0 ? (
          <div className="strategy-rows">
            {tyreLifeCards.map((card) => (
              <div key={card.driverNumber} className="strategy-row">
                <strong className="standing-driver">
                  <i className="driver-marker" style={{ background: card.teamColor }} />
                  {card.acronym}
                </strong>
                <span style={{ color: card.compoundColor }}>
                  <small>Γόμα</small>
                  {card.compound}
                </span>
                <span>
                  <small>Ηλικία stint · γύροι</small>
                  {card.stintAge}
                </span>
                <span>
                  <small>Υπόλοιποι γύροι</small>
                  {card.remaining}
                </span>
                <span>
                  <small>Τέλος stint</small>L{card.stopEstimate}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <NoData msg="Δεν υπάρχει ενεργό stint για αυτόν τον γύρο." />
        )}
      </Panel>

      <Panel title="Pit Stops" sub="Ταξινόμηση κατά χρόνο στάσης">
        {pitsLoading ? (
          <CardGridSkeleton count={4} label="Φόρτωση pit stops…" />
        ) : pitStopCards.length > 0 ? (
          <div className="strategy-rows">
            {pitStopCards.map((card) => (
              <div key={card.key} className="strategy-row">
                <strong className="standing-driver">
                  <i className="driver-marker" style={{ background: card.teamColor }} />
                  {card.acronym}
                </strong>
                <span>
                  <small>Γύρος</small>L{card.lapNumber}
                </span>
                <span>
                  <small>Στάση</small>
                  {card.stopDuration}s
                </span>
                <span>
                  <small>Pit lane</small>
                  {card.pitLaneDuration}s
                </span>
              </div>
            ))}
          </div>
        ) : (
          <NoData msg="Δεν υπάρχουν δεδομένα pit stop για αυτή τη συνεδρία." />
        )}
      </Panel>
    </PanelSelection>
  );
});
