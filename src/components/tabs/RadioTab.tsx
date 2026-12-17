import { useMemo, memo } from 'react';
import type { OpenF1TeamRadio } from '../../api/openf1';
import { useDriverContext } from '../../contexts/useDriverContext';
import { Err, NoData, Panel, Spinner } from '../ui/shared';
import { copy } from '../../copy';
import { CLOCK_ZONE_NOTE, fmtClock } from '../../lib/utils';

type Props = {
  loading: boolean;
  error: string | null;
  messages: OpenF1TeamRadio[];
  onRetry?: () => void;
};

export const RadioTab = memo(function RadioTab({ loading, error, messages, onRetry }: Props) {
  const { driverMap } = useDriverContext();
  const radioMessages = useMemo(
    () =>
      messages.map((message, index) => {
        const driver = driverMap[message.driver_number];
        const teamColor = `#${driver?.team_colour || '888'}`;
        return {
          key: `${message.driver_number}-${message.date}-${index}`,
          driverLabel: driver?.name_acronym || `#${message.driver_number}`,
          teamColor,
          timeLabel: fmtClock(message.date),
          date: message.date,
          recordingUrl: message.recording_url,
        };
      }),
    [driverMap, messages],
  );

  return (
    <Panel
      lead
      title="Ηχογραφήσεις Team Radio"
      sub={`Πάτα για ακρόαση των πραγματικών ηχογραφήσεων team radio της συνεδρίας · ${CLOCK_ZONE_NOTE}`}
    >
      {loading ? (
        <Spinner />
      ) : error ? (
        <Err msg={error} onAction={onRetry} />
      ) : radioMessages.length > 0 ? (
        <div className="radio-list">
          {radioMessages.map((message, index) => (
            <article
              key={message.key}
              className="radio-entry"
              style={{ ['--row-color' as string]: message.teamColor }}
            >
              <span className="radio-num" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div>
                <strong>{message.driverLabel}</strong>
                <time className="clock-time" dateTime={message.date}>
                  {message.timeLabel}
                </time>
              </div>
              <a
                href={message.recordingUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={copy.radio.listenAria(message.driverLabel, message.timeLabel)}
              >
                {copy.radio.listen} ↗
              </a>
            </article>
          ))}
        </div>
      ) : (
        <NoData msg="Δεν υπάρχουν ηχογραφήσεις team radio για αυτή την επιλογή συνεδρίας και οδηγών." />
      )}
    </Panel>
  );
});
