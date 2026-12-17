import { useCallback, useMemo } from 'react';
import type {
  OpenF1CarData,
  OpenF1Driver,
  OpenF1Lap,
  OpenF1Pit,
  OpenF1RaceControl,
  OpenF1Stint,
  OpenF1TeamRadio,
  OpenF1Weather,
} from '../api/openf1';
import type {
  ComparisonPoint,
  DriverLapSummary,
  SectorRow,
  SpeedPoint,
  Tab,
  WeatherTrendPoint,
} from '../lib/types';
import { copy } from '../copy';
import { computeCornerSplits, type CornerSplits } from '../lib/cornerSplits';

type Params = {
  activeTab: Tab;
  allLaps: Record<number, OpenF1Lap[]>;
  driverMap: Record<number, OpenF1Driver>;
  driverNums: number[];
  lapNum: number;
  lapOptions: number[];
  stints: OpenF1Stint[] | null;
  pits: OpenF1Pit[] | null;
  weather: OpenF1Weather[] | null;
  raceControl: OpenF1RaceControl[] | null;
  teamRadio: OpenF1TeamRadio[] | null;
  telemetryByDriver: Record<number, OpenF1CarData[] | null>;
};

// 120 samples gives sub-1% lap-progress resolution while keeping Recharts payloads small.
const NORMALIZED_TELEMETRY_POINTS = 120;

/**
 * Samples each selected driver's telemetry at evenly spaced lap-progress percentages.
 * OpenF1 car-data arrays can have different sample counts per driver/lap, so each
 * progress bucket maps to the nearest index in that driver's own telemetry series.
 * @internal exported for unit tests only
 */
export function buildNormalizedComparisonData(
  driverNums: number[],
  telemetryByDriver: Record<number, OpenF1CarData[] | null>,
  assignSample: (
    point: ComparisonPoint,
    driverNumber: number,
    sample: OpenF1CarData | undefined,
  ) => void,
) {
  const activeDrivers = driverNums.filter(
    (driverNumber) => (telemetryByDriver[driverNumber] || []).length > 0,
  );
  // Keep a surviving driver's trace when a multi-driver request is partial.
  if (driverNums.length < 2 || !activeDrivers.length) return [];

  return Array.from({ length: NORMALIZED_TELEMETRY_POINTS }, (_, index) => {
    const progress = Math.round((index / (NORMALIZED_TELEMETRY_POINTS - 1)) * 100);
    const point: ComparisonPoint = { progress };

    activeDrivers.forEach((driverNumber) => {
      const telemetry = telemetryByDriver[driverNumber] || [];
      const sampleIndex = Math.min(
        telemetry.length - 1,
        Math.round((index / (NORMALIZED_TELEMETRY_POINTS - 1)) * (telemetry.length - 1)),
      );
      assignSample(point, driverNumber, telemetry[sampleIndex]);
    });

    return point;
  });
}

/**
 * One pass over a lap's car data: fastest speed, average throttle and brake, peak rpm and gear, and the share of samples
 * with DRS open (value >= 10). All null without samples.
 * @internal exported for unit tests only
 */
export function summarizeTelemetry(telemetry: OpenF1CarData[]) {
  if (telemetry.length === 0) {
    return {
      topSpeed: null,
      avgThrottle: null,
      avgBrake: null,
      peakRpm: null,
      peakGear: null,
      drsOpenPct: null,
    };
  }
  let topSpeed = -Infinity;
  let peakRpm = -Infinity;
  let peakGear = -Infinity;
  let throttle = 0;
  let brake = 0;
  let drsOpen = 0;
  for (const entry of telemetry) {
    if (entry.speed > topSpeed) topSpeed = entry.speed;
    if (entry.rpm > peakRpm) peakRpm = entry.rpm;
    if (entry.n_gear > peakGear) peakGear = entry.n_gear;
    throttle += entry.throttle;
    brake += entry.brake;
    if (entry.drs >= 10) drsOpen += 1;
  }
  return {
    topSpeed,
    avgThrottle: throttle / telemetry.length,
    avgBrake: brake / telemetry.length,
    peakRpm,
    peakGear,
    drsOpenPct: Math.round((drsOpen / telemetry.length) * 100),
  };
}

export function useDashboardViewModel({
  activeTab,
  allLaps,
  driverMap,
  driverNums,
  lapNum,
  lapOptions,
  stints,
  pits,
  weather,
  raceControl,
  teamRadio,
  telemetryByDriver,
}: Params) {
  const primaryTelemetry = telemetryByDriver[driverNums[0]] || null;
  const speedData = useMemo<SpeedPoint[]>(() => {
    if (activeTab !== 'telemetry' && activeTab !== 'energy') return [];
    if (!primaryTelemetry?.length) return [];
    const step = Math.max(1, Math.floor(primaryTelemetry.length / 250));
    return primaryTelemetry
      .filter((_, index) => index % step === 0)
      .map((point, index) => ({
        idx: index,
        speed: point.speed,
        throttle: point.throttle,
        brake: -point.brake,
        gear: point.n_gear,
        drs: point.drs >= 10 ? 1 : 0,
        rpm: point.rpm,
      }));
  }, [activeTab, primaryTelemetry]);

  const lapTimeData = useMemo(() => {
    if (activeTab !== 'telemetry') return [];
    return lapOptions.map((lap) => {
      const point: Record<string, number | string> = { lap: `L${lap}` };
      driverNums.forEach((driverNumber) => {
        const entry = allLaps[driverNumber]?.find((item) => item.lap_number === lap);
        if (entry?.lap_duration && entry.lap_duration > 0 && !entry.is_pit_out_lap) {
          point[`t_${driverNumber}`] = entry.lap_duration;
        }
      });
      return point;
    });
  }, [activeTab, allLaps, driverNums, lapOptions]);

  const sectorRows = useMemo<SectorRow[]>(() => {
    if (activeTab !== 'telemetry' && activeTab !== 'broadcast') return [];
    return driverNums.map((driverNumber) => {
      const lap = allLaps[driverNumber]?.find((item) => item.lap_number === lapNum);
      const driver = driverMap[driverNumber];
      return {
        name: driver?.name_acronym || `#${driverNumber}`,
        color: `#${driver?.team_colour || '888'}`,
        s1: lap?.duration_sector_1,
        s2: lap?.duration_sector_2,
        s3: lap?.duration_sector_3,
        total: lap?.lap_duration,
        i1: lap?.i1_speed,
        i2: lap?.i2_speed,
        st: lap?.st_speed,
      };
    });
  }, [activeTab, allLaps, driverMap, driverNums, lapNum]);

  const stintsByDriver = useMemo(() => {
    if (activeTab !== 'tires') return {};
    const grouped: Record<number, OpenF1Stint[]> = {};
    (stints || []).forEach((stint) => {
      (grouped[stint.driver_number] ||= []).push(stint);
    });
    return grouped;
  }, [activeTab, stints]);

  const filteredPits = useMemo(() => {
    if (activeTab !== 'tires') return [];
    return (pits || [])
      .filter((pit) => driverNums.length === 0 || driverNums.includes(pit.driver_number))
      .sort((a, b) => a.stop_duration - b.stop_duration);
  }, [activeTab, driverNums, pits]);

  const filteredRadio = useMemo(() => {
    if (activeTab !== 'radio') return [];
    return (teamRadio || []).filter(
      (message) => driverNums.length === 0 || driverNums.includes(message.driver_number),
    );
  }, [activeTab, driverNums, teamRadio]);

  const raceControlMessages = useMemo(
    () => (activeTab === 'incidents' ? raceControl || [] : []),
    [activeTab, raceControl],
  );
  const latestWeather = useMemo(
    () => (activeTab === 'weather' && weather?.length ? weather[weather.length - 1] : null),
    [activeTab, weather],
  );
  const comparisonSpeedData = useMemo<ComparisonPoint[]>(() => {
    if (activeTab !== 'telemetry') return [];
    return buildNormalizedComparisonData(
      driverNums,
      telemetryByDriver,
      (point, driverNumber, sample) => {
        point[`speed_${driverNumber}`] = sample?.speed;
      },
    );
  }, [activeTab, driverNums, telemetryByDriver]);

  const comparisonControlData = useMemo<ComparisonPoint[]>(() => {
    if (activeTab !== 'telemetry') return [];
    return buildNormalizedComparisonData(
      driverNums,
      telemetryByDriver,
      (point, driverNumber, sample) => {
        point[`throttle_${driverNumber}`] = sample?.throttle;
        point[`brake_${driverNumber}`] = sample?.brake != null ? -sample.brake : undefined;
      },
    );
  }, [activeTab, driverNums, telemetryByDriver]);

  const comparisonEnergyData = useMemo<ComparisonPoint[]>(() => {
    if (activeTab !== 'energy') return [];
    return buildNormalizedComparisonData(
      driverNums,
      telemetryByDriver,
      (point, driverNumber, sample) => {
        point[`speed_${driverNumber}`] = sample?.speed; // only used to find the corners for the shared axis
        point[`gear_${driverNumber}`] = sample?.n_gear;
        point[`rpm_${driverNumber}`] = sample?.rpm;
        point[`drs_${driverNumber}`] = sample ? (sample.drs >= 10 ? 1 : 0) : undefined;
      },
    );
  }, [activeTab, driverNums, telemetryByDriver]);

  const lapDeltaData = useMemo(() => {
    if (activeTab !== 'telemetry') return [];
    return lapOptions.map((lap) => {
      const durations = driverNums
        .map((driverNumber) => ({
          driverNumber,
          lap: allLaps[driverNumber]?.find((entry) => entry.lap_number === lap),
        }))
        .filter((entry) => entry.lap?.lap_duration && !entry.lap.is_pit_out_lap);

      if (durations.length === 0) {
        return { lap: `L${lap}` };
      }

      const bestLap = Math.min(...durations.map((entry) => entry.lap!.lap_duration!));
      const point: Record<string, number | string> = { lap: `L${lap}` };
      durations.forEach((entry) => {
        point[`d_${entry.driverNumber}`] = ((entry.lap!.lap_duration || 0) - bestLap) * 1000;
      });
      return point;
    });
  }, [activeTab, allLaps, driverNums, lapOptions]);

  // Where each driver lost or gained time against the quickest selected lap, by kind of track (telemetry and broadcast views only).
  const cornerSplits = useMemo(() => {
    if (activeTab !== 'telemetry' && activeTab !== 'broadcast') return null;
    const traces = driverNums.flatMap((driverNumber) => {
      const lapTime = allLaps[driverNumber]?.find(
        (entry) => entry.lap_number === lapNum,
      )?.lap_duration;
      const samples = telemetryByDriver[driverNumber];
      return lapTime && samples?.length ? [{ driverNumber, trace: { samples, lapTime } }] : [];
    });
    if (traces.length < 2) return null;
    const reference = traces.reduce((best, item) =>
      item.trace.lapTime < best.trace.lapTime ? item : best,
    );
    const byDriver: Record<number, CornerSplits> = {};
    traces.forEach((item) => {
      const splits =
        item.driverNumber === reference.driverNumber
          ? null
          : computeCornerSplits(reference.trace, item.trace);
      if (splits) byDriver[item.driverNumber] = splits;
    });
    return { reference: reference.driverNumber, byDriver };
  }, [activeTab, allLaps, driverNums, lapNum, telemetryByDriver]);

  const lapSummaries = useMemo<DriverLapSummary[]>(() => {
    const rows = driverNums.map((driverNumber) => {
      const lap = allLaps[driverNumber]?.find((entry) => entry.lap_number === lapNum) || null;
      const telemetry = telemetryByDriver[driverNumber] || [];
      const driver = driverMap[driverNumber];
      // Speed-trap readings are displayed separately; they are not lap maxima.
      const { topSpeed, avgThrottle, avgBrake, peakRpm, peakGear, drsOpenPct } =
        summarizeTelemetry(telemetry);
      return {
        driverNumber,
        name: driver?.name_acronym || `#${driverNumber}`,
        color: `#${driver?.team_colour || '888'}`,
        lapTime: lap?.lap_duration || null,
        gapToLeader: null,
        topSpeed,
        avgThrottle,
        avgBrake,
        peakRpm,
        peakGear,
        drsOpenPct,
      };
    });

    const validLapTimes = rows
      .map((row) => row.lapTime)
      .filter((time): time is number => time != null && time > 0);
    const leader = validLapTimes.length > 0 ? Math.min(...validLapTimes) : null;
    return rows
      .map((row) => ({
        ...row,
        gapToLeader: leader != null && row.lapTime != null ? row.lapTime - leader : null,
      }))
      .sort((left, right) => {
        if (left.lapTime == null) return 1;
        if (right.lapTime == null) return -1;
        return left.lapTime - right.lapTime;
      });
  }, [allLaps, driverMap, driverNums, lapNum, telemetryByDriver]);

  const weatherTrend = useMemo<WeatherTrendPoint[]>(() => {
    if (activeTab !== 'weather') return [];
    if (!weather?.length) return [];
    const step = Math.max(1, Math.floor(weather.length / 24));
    return weather
      .filter((_, index) => index % step === 0)
      .map((entry) => ({
        time: new Date(entry.date).toLocaleTimeString(copy.locale, {
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23',
        }),
        air: entry.air_temperature,
        track: entry.track_temperature,
        humidity: entry.humidity,
        wind: entry.wind_speed,
      }));
  }, [activeTab, weather]);

  const driverColor = useCallback(
    (driverNumber: number) => `#${driverMap[driverNumber]?.team_colour || '888'}`,
    [driverMap],
  );

  return useMemo(
    () => ({
      speedData,
      comparisonSpeedData,
      comparisonControlData,
      comparisonEnergyData,
      lapTimeData,
      lapDeltaData,
      lapSummaries,
      cornerSplits,
      sectorRows,
      stintsByDriver,
      filteredPits,
      filteredRadio,
      raceControlMessages,
      latestWeather,
      weatherTrend,
      driverColor,
    }),
    [
      speedData,
      comparisonSpeedData,
      comparisonControlData,
      comparisonEnergyData,
      lapTimeData,
      lapDeltaData,
      lapSummaries,
      cornerSplits,
      sectorRows,
      stintsByDriver,
      filteredPits,
      filteredRadio,
      raceControlMessages,
      latestWeather,
      weatherTrend,
      driverColor,
    ],
  );
}
