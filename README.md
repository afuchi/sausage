# Exile Companion

A mobile-friendly companion for Path of Exile 2: plan builds away from your PC, export them to the game, and (once GGG approves an app) see your characters.

> This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Layout

| Path | What it is |
|---|---|
| `packages/shared` | `.build` types + validator, PoE2 tree code (v7) codec, tree-code ⇄ `.build` mapping, stat totals, tests |
| `apps/server` | Express API: OAuth 2.1 + PKCE login, token refresh, GGG API client, mock mode |
| `apps/web` | React + Vite PWA: overview, local saved builds, personal Codex, build editor with skills, support gems and equipment slots, passive-tree node finder and viewer, stat totals, character list |

## GitHub Pages

The web app can be hosted at `https://afuchi.github.io/sausage/`.

The `Deploy GitHub Pages` workflow builds the frontend, downloads the official passive-tree export during CI, and deploys the static output when changes reach `main`. If Pages has not been enabled for this repository, select **Settings → Pages → Build and deployment → Source: GitHub Actions**.

GitHub Pages does not run the Express API. Without a separately hosted API, the build workshop, local saved builds, Codex, and passive-tree tools work in local-only mode; account OAuth and character sync remain unavailable. To connect an API later, configure the frontend build with `VITE_API_BASE_URL` pointing to its HTTPS origin and configure the API OAuth redirect URI and CORS/cookie settings for the Pages domain.

## Run it

```bash
npm install
npm run fetch-tree    # downloads GGG's official PoE2 passive tree export (5 MB, gitignored)
cp apps/server/.env.example apps/server/.env   # MOCK_POE=1 by default
npm run dev:server    # http://localhost:8787
npm run dev:web       # http://localhost:5173
npm test              # shared package tests
npm run typecheck
```

## What GGG's API allows (checked against the official docs, Dec 2026)

- Read-only snapshots. No guild admin, chat, store, or private-league writes. Those remain a pitch to GGG.
- **New application registrations are currently closed.** Until that changes, run with `MOCK_POE=1`.
- Confidential clients need an **HTTPS redirect URI on a domain you own** (no localhost/IPs), so use a tunnel for dev.
- Every request needs `User-Agent: OAuth {clientId}/{version} (contact: {email})`.
- Obey `X-Rate-Limit-*` / `Retry-After`. Too many 4xx responses gets the app restricted.
- Never put client secrets in code or in the browser. Refresh tokens stay server-side.
- Don't reverse-engineer endpoints outside the docs (Terms of Use 7i).
- Show the "not affiliated" notice (it's in the footer).

Docs: https://www.pathofexile.com/developer/docs

## The game bridge

The Build Planner loads `*.build` JSON files (docs, File Formats, Build Planner). Players can upload them at pathofexile2.com/my-account/builds or drop them in the game's `BuildPlanner` folder. That is the official way to get plans from a phone into the game, on any platform. The format is marked experimental; re-check it each patch.

## Local workspace data

Saved builds and Codex records are currently stored in the browser that created them. Both libraries can be exported to and imported from JSON backups, so they can be moved between browsers manually. This is intentionally local-first for now; records do not sync automatically across browsers or devices.

## Passive tree data

Source: GGG's official export, https://github.com/grindinggear/poe2-skilltree-export (`data.json`). Each node has a numeric `skill` hash (used in tree share codes) and a string `id` (used in `.build` files), which is what makes the conversion possible. Re-run `npm run fetch-tree` after every patch, since hashes can change between versions.

Known limits:
- The share code's ascendancy byte is undocumented, so the ascendancy is inferred from the allocated nodes. Codes generated from a build file write `0` there.
- The viewer draws straight edges and plain dots (no sprites or arcs yet).
- `.build` has no field for attribute choice, so "Allocate as Dexterity" is added as hover text.

## Roadmap

1. Improve planner feedback with point budgets, path validation for passive removals, and attribute/weapon-set choices.
2. Richer passive-tree presentation with node tooltips, arc edges, and sprites from the export's `assets/`.
3. Searchable gem and item metadata using a community dataset, after verifying its licence and update process.
4. Account-backed storage for builds and Codex records, with a proper database and user ownership.
5. Shareable guides, follows, and Web Push notifications.
6. Character snapshot cards / wallpapers from `/character/poe2` data.
