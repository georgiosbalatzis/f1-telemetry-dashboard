import type { DashboardFilterSnapshot } from '../hooks/useDashboardFilters';
import {
  isEmbedPanelId,
  validatePublicationScope,
  type EmbedPanelId,
  type FigureTheme,
  type PublicationScope,
} from './contract';

type LinkOptions = { split?: boolean; embed?: boolean; theme?: FigureTheme; anchor?: string };

/** Pure builder; callers explicitly choose deployment base and anchor, never inherit the article hash. */
export function buildDashboardLink(
  baseUrl: string,
  snapshot: DashboardFilterSnapshot,
  options: LinkOptions = {},
): string {
  const url = new URL(baseUrl);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Invalid dashboard base URL');
  url.search = '';
  url.hash = '';
  url.searchParams.set('year', String(snapshot.year));
  if (snapshot.circuit) url.searchParams.set('circuit', snapshot.circuit);
  if (snapshot.sessionKey != null) url.searchParams.set('session', String(snapshot.sessionKey));
  if (snapshot.driverNums.length) url.searchParams.set('drivers', snapshot.driverNums.join(','));
  url.searchParams.set('lap', String(snapshot.lapNum));
  url.searchParams.set('tab', snapshot.tab);
  if (options.split) url.searchParams.set('layout', 'split');
  if (options.embed) url.searchParams.set('embed', '1');
  if (options.theme) url.searchParams.set('theme', options.theme);
  if (options.anchor) url.hash = options.anchor;
  return url.href;
}

export function buildFigureAnalysisLink(
  baseUrl: string,
  scope: PublicationScope,
  panelId: EmbedPanelId,
): string {
  validatePublicationScope(scope);
  if (!isEmbedPanelId(panelId)) throw new Error('Unsupported publication panel');
  return buildDashboardLink(baseUrl, scope, { anchor: panelId });
}
