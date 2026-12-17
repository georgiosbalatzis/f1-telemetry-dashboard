# Telemetry design tokens

The F1 Stories palette is defined in `styles/editorial.css` in the [F1 Stories repository](https://github.com/georgiosbalatzis/f1StoriesPage). Telemetry keeps a local copy of those core tokens in [`src/styles/tokens.css`](../src/styles/tokens.css) with no runtime dependency on the main-site repository.

[`config/design-tokens.json`](../config/design-tokens.json) records the expected values and the F1 Stories commit they were synced from (`2523a16`).

## Core tokens

| F1 Stories token   | Light     | Dark      | Local aliases                                                                                      |
| ------------------ | --------- | --------- | -------------------------------------------------------------------------------------------------- |
| `--bg-base`        | `#f2eee4` | `#1b1a19` | `--bg`, `--paper`                                                                                  |
| `--bg-surface`     | `#e9e3d6` | `#242321` | `--surface`, `--surface-soft-2`                                                                    |
| `--bg-surface-alt` | `#dfd9ca` | `#2e2c29` | `--surface-soft`, `--surface-avatar`                                                               |
| `--text-primary`   | `#20251f` | `#eee8db` | `--text`, `--text-strong`, `--text-soft`, `--ink`                                                  |
| `--text-secondary` | `#5b6256` | `#b6bbac` | `--text-muted`, `--text-dim`, `--text-faint`, `--chart-axis`, `--chart-axis-soft`, `--line-strong` |
| `--border`         | `#c8c8b9` | `#4b5146` | `--line`, `--chart-grid`                                                                           |
| `--accent`         | `#a82e1c` | `#ff775f` | `--focus`                                                                                          |
| `--signal`         | `#ed4c32` | `#ed4c32` | brand and current-page marks                                                                       |

`--accent-hover`, `--accent-muted`, `--signal-ink`, `--text-inverse-secondary` and `--border-inverse` mirror the main site. Selection and accent borders derive locally from `--accent` with `color-mix()`.

## Data-series colours and fixed surfaces

Measurement and domain inks stay independent of the general UI tokens:

- OpenF1 driver/team colours (darkened in light mode via `chartColorForTheme` to meet 3:1 contrast on paper), gear/RPM/reference traces, and DRS activation.
- Tyre compounds, sector rankings and sector washes, weather series, status tones, gap teal bars, and track map strokes/halos.
- **Fixed-dark panels:** `.gap-card` and `.track-panel` always render on the dark UI palette even on a light page.
- **Fixed colophon & sponsors:** `--colophon-bg` (`#20251f`) / `--colophon-text` (`#e9e3d6`) and `--sponsor-paper` (`#f2eee4`) / `--sponsor-text` (`#5b6256`) stay fixed across themes.

## Focus

Default focus is a 2px `--focus` outline with a 5px offset. Controls inside clipped containers use inset rings (tabs `-4px`, lap-strip bars `-2px`, mobile menu links `-5px`, chart panel actions `-4px`), signal-band links use `--signal-ink`, and light-mode footer links use fixed paper.

## Keeping the copy in sync

`npm run check:tokens` (run in CI) verifies [`src/styles/tokens.css`](../src/styles/tokens.css) against [`config/design-tokens.json`](../config/design-tokens.json): both themes, local aliases, fixed surfaces, and the fixed-dark technical panels. When the main site's tokens change, update `src/styles/tokens.css`, `config/design-tokens.json` and its `sourceRevision` together.
