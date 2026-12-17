import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDashboard } from '../../hooks/useDashboard';
import { useEmbedHeightReporter } from '../../hooks/useEmbedHeightReporter';
import type { DashboardFilterSnapshot } from '../../hooks/useDashboardFilters';
import { COLORS, chartColorForTheme } from '../../lib/colors';
import { DriverProvider } from '../../contexts/DriverContext';
import { DashboardShell } from './DashboardShell';
import { TAB_LABELS } from '../../lib/tabLabels';
import { copy } from '../../copy';
import type { Tab } from '../../lib/types';
import { buildDashboardLink } from '../../embeds/links';
import { EmbedComposer, type FigureDraft } from '../../embeds/EmbedComposer';
import { EmbedDialog } from '../../embeds/EmbedDialog';
import { buildComposerDrafts } from '../../embeds/composerDrafts';
import type { EmbedPanelId } from '../../embeds/contract';

type ThemeMode = 'dark' | 'light';

type SavedPreset = {
  name: string;
  snapshot: DashboardFilterSnapshot;
  splitMode: boolean;
  themeMode?: ThemeMode;
  savedAt: string;
};

const PRESET_STORAGE_KEY = 'f1-telemetry-dashboard:presets';
const THEME_STORAGE_KEY = 'f1stories-theme'; // shared with f1-stories.gr (public/theme-init.js migrates the old app key)

function readInitialSplitMode() {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('layout') === 'split';
}

function readInitialEmbedMode() {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('embed') === '1';
}

function normalizeThemeMode(value: string | null | undefined): ThemeMode | null {
  if (value === 'light' || value === 'dark') return value;
  return null;
}

function readInitialThemeMode(): ThemeMode {
  // Same order as public/theme-init.js: ?theme=, stored choice, OS preference, light paper.
  if (typeof window === 'undefined') return 'light';
  const fromQuery = normalizeThemeMode(new URLSearchParams(window.location.search).get('theme'));
  if (fromQuery) return fromQuery;
  try {
    const fromStorage = normalizeThemeMode(window.localStorage.getItem(THEME_STORAGE_KEY));
    if (fromStorage) return fromStorage;
  } catch {
    /* storage unavailable */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readSavedPresets(): Record<string, SavedPreset> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PRESET_STORAGE_KEY);
    return raw ? ((JSON.parse(raw) as Record<string, SavedPreset>) ?? {}) : {};
  } catch {
    return {};
  }
}

function buildDashboardUrl(
  snapshot: DashboardFilterSnapshot,
  splitMode: boolean,
  embedMode = false,
  themeMode?: ThemeMode,
  anchorId?: string,
) {
  if (typeof window === 'undefined') return '';
  return buildDashboardLink(window.location.origin + window.location.pathname, snapshot, {
    split: splitMode,
    embed: embedMode,
    theme: themeMode,
    anchor: anchorId ?? (embedMode ? '' : window.location.hash),
  });
}

function buildIframeSnippet(
  snapshot: DashboardFilterSnapshot,
  splitMode: boolean,
  themeMode: ThemeMode,
  anchorId?: string,
  iframeHeight = 920,
) {
  const src = buildDashboardUrl(snapshot, splitMode, true, themeMode, anchorId);
  const background =
    themeMode === 'light' ? COLORS.fallback.iframeLight : COLORS.fallback.iframeDark;
  return [
    `<iframe`,
    `  src="${src}"`,
    `  title="f1-stories.gr F1 Telemetry Dashboard"`,
    `  width="100%"`,
    `  height="${iframeHeight}"`,
    `  loading="lazy"`,
    `  style="border:0; width:100%; max-width:100%; background:${background};"`,
    `></iframe>`,
  ].join('\n');
}

function getClipboardErrorMessage(error: unknown, label: string) {
  const isDomEx = typeof DOMException !== 'undefined' && error instanceof DOMException;
  if (isDomEx && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
    return copy.share.clipboardDenied(label);
  }
  return copy.share.copyFailed(label);
}

/** Writes to the clipboard. `error` is the message to show if the caller falls back (null when the API is simply absent). */
async function tryClipboard(
  text: string,
  label: string,
): Promise<{ copied: boolean; error: string | null }> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return { copied: true, error: null };
    }
  } catch (err) {
    return { copied: false, error: getClipboardErrorMessage(err, label) };
  }
  return { copied: false, error: null };
}

function isShareCancel(error: unknown) {
  return (
    typeof DOMException !== 'undefined' &&
    error instanceof DOMException &&
    error.name === 'AbortError'
  );
}

export function DashboardContainer() {
  const [embedMode] = useState(readInitialEmbedMode);
  const data = useDashboard({ embedMode });
  const { filters, selectionData } = data;

  const [splitMode, setSplitMode] = useState(readInitialSplitMode);
  const [composer, setComposer] = useState<{
    panel: string | null;
    drafts: Partial<Record<EmbedPanelId, FigureDraft>>;
    emptyMessage: string;
    legacy: (panel: EmbedPanelId | null) => string;
  } | null>(null);
  const [embedDialog, setEmbedDialog] = useState<{
    snapshot: DashboardFilterSnapshot;
    panel: string | null;
    context: string;
  } | null>(null);
  // Publication URLs keep their requested panel while API loading triggers rerenders.
  const [embedPanel] = useState(() =>
    readInitialEmbedMode() ? window.location.hash.slice(1) : undefined,
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(readInitialThemeMode);
  useEmbedHeightReporter(embedMode, setThemeMode);
  const [presetName, setPresetName] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [savedPresets, setSavedPresets] = useState<Record<string, SavedPreset>>(readSavedPresets);

  const sessionLabel = useMemo(
    () =>
      selectionData.sessionOptions.find((opt) => opt.v === filters.sessionKey)?.l ??
      (filters.sessionKey != null ? `Session ${filters.sessionKey}` : 'Session'),
    [filters.sessionKey, selectionData.sessionOptions],
  );

  const defaultPresetName = useMemo(
    () =>
      `${(filters.circuit || 'session').toLowerCase().replace(/\s+/g, '-')}-lap-${filters.lapNum}`,
    [filters.circuit, filters.lapNum],
  );

  const presetNames = useMemo(
    () =>
      Object.values(savedPresets)
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
        .map((p) => p.name),
    [savedPresets],
  );

  const embedTitle = useMemo(() => {
    const parts = [filters.circuit, sessionLabel].filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : 'F1 Telemetry Embed';
  }, [filters.circuit, sessionLabel]);

  const openDashboardUrl = useMemo(
    () => buildDashboardUrl(filters.snapshot, splitMode, false, themeMode, embedPanel),
    [filters.snapshot, splitMode, themeMode, embedPanel],
  );

  // Sync URL on any filter/layout change. The address bar carries ?theme= only for embeds: elsewhere a
  // reload or bookmark must follow the stored 'f1stories-theme' choice, which ?theme= would override.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = buildDashboardUrl(
      filters.snapshot,
      splitMode,
      embedMode,
      embedMode ? themeMode : undefined,
      embedPanel,
    );
    if (url === window.location.href) return;
    // Safari throws SecurityError past ~100 calls per 10 s; the next real change writes the URL again.
    try {
      window.history.replaceState({}, '', url);
    } catch {
      /* rate limited */
    }
  }, [embedMode, embedPanel, filters.snapshot, splitMode, themeMode]);

  useEffect(() => {
    if (typeof window === 'undefined' || embedMode) return;
    const targetId = window.location.hash.replace(/^#/, '');
    if (!targetId) return;
    let attempts = 0;
    const timerId = window.setInterval(() => {
      const target = window.document.getElementById(targetId);
      if (target) {
        target.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'auto'
            : 'smooth',
          block: 'start',
        });
        window.clearInterval(timerId);
        return;
      }
      attempts += 1;
      if (attempts >= 12) window.clearInterval(timerId);
    }, 120);
    return () => window.clearInterval(timerId);
  }, [embedMode, filters.tab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(savedPresets));
    } catch {
      /* storage unavailable */
    }
  }, [savedPresets]);

  useEffect(() => {
    if (typeof window === 'undefined' || embedMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('dialog[open]'))
      ) {
        return;
      }
      if (event.key === '[' && data.canStepBackward) {
        event.preventDefault();
        data.stepLap(-1);
      } else if (event.key === ']' && data.canStepForward) {
        event.preventDefault();
        data.stepLap(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [data, embedMode]);

  useEffect(() => {
    if (!feedback || typeof window === 'undefined') return;
    const id = window.setTimeout(() => setFeedback(null), 2600);
    return () => window.clearTimeout(id);
  }, [feedback]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const root = window.document.documentElement;
    root.setAttribute('data-theme', themeMode);
    const icon = window.document.getElementById('theme-favicon');
    if (icon)
      icon.setAttribute(
        'href',
        icon.getAttribute(themeMode === 'dark' ? 'data-dark' : 'data-light') || '',
      );
    const themeColor =
      themeMode === 'light' ? COLORS.fallback.iframeLight : COLORS.fallback.iframeDark;
    window.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor);
  }, [themeMode]);

  const handlePresetNameChange = useCallback(
    (value: string) => {
      setPresetName(value);
      const preset = savedPresets[value];
      if (!preset) return;
      filters.applySnapshot(preset.snapshot);
      setSplitMode(preset.splitMode);
      if (preset.themeMode) setThemeMode(preset.themeMode);
      setFeedback(copy.masthead.presetLoaded(preset.name));
    },
    [filters, savedPresets],
  );

  const handleSavePreset = useCallback(() => {
    const name = presetName.trim() || defaultPresetName;
    const preset: SavedPreset = {
      name,
      snapshot: filters.snapshot,
      splitMode,
      themeMode,
      savedAt: new Date().toISOString(),
    };
    setSavedPresets((prev) => ({ ...prev, [name]: preset }));
    setPresetName(name);
    setFeedback(copy.masthead.presetSaved(name));
  }, [defaultPresetName, filters.snapshot, presetName, splitMode, themeMode]);

  const shareSnapshot = useCallback(
    async (snapshot: DashboardFilterSnapshot, label: string) => {
      const url = buildDashboardUrl(snapshot, splitMode, embedMode, themeMode);
      const clipboard = await tryClipboard(url, label);
      if (clipboard.copied) {
        setFeedback(copy.share.copied(label));
        return;
      }
      let failure = clipboard.error;
      try {
        if (navigator.share) {
          await navigator.share({ title: `f1-stories.gr ${TAB_LABELS[snapshot.tab]}`, url });
          setFeedback(copy.share.shared(label));
          return;
        }
      } catch (err) {
        if (!isShareCancel(err)) failure = failure ?? copy.share.shareFailed(label);
      }
      window.prompt(copy.share.promptLink, url);
      setFeedback(failure ?? copy.share.ready(label));
    },
    [embedMode, splitMode, themeMode],
  );

  /** Copies an iframe snippet, or shows it in a prompt when the clipboard is unavailable or refused. */
  const copySnippet = useCallback(async (snippet: string, label: string) => {
    const { copied, error } = await tryClipboard(snippet, label);
    if (copied) {
      setFeedback(copy.share.copied(label));
      return;
    }
    window.prompt(copy.share.promptIframe, snippet);
    setFeedback(error ?? copy.share.ready(label));
  }, []);

  const handleShareTab = useCallback(
    async (tab: Tab) =>
      shareSnapshot({ ...filters.snapshot, tab }, copy.share.tabLink(TAB_LABELS[tab])),
    [filters.snapshot, shareSnapshot],
  );
  const handleOpenComposer = useCallback(
    (tab: Tab, initialPanel: string | null) => {
      const snapshot = Object.freeze({
        ...filters.snapshot,
        tab,
        driverNums: [...filters.driverNums],
      });
      const { drafts, emptyMessage } = buildComposerDrafts(data, snapshot, initialPanel);
      const legacySnapshot = { ...snapshot };
      setComposer({
        panel: initialPanel,
        drafts,
        emptyMessage,
        legacy: (panel) =>
          buildIframeSnippet(
            legacySnapshot,
            false,
            themeMode,
            panel ?? undefined,
            panel ? 720 : 920,
          ),
      });
    },
    [data, filters.driverNums, filters.snapshot, themeMode],
  );

  const handleOpenEmbed = useCallback(
    (tab: Tab, panel: string | null) => {
      setEmbedDialog({
        snapshot: { ...filters.snapshot, tab, driverNums: [...filters.driverNums] },
        panel,
        context: `${filters.snapshot.year} · ${filters.snapshot.circuit ?? ''} · ${sessionLabel} · ${filters.driverNums.map((number) => data.selectionData.driverMap[number]?.name_acronym ?? `#${number}`).join(' / ')} · L${filters.snapshot.lapNum}`,
      });
    },
    [data.selectionData.driverMap, filters.driverNums, filters.snapshot, sessionLabel],
  );
  const handleEmbedTab = useCallback((tab: Tab) => handleOpenEmbed(tab, null), [handleOpenEmbed]);
  const handleEmbedPanel = useCallback(
    (panelId: string) => handleOpenEmbed('telemetry', panelId),
    [handleOpenEmbed],
  );

  const handlePrint = useCallback(() => {
    setFeedback(copy.masthead.printing);
    window.print();
  }, []);
  const handleToggleSplit = useCallback(() => {
    const next = !splitMode;
    setSplitMode(next);
    setFeedback(next ? copy.masthead.splitEnabled : copy.masthead.splitDisabled);
  }, [splitMode]);
  const handleToggleTheme = useCallback(() => {
    const next = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(next);
    // Only an explicit toggle is persisted, so OS preference keeps applying until then.
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* storage unavailable */
    }
  }, [themeMode]);
  const handleBack = useCallback(() => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      setFeedback(copy.masthead.noHistory);
    }
  }, []);

  // Driver colours (shared with all tab components via DriverProvider)
  // Chart traces use theme-adjusted team colours; markers elsewhere keep the raw colour.
  // The adjustment loops over contrast steps, so each driver is computed once per theme.
  const teamDriverColor = data.viewModel.driverColor;
  const driverColor = useMemo(() => {
    const cache = new Map<number, string>();
    return (driverNumber: number) => {
      let color = cache.get(driverNumber);
      if (color === undefined)
        cache.set(
          driverNumber,
          (color = chartColorForTheme(teamDriverColor(driverNumber), themeMode)),
        );
      return color;
    };
  }, [teamDriverColor, themeMode]);

  return (
    <DriverProvider
      driverNums={data.filters.driverNums}
      driverMap={data.selectionData.driverMap}
      driverColor={driverColor}
    >
      <DashboardShell
        data={data}
        splitMode={splitMode}
        embedMode={embedMode}
        themeMode={themeMode}
        presetName={presetName}
        presetNames={presetNames}
        feedback={feedback}
        embedTitle={embedTitle}
        openDashboardUrl={openDashboardUrl}
        onPresetNameChange={handlePresetNameChange}
        onSavePreset={handleSavePreset}
        onShareTab={handleShareTab}
        onEmbedTab={handleEmbedTab}
        onEmbedPanel={handleEmbedPanel}
        onPrint={handlePrint}
        onToggleSplit={handleToggleSplit}
        onToggleTheme={handleToggleTheme}
        onBack={handleBack}
      />
      {embedDialog && (
        <EmbedDialog
          snapshot={embedDialog.snapshot}
          initialPanel={embedDialog.panel}
          context={embedDialog.context}
          theme={themeMode}
          baseUrl={window.location.origin + window.location.pathname}
          onClose={() => setEmbedDialog(null)}
          onExport={(panel) => {
            setEmbedDialog(null);
            handleOpenComposer(embedDialog.snapshot.tab, panel);
          }}
        />
      )}
      {composer && (
        <EmbedComposer
          initialPanel={composer.panel}
          drafts={composer.drafts}
          emptyMessage={composer.emptyMessage}
          theme={themeMode}
          analysisBase={
            window.location.origin +
            (import.meta.env.VITE_F1STORIES_BUILD === 'true'
              ? '/telemetry/'
              : window.location.pathname)
          }
          legacySnippet={(panel) => composer.legacy(panel)}
          onClose={() => setComposer(null)}
          onLegacy={(snippet) => void copySnippet(snippet, copy.share.legacyIframe)}
        />
      )}
    </DriverProvider>
  );
}
