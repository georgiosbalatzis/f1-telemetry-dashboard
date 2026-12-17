import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { SINGAPORE_2026 } from '../../lib/singapore2026';
import { useDriverContext } from '../../contexts/useDriverContext';
import { useComparisonLap, useLaps, useRaceControl } from '../../hooks/useOpenF1';
import {
  alignLap,
  buildTrackReference,
  isFlyingLap,
  lapIdentity,
  projectPosition,
  resampleLaps,
  timingValidation,
} from '../../lib/lapComparison';
import {
  alignedCsv,
  lapFigureBundle,
  lapFigureData,
  selectLapFigure,
} from '../../embeds/lapFigures';
import { figureLegend } from '../../embeds/plotModel';
import { ResponsiveTelemetryPlot } from '../../embeds/TelemetryPlot';
import { serializeFigureBundle, type FigureBundle } from '../../embeds/contract';
import { ChartPanel } from '../ui/ChartPanel';
import { ChartSkeleton, Err, NoData, Panel } from '../ui/shared';
import { fmtLap } from '../../lib/utils';

type Props = {
  sessionKey: number;
  year: number;
  circuit: string;
  sessionTitle: string;
};

export function SameDriverComparison({ sessionKey, year, circuit, sessionTitle }: Props) {
  const { driverNums, driverMap } = useDriverContext();
  const [selectedDriver, setDriver] = useState(driverNums[0] ?? 0);
  const driver = selectedDriver || driverNums[0] || Object.values(driverMap)[0]?.driver_number || 0;
  const [trace, setTrace] = useState('both');
  const [focus, setFocus] = useState('full');
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const isSingapore2026 = year === 2026 && circuit === 'Singapore';
  const [length, setLength] = useState(isSingapore2026 ? '4927' : '');
  const [source, setSource] = useState(isSingapore2026 ? SINGAPORE_2026.lengthSource : '');
  const [format, setFormat] = useState('json');
  const [variant, setVariant] = useState<keyof FigureBundle['images']>('wideLight');
  const [exportError, setExportError] = useState('');
  const [exporting, setExporting] = useState(false);

  const laps = useLaps(sessionKey, driver);
  const events = useRaceControl(sessionKey);

  const eligible = (laps.data ?? []).filter(
    (lap) =>
      lap.session_key === sessionKey &&
      lap.driver_number === driver &&
      isFlyingLap(lap, events.data ?? []),
  );
  const lapA = eligible.find((lap) => lapIdentity(lap).id === a) ?? null;
  const lapB = eligible.find((lap) => lapIdentity(lap).id === b) ?? null;
  const rawA = useComparisonLap(lapA);
  const rawB = useComparisonLap(lapB);

  const comparison = useMemo(() => {
    if (!lapA || !lapB || rawA.data?.id !== a || rawB.data?.id !== b) return null;
    try {
      if (a === b) throw new Error('Select two different flying laps.');

      const idA = lapIdentity(lapA);
      const idB = lapIdentity(lapB);
      const reference = buildTrackReference(rawA.data.location, idA, Number(length), source);
      const aligned = [
        alignLap(rawA.data.car, rawA.data.location, idA, reference),
        alignLap(rawB.data.car, rawB.data.location, idB, reference),
      ];
      if (aligned.some((lap) => lap.samples.length < 20)) {
        throw new Error('Position and telemetry coverage cannot support this comparison.');
      }

      const points = resampleLaps(aligned, reference.length);
      const corners = isSingapore2026
        ? SINGAPORE_2026.corners
            .map((corner) => {
              const { distance, error } = projectPosition(corner.x, corner.y, reference);
              return {
                label: corner.label,
                distance,
                start: corner.label === 'T1' ? 200 : corner.label === 'T3' ? 450 : distance,
                end: corner.label === 'T1' ? 450 : corner.label === 'T3' ? 800 : distance,
                source: SINGAPORE_2026.cornerSource,
                uncertaintyMetres: 20,
                error,
              };
            })
            .filter((corner) => corner.error < 10)
            .map(({ label, distance, start, end, source: cornerSource, uncertaintyMetres }) => ({
              label,
              distance,
              start,
              end,
              source: cornerSource,
              uncertaintyMetres,
            }))
        : [];

      const speed = lapFigureData('speed', aligned, points, reference, corners);
      const pedals = lapFigureData('pedals', aligned, points, reference, corners);
      const driverName = driverMap[driver]?.full_name ?? `Driver #${driver}`;
      for (const data of [speed, pedals]) {
        data.drivers.forEach((d) => {
          d.fullName = driverName;
        });
      }

      return {
        reference,
        aligned,
        points,
        speed,
        pedals,
        timing: timingValidation(aligned, points),
        error: null,
      };
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) };
    }
  }, [lapA, lapB, rawA.data, rawB.data, a, b, length, source, driverMap, driver, isSingapore2026]);

  const plots = comparison?.speed
    ? (Object.fromEntries(
        (['speed', 'pedals'] as const).map((kind) => {
          let data = comparison[kind];
          const corner = data.distanceAxis!.corners.find((c) => c.label === focus);
          if (corner) {
            data = {
              ...data,
              distanceAxis: { ...data.distanceAxis!, domain: [corner.start, corner.end] },
              points: data.points.filter(
                (p) => p.distance! >= corner.start && p.distance! <= corner.end,
              ),
              guides: data.guides.filter(
                (g) => g.progress >= corner.start && g.progress <= corner.end,
              ),
            };
          }
          if (trace !== 'both') {
            const selectedLapId = comparison.aligned[trace === 'a' ? 0 : 1].lap.id;
            data = selectLapFigure(data, selectedLapId);
          }
          return [kind, data];
        }),
      ) as Record<'speed' | 'pedals', FigureBundle['data']>)
    : null;

  const download = async (kind: 'speed' | 'pedals') => {
    if (!comparison || comparison.error || !comparison.aligned || !plots) return;
    setExporting(true);
    setExportError('');
    try {
      const { exportFigureImages, figurePng } = await import('../../embeds/exportFigure');
      const data = plots[kind];
      const lapSummary = data.drivers
        .map((d) => `${d.acronym} (${fmtLap(d.lap!.duration)})`)
        .join(' vs ');
      const focusSuffix = focus === 'full' ? '' : ` · ${focus}`;
      const channelLabel = kind === 'speed' ? 'Speed' : 'Throttle / brake state';
      const title = `${sessionTitle} · ${driverMap[driver]?.full_name ?? driver} · ${lapSummary}${focusSuffix} · ${channelLabel}`;

      let blob: Blob;
      if (format === 'csv') {
        blob = new Blob([alignedCsv(comparison.points!)], { type: 'text/csv' });
      } else if (format === 'raw') {
        const rawPayload = {
          laps: [lapIdentity(lapA!), lapIdentity(lapB!)],
          streams: [rawA.data, rawB.data],
          quality: comparison.aligned.map((lap) => lap.quality),
        };
        blob = new Blob([JSON.stringify(rawPayload, null, 2)], { type: 'application/json' });
      } else {
        const images = await exportFigureImages(data, undefined, {
          title,
          source: 'OpenF1 · reconstructed distance (m)',
          caption: 'Approximate position / timing. Gaps preserved; brake is on/off.',
        });
        const scope = {
          year,
          circuit,
          sessionKey,
          driverNums: [driver],
          lapNum: lapA!.lap_number,
          tab: 'telemetry' as const,
        };
        const bundle = lapFigureBundle(data, scope, title, images, comparison.aligned, {
          grandPrix: circuit,
          session: sessionTitle,
        });
        if (format === 'svg') {
          blob = new Blob([images[variant].svg], { type: 'image/svg+xml' });
        } else if (format === 'png') {
          blob = await figurePng(images[variant]);
        } else {
          blob = new Blob([serializeFigureBundle(bundle)], { type: 'application/json' });
        }
      }

      const extension = format === 'json' ? 'f1embed.json' : format === 'raw' ? 'raw.json' : format;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lap-comparison-${kind}.${extension}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : String(error));
    } finally {
      setExporting(false);
    }
  };

  const loading = rawA.loading || rawB.loading;
  const focusCorners = comparison?.speed
    ? comparison.speed.distanceAxis!.corners.filter((c) => c.label === 'T1' || c.label === 'T3')
    : [];

  return (
    <>
      <Panel
        title="Ίδιος οδηγός · διαφορετικοί γύροι"
        sub="Επίλεξε έναν οδηγό και δύο ολοκληρωμένους γρήγορους γύρους. Η εγκυρότητα γύρου και η φάση κατατακτήριων απαιτούν επίσημη επιβεβαίωση."
      >
        <div className="scope-fields">
          <label className="scope-field">
            <span className="field-label">Οδηγός</span>
            <select
              className="dashboard-select"
              value={driver}
              onChange={(e) => {
                setDriver(Number(e.target.value));
                setA('');
                setB('');
              }}
            >
              {Object.values(driverMap).map((d) => (
                <option key={d.driver_number} value={d.driver_number}>
                  {d.full_name}
                </option>
              ))}
            </select>
          </label>
          {(['A', 'B'] as const).map((slot) => (
            <label className="scope-field" key={slot}>
              <span className="field-label">Γύρος {slot}</span>
              <select
                className="dashboard-select"
                value={slot === 'A' ? a : b}
                onChange={(e) => (slot === 'A' ? setA : setB)(e.target.value)}
                disabled={laps.loading}
              >
                <option value="">Επίλεξε γρήγορο γύρο</option>
                {eligible.map((lap) => {
                  const id = lapIdentity(lap).id;
                  return (
                    <option key={id} value={id}>
                      L{lap.lap_number} · {fmtLap(lap.lap_duration)}
                    </option>
                  );
                })}
              </select>
            </label>
          ))}
        </div>

        <details className="editorial-disclosure">
          <summary>Βαθμονόμηση απόστασης</summary>
          <div className="editorial-disclosure-body">
            <div className="scope-fields">
              <label className="scope-field">
                <span className="field-label">Μήκος πίστας (m)</span>
                <input
                  className="dashboard-select"
                  type="number"
                  min="500"
                  max="10000"
                  value={length}
                  onChange={(e) => setLength(e.target.value)}
                />
              </label>
              <label className="scope-field">
                <span className="field-label">Πηγή μήκους</span>
                <input
                  className="dashboard-select"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
              </label>
            </div>
            <p className="editorial-disclosure-note">
              Οι θέσεις προβάλλονται στην κλειστή τροχιά του Γύρου A, βαθμονομημένη σε αυτό το
              μήκος. Η αρχή και η απόσταση είναι προσεγγιστικές. Οι δείκτες στροφών απαιτούν
              τεκμηριωμένη γεωμετρία· τα διαθέσιμα παράθυρα T1/T3 είναι όρια ανάλυσης.
            </p>
          </div>
        </details>

        {laps.error && <Err msg={laps.error} onAction={laps.refetch} />}
        {events.error && (
          <Err
            msg="Δεν φορτώθηκαν τα μηνύματα διαγραφής γύρων· έλεγξε την επίσημη εγκυρότητα πριν από τη δημοσίευση."
            onAction={events.refetch}
          />
        )}
      </Panel>

      {loading ? (
        <ChartSkeleton label="Φόρτωση ανεξάρτητων ροών τηλεμετρίας και θέσης…" />
      ) : rawA.error || rawB.error ? (
        <Err
          msg={rawA.error || rawB.error!}
          onAction={() => {
            rawA.refetch();
            rawB.refetch();
          }}
        />
      ) : comparison?.error ? (
        <Err msg={comparison.error} />
      ) : comparison?.speed ? (
        <>
          <div className="summary-strip">
            <div className="summary-strip-title">
              {driverMap[driver]?.full_name ?? `Οδηγός #${driver}`}
              <small>{comparison.timing.reason}</small>
            </div>
            {comparison.aligned.map((lap, index) => (
              <div key={lap.lap.id} className="summary-stat">
                <label>
                  <i style={{ background: index === 0 ? '#2563eb' : '#d97706' }} />
                  Γύρος {index === 0 ? 'A' : 'B'} · L{lap.lap.lapNumber}
                </label>
                <b>{fmtLap(lap.lap.duration)}</b>
                <small>{lap.samples.length} δείγματα</small>
              </div>
            ))}
            {comparison.timing.officialDelta != null && (
              <div className="summary-stat">
                <label>Διαφορά (B − A)</label>
                <b>
                  {comparison.timing.officialDelta >= 0 ? '+' : ''}
                  {comparison.timing.officialDelta.toFixed(3)}s
                </b>
              </div>
            )}
          </div>

          <div className="lap-toolbar">
            <label className="scope-field">
              <span className="field-label">Καμπύλες</span>
              <select
                className="dashboard-select"
                value={trace}
                onChange={(e) => setTrace(e.target.value)}
              >
                <option value="both">Γύρος A + Γύρος B</option>
                <option value="a">Μόνο Γύρος A</option>
                <option value="b">Μόνο Γύρος B</option>
              </select>
            </label>

            {focusCorners.length > 0 && (
              <label className="scope-field">
                <span className="field-label">Παράθυρο απόστασης</span>
                <select
                  className="dashboard-select"
                  value={focus}
                  onChange={(e) => setFocus(e.target.value)}
                >
                  <option value="full">Ολόκληρη πίστα</option>
                  {focusCorners.map((c) => (
                    <option key={c.label} value={c.label}>
                      {c.label} · {c.start}–{c.end} m
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="scope-field">
              <span className="field-label">Μορφή δημοσίευσης</span>
              <select
                className="dashboard-select"
                value={format}
                onChange={(e) => setFormat(e.target.value)}
              >
                <option value="json">JSON δημοσίευσης · όλα τα θέματα και μεγέθη</option>
                <option value="svg">SVG</option>
                <option value="png">PNG · ανάλυση 3×</option>
                <option value="csv">Ευθυγραμμισμένο CSV · όλα τα κανάλια</option>
                <option value="raw">Ακατέργαστο JSON · και οι δύο ροές γύρου</option>
              </select>
            </label>

            {(format === 'svg' || format === 'png') && (
              <label className="scope-field">
                <span className="field-label">Παραλλαγή σχήματος</span>
                <select
                  className="dashboard-select"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value as keyof FigureBundle['images'])}
                >
                  <option value="wideLight">Desktop · φωτεινό</option>
                  <option value="wideDark">Desktop · σκούρο</option>
                  <option value="narrowLight">Κινητό · φωτεινό</option>
                  <option value="narrowDark">Κινητό · σκούρο</option>
                </select>
              </label>
            )}
          </div>

          {(['speed', 'pedals'] as const).map((kind) => {
            const plotData = plots![kind];
            const legend = figureLegend(plotData);
            return (
              <ChartPanel
                key={kind}
                title={kind === 'speed' ? 'Σύγκριση Ταχύτητας Γύρων' : 'Γκάζι & Φρένο Γύρων'}
                sub="Φυσική απόσταση (m) από δεδομένα θέσης · τα κενά διατηρούνται"
                exportName={`lap-comparison-${kind}`}
                legend={legend}
                headerRight={
                  <button
                    type="button"
                    className="editorial-action-btn"
                    disabled={exporting || !legend.length}
                    onClick={() => void download(kind)}
                  >
                    <Download size={15} aria-hidden="true" />
                    {exporting ? 'Εξαγωγή…' : 'Εξαγωγή δημοσίευσης'}
                  </button>
                }
              >
                {legend.length ? (
                  <ResponsiveTelemetryPlot data={plotData} />
                ) : (
                  <NoData msg="Δεν υπάρχουν αξιόπιστα δείγματα σε αυτό το παράθυρο απόστασης." />
                )}
              </ChartPanel>
            );
          })}

          <details className="editorial-disclosure">
            <summary>Επικύρωση γύρων και ροών</summary>
            <div className="editorial-disclosure-body">
              <div className="overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Γύρος</th>
                      <th>Χρόνος</th>
                      <th>Δείγματα car</th>
                      <th>Δείγματα GPS</th>
                      <th>Μη συγχρονισμένα</th>
                      <th>Απορριφθείσες προβολές</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.aligned.map((lap, index) => (
                      <tr
                        key={lap.lap.id}
                        style={{ ['--row-color' as string]: index === 0 ? '#2563eb' : '#d97706' }}
                      >
                        <td>
                          {index === 0 ? 'A' : 'B'} · L{lap.lap.lapNumber}
                        </td>
                        <td className="total">{fmtLap(lap.lap.duration)}</td>
                        <td>
                          {lap.quality.car.accepted} / {lap.quality.car.raw}
                        </td>
                        <td>
                          {lap.quality.location.accepted} / {lap.quality.location.raw}
                        </td>
                        <td>{lap.quality.unsynchronized}</td>
                        <td>{lap.quality.rejectedProjections}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="editorial-disclosure-note">{comparison.timing.reason}</p>
            </div>
          </details>
        </>
      ) : (
        <NoData msg="Επίλεξε Γύρο A και Γύρο B για φόρτωση των ανεξάρτητων ροών τηλεμετρίας και θέσης." />
      )}

      {exportError && <Err msg={exportError} />}
    </>
  );
}
