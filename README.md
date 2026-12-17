# F1 Telemetry Dashboard

Telemetry dashboard for [f1-stories.gr/telemetry/](https://f1-stories.gr/telemetry/). It pulls session data from [OpenF1](https://openf1.org/docs) directly in the browser and plots speed, throttle and brake, DRS, gear and RPM traces, a GPS track map, race positions, intervals, tyre strategy, team radio, race control messages, weather, and lap classification.

The season, Grand Prix, session, lap, drivers (up to four) and active tab stay in the query string, so copying the URL shares the exact view.

## Local setup

Node 22 is expected (`.nvmrc`).

```sh
npm ci
npm run dev
```

`npm run ci` runs the Prettier check, design-token check, ESLint (zero warnings), TypeScript typecheck, Vite build, and Vitest. `npm run build` outputs a standalone build in `dist/` and copies the static Singapore 2026 Q3 report from `content/hamilton-singapore-2026/`. `npm run build:f1stories` builds for `/telemetry/` plus the Shadow DOM interactive figure bundle in `dist/interactive/`.

Browser floor: Safari / iOS 16.4+, Chrome and Edge 111+, Firefox 128+ (Tailwind CSS v4 plus `color-mix()`, `:has()` and `aspect-ratio`).

## Deployment

f1-stories.gr pulls a pinned commit of this repo, runs `npm run build:f1stories`, and serves the output at `https://f1-stories.gr/telemetry/`.

The old `georgiosbalatzis.github.io/f1-telemetry-dashboard/` URL now redirects there. [`config/pages-mode.json`](config/pages-mode.json) is set to `"legacy-redirects"`, so [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs `npm run build:legacy-redirects` and publishes client-side redirect pages ([`scripts/legacy-redirects.mjs`](scripts/legacy-redirects.mjs)) that keep the path, query string and hash. Static figures and datasets stay reachable at their old paths.

If you ever need to roll f1-stories.gr back to a build without `/telemetry/`, switch `"mode"` in `config/pages-mode.json` back to `"app"` first so readers do not loop between the two hosts.

## Article embeds

The in-app embed composer exports a `.f1embed.json` bundle with light/dark SVGs and the underlying snapshot data, so articles render charts with no live OpenF1 requests. Optional interactive inspection loads `dist/interactive/` inside a Shadow DOM.

Adding `?embed=1` to any dashboard URL (plus an optional `#panel-id` hash for a single panel) still works for iframe embeds and strips the site header and footer. The iframe posts `{ type: 'f1s-telemetry:resize', height }` to its parent when its height changes, and accepts `{ type: 'f1s-telemetry:measure' }` or `{ type: 'f1s-telemetry:theme', theme: 'light' | 'dark' }` from the hosting origin.

## Docs

- [Design tokens](docs/design-tokens.md) and [`config/design-tokens.json`](config/design-tokens.json)
- [Theme storage](docs/theme.md)
- [Race Desk navigation](docs/race-desk.md)
