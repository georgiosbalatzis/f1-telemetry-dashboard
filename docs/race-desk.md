# Race Desk in Telemetry

Telemetry is one of four Race Desk products. The shared architecture lives in [`f1StoriesPage/docs/race-desk-architecture.md`](https://github.com/georgiosbalatzis/f1StoriesPage/blob/main/docs/race-desk-architecture.md).

| Level          | In Telemetry                                                                    | Where                                                                                        |
| -------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Global section | `Δεδομένα` (`aria-current="page"`)                                              | Masthead, `SITE_NAV` in [`src/copy.ts`](../src/copy.ts)                                      |
| Umbrella       | `F1 STORIES / RACE DESK`                                                        | Kicker on the hero rule (not a heading)                                                      |
| Products       | `THE GRID` · `TELEMETRY` · `GHOST CAR` · `TYRES` (`TELEMETRY` current)          | `<nav aria-label="Race Desk" lang="en">`, `RACE_DESK_NAV` in [`src/copy.ts`](../src/copy.ts) |
| Product        | `TELEMETRY.` with `Τηλεμετρία & ανάλυση γύρου`                                  | The page's only `<h1>`                                                                       |
| Analysis views | 4 workspaces (`Τηλεμετρία γύρου`, `Ροή αγώνα`, `Broadcast`, `Αρχείο συνεδρίας`) | Workspace + sub-view strip ([`src/lib/tabLabels.ts`](../src/lib/tabLabels.ts))               |

Two current items at once is intended: `Δεδομένα` in the global navigation and `TELEMETRY` in Race Desk sit at different hierarchy levels.

## Destinations

In `npm run build:f1stories` (`VITE_F1STORIES_BUILD=true`), all four Race Desk links stay on the same origin:

| Product   | f1-stories.gr path | Standalone fallback                            |
| --------- | ------------------ | ---------------------------------------------- |
| THE GRID  | `/standings/`      | `https://f1-stories.gr/standings/`             |
| TELEMETRY | `/telemetry/`      | `import.meta.env.BASE_URL`                     |
| GHOST CAR | `/ghostcar/`       | `https://georgiosbalatzis.github.io/ghostcar/` |
| TYRES     | `/tyres/`          | `https://georgiosbalatzis.github.io/Tyres/`    |

Links open in the same tab with no external-link arrow and pass no dashboard query state (`?theme=`, drivers, session, tab or embed). BetCast is a separate F1 Stories product and stays in the global nav rather than Race Desk.

## Visual rules

Styles live under `.race-desk-nav` in [`src/styles/shell.css`](../src/styles/shell.css): Barlow Condensed 700 at 15px, 44px touch targets, `--text-muted` when inactive, and `--text` with a 3px `--signal` bar on the kicker rule when active. Below 768px the switcher wraps onto its own `--line` sub-rule, and below 401px gap and tracking tighten to fit 320px. `.site-nav` keeps `z-index: 1` so the fixed masthead and mobile menu stay above the switcher.
