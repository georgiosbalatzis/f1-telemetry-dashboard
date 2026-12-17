import { copy } from '../copy';
import type { Tab } from './types';

export type WorkspaceId = 'lap' | 'race' | 'broadcast' | 'session';

export type WorkspaceDef = {
  id: WorkspaceId;
  label: string;
  tabs: readonly Tab[];
};

export const WORKSPACES: readonly WorkspaceDef[] = [
  { id: 'lap', label: copy.workspaces.lap, tabs: ['telemetry', 'energy', 'trackmap'] },
  { id: 'race', label: copy.workspaces.race, tabs: ['positions', 'intervals', 'tires'] },
  { id: 'broadcast', label: copy.workspaces.broadcast, tabs: ['broadcast'] },
  { id: 'session', label: copy.workspaces.session, tabs: ['incidents', 'radio', 'weather'] },
];

export function workspaceForTab(tab: Tab): WorkspaceDef {
  return WORKSPACES.find((workspace) => workspace.tabs.includes(tab)) ?? WORKSPACES[0];
}

/** All tabs in display order: used by NextViews and URL validation. */
export const TAB_ORDER: Tab[] = [
  'telemetry',
  'energy',
  'trackmap',
  'positions',
  'intervals',
  'tires',
  'broadcast',
  'incidents',
  'radio',
  'weather',
];

export const TAB_LABELS: Record<Tab, string> = copy.tabs;
