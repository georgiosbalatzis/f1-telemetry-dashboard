# Theme storage

## F1 Stories contract

|                        |                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------ |
| Storage                | `localStorage`, key `f1stories-theme` (shared across f1-stories.gr, Telemetry, Ghost Car and BetCast)  |
| Explicit values        | `light`, `dark`                                                                                        |
| Anything else / absent | Follow `prefers-color-scheme`. Other stored values (such as a sibling app's `auto`) are left untouched |
| Written                | Only when the reader presses the theme toggle                                                          |

Each app owns how it paints the resolved theme. Telemetry sets `data-theme="light|dark"` on `<html>`.

## Resolution order

[`public/theme-init.js`](../public/theme-init.js) runs blocking from `index.html` before first paint so the page never flashes the wrong theme. `readInitialThemeMode` in [`DashboardContainer.tsx`](../src/components/shell/DashboardContainer.tsx) repeats the same order for React state:

1. `?theme=light|dark` — applies to the current view only; never stored. Used by embeds and shared links.
2. `localStorage.getItem('f1stories-theme')` when it is `light` or `dark`.
3. OS `prefers-color-scheme`.
4. `light` (paper) fallback.

Legacy key migration: if `f1stories-theme` is absent and `f1-telemetry-dashboard:theme` holds `light` or `dark`, it is copied to `f1stories-theme`. The old key is then removed.

The address bar does not carry `?theme=` outside embeds, so reloads and bookmarks follow the stored choice. Storage failures (blocked storage, `SecurityError`) are swallowed and fall back to the OS preference.

## Origins

`localStorage` is per origin. Because Telemetry is served from `https://f1-stories.gr/telemetry/`, it shares `f1stories-theme` directly with the rest of f1-stories.gr: a choice made on any page applies to the others on their next load.

## Not supported

- No live listener for OS theme changes while the page is open; the OS preference is read on load.
- No `storage`-event sync between open tabs; other tabs pick up changes on reload.

Tests: [`ThemeInit.test.ts`](../tests/components/ThemeInit.test.ts) runs `public/theme-init.js` directly, and [`VisualWorkflow.test.tsx`](../tests/components/VisualWorkflow.test.tsx) covers the toggle and React initialization.
