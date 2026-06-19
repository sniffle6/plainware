# Plainware — project guide for Claude

Plainware is a one-person, money-making micro-software business. Two strands:

1. **Offline-first tools** sold buy-once / honor-system, no subscription, no accounts:
   - **Offline Invoice & Estimate Maker** — invoices/estimates/quotes, line items, tax/discount, logo, print-to-PDF.
   - **Offline Time Tracker & Timesheet** — projects+rates, live timer, manual entry, weekly timesheet, CSV export.
2. **Fiverr "Custom AI Assistant" service gig** (`gigs/`) — the higher-ticket revenue engine ($45–$300/order). The tools are free lead-gen + tip jar that feed it.

## Current direction (see the spec)
The tools are being moved from double-click single-file HTML to **installable PWAs** hosted on free static hosting (Cloudflare/GitHub Pages): app-like, offline after first load, no install warning, no app-store, no subscription. Storage moves `localStorage → IndexedDB` (shared origin → cross-app "send hours to invoice" handoff). v1 is **unlocked / honor-system** (no license gate) with an architecture seam for an optional Pro tier later.
Authoritative design: `docs/superpowers/specs/2026-06-19-plainware-pwa-design.md`.

## Layout
- `products/src/<name>/index.html` — **source of truth.** Edit here, never edit `dist/`.
- `products/dist/<name>/` — **generated** build output (what ships / gets hosted). Do not hand-edit.
- `products/theme/` — shared `tokens.css`, `brand.js`, and `build.mjs` (the build step).
- `hub/server.mjs` — tiny zero-dep local server; serves `products/dist` over `http://localhost` (a secure context, so PWA service workers/install work for local testing).
- `tests/` — dev-only jsdom harness (`run.mjs`) that loads the **built** dist files and drives real code paths.
- `gigs/` — Fiverr service listing copy.
- `docs/superpowers/specs/` — design specs.

## Commands
- **Build** (inlines tokens+brand, writes `dist/`): `node products/theme/build.mjs`
- **Test** (build first — tests read `dist/`): `cd tests && npm install && npm test`
- **Dev serve** (localhost, PWA-capable): `node hub/server.mjs`  → http://localhost:8765 (set `HUB_PASSWORD`)

## Conventions
- **Zero runtime dependencies.** Vanilla HTML/CSS/JS, no frameworks, no CDN/remote URLs (the build warns on any remote `src`/`href` — it breaks the offline promise).
- Shared logic lives in a `core/` layer (storage, brand, print, future license); apps stay thin.
- The build replaces `<!-- pw:tokens -->` and `<!-- pw:brand -->` markers — keep them in every `src` file.
- **TDD for logic-bearing code** (money math, time/duration, week grouping, CSV/JSON escaping, IndexedDB CRUD/migrations). UI/manifest/SW: manual + smoke test. jsdom has no IndexedDB — use `fake-indexeddb` in tests.

## Working rules (always)
- **Always give a candid engineering opinion.** Don't just execute — name risks, cheaper/simpler alternatives, and when a request is the wrong call. Truth over agreement.
- **Always end with concrete next steps.**
- **Always keep "make money" in mind.** Weigh effort vs. realistic revenue, prefer the shortest path to first dollars, and flag when effort is disproportionate to a product's ceiling. The tools are a low-ceiling trickle; the Fiverr service is the real income — optimize accordingly.
