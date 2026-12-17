import { Code2, Share2 } from 'lucide-react';
import { copy } from '../../copy';

/** Compact share/embed actions aligned with a tab's lead header. */
export function CardBar({
  tabLabel,
  onShare,
  onEmbed,
}: {
  tabLabel: string;
  onShare: () => void;
  onEmbed: () => void;
}) {
  return (
    <div className="card-bar" role="group" aria-label={copy.cardBar.title(tabLabel)}>
      <div className="card-bar-actions">
        <button type="button" onClick={onShare}>
          <Share2 size={15} aria-hidden="true" />
          {copy.cardBar.share}
        </button>
        <button type="button" onClick={onEmbed}>
          <Code2 size={15} aria-hidden="true" />
          {copy.cardBar.embed}
        </button>
      </div>
    </div>
  );
}
