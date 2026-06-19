# Plainware PWA Migration — Design Spec

**Date:** 2026-06-19
**Status:** Draft for review
**Scope:** Convert the two Plainware tools from double-click single-file HTML into installable, offline-first **PWAs** with a shared core and IndexedDB storage. Build the **Invoice Maker** end-to-end first as the template, then the **Time Tracker** (with its agreed fixes).

---

## 1. Goals & non-goals

**Goals**
- Make the tools feel like real products: installable to the desktop (own icon + window), offline after first load.
- Zero recurring cost, no app-store, no install/SmartScreen warning. Hosted on free static hosting.
- Replace `localStorage` with **IndexedDB** for durability and a shared-origin cross-app data handoff.
- Ship the two agreed Time Tracker fixes + minor invoice hardening.
- Keep the project's ethos: zero runtime dependencies, vanilla, fully offline.

**Non-goals (v1)**
- **No license gate / DRM.** v1 is fully unlocked, honor-system. (Architecture keeps a seam for an optional Pro tier later — see §8.)
- No accounts, no cloud sync, no server-side anything.
- No native desktop (Tauri) build. No macOS-specific work.
- No framework rewrite.

## 2. Monetization context (why this shape)
The hosted PWA is effectively free to anyone with the URL, so revenue does **not** come from gating access. It comes from:
1. **Pay-what-you-want / tip jar** — non-blocking "Support this tool" link (Gumroad) in each app's footer.
2. **Funnel** — the tools build audience + credibility for the higher-ticket Fiverr AI service (the real income engine); footer plugs the service.
3. **Optional Pro later** — upsell extras (multi-currency, recurring invoices, branded themes) without locking the free base.

This is a deliberate, low-effort posture: the tools are a trickle + lead-gen; the Fiverr gig is the money.

## 3. Architecture

One origin (e.g. `tools.plainware.com`), two independently-installable PWAs sharing a core:

```
/                       landing page (links both apps + buy/support links)
/invoice/               Invoice & Estimate Maker  — manifest, SW, installable
/time/                  Time Tracker & Timesheet  — manifest, SW, installable
/core/                  shared modules
  storage.js            IndexedDB wrapper (open/migrate, get/put/getAll/delete)
  brand.js, tokens.css  existing theme (unchanged)
  print.js              shared print-to-PDF helper (factored out of the apps)
  license.js            STUB in v1 (always "licensed"); seam for future Pro
/icons/                 maskable PWA icon set generated from the brand
```

Same origin ⇒ both apps share one IndexedDB database, enabling the "send this week's hours → invoice" handoff with no export step. Each app has its own `manifest.webmanifest` (own `start_url`, `scope`, icon) so each installs as a distinct app.

**Isolation boundaries** (each unit: clear purpose, defined interface, independently testable):
- `core/storage.js` — the only code that talks to IndexedDB. Apps call `get/put/getAll/delete/tx`; never touch `indexedDB` directly.
- `core/print.js` — takes a DOM node / print root, handles the print stylesheet + `window.print()`.
- `core/license.js` — `isLicensed()` returns `true` in v1. Single choke point for a future Pro check.
- App modules (`invoice`, `time`) — UI + domain logic only; depend on core via the interfaces above.

## 4. Build & hosting

- Extend `products/theme/build.mjs` to emit a `dist/` containing: both apps (tokens+brand inlined as today), `core/` assets, per-app `manifest.webmanifest`, per-app service worker, the icon set, and the landing page.
- The build keeps the existing offline guard (warn on any remote `src`/`href`).
- Service worker is **versioned** (cache name carries a build hash/version) so updates invalidate cleanly; strategy = cache-first for the app shell, with a version bump on each deploy.
- **Hosting:** Cloudflare Pages or GitHub Pages (free, free HTTPS). Deploy = push `dist/`.
- **Local dev:** `node hub/server.mjs` serves `dist/` over `http://localhost` (secure context → SW + install testable locally).

## 5. Data model — IndexedDB database `plainware` (versioned via `onupgradeneeded`)

Object stores (keyPath `id` unless noted):
- `documents` — invoices/estimates/quotes: `{id, type, number, issueDate, dueDate, business{name,logo,contact}, billTo, lineItems[{desc,qty,rate}], taxPct, discount, currency, notes, totalsSnapshot, updatedAt}`
- `projects` — `{id, name, client, rate, color, archived:false}`
- `entries` — time entries: `{id, projectId, projectName, rateSnapshot, date(localISO yyyy-mm-dd), minutes, note, source:'timer'|'manual', createdAt}`
- `timer` — singleton (`id:'current'`): `{projectId, startMs}` or empty
- `settings` — singleton: business defaults, UI prefs, theme, tip-jar dismissals
- `meta` — singleton: `{schemaVersion}`

**Design improvements baked in:**
- `entries.rateSnapshot` + `projectName` are captured at entry creation, so renaming/deleting/archiving a project never rewrites historical billable totals (fixes the auditor's silent-zeroing bug). Project delete becomes **archive** (`archived:true`), preserving history.
- A one-time **migration on first run**: if `localStorage` keys from the old single-file apps exist, import them into IndexedDB, then mark migrated. (Protects any existing users.)

## 6. Time Tracker fixes (agreed)
1. **Inline editable entries** replace the stacked `prompt()` dialogs — edit **hours, note, date, and project** directly in a row. (Auditor #1.)
2. **Overnight / wrong-day fix:** timer stop stamps the **start** date by default; every entry's date is freely editable afterward, so a cross-midnight or wrong-day entry is one correction away. (Auditor #2.)
3. **Invoice hardening (carried over):** reject negative qty/rate; warn when discount exceeds subtotal instead of silently showing $0. (Auditor #3.)

## 7. PWA / packaging layer
- Per app: `manifest.webmanifest` — `name`, `short_name`, `description`, `display:'standalone'`, `theme_color`/`background_color` from brand, `start_url`, `scope`, icon set (incl. maskable).
- Service worker per app scope: precache the app shell on install; serve cache-first offline; versioned cache cleanup on `activate`.
- **Install UX:** capture `beforeinstallprompt`, show a custom "Install app" button; hide when already installed.
- **First-run welcome** screen (what it is, that it's offline + private, optional support link). No license entry in v1.
- Landing page at `/` linking both apps + support/Fiverr links (doubles as the SEO/discovery surface).

## 8. Licensing seam (deferred, not built in v1)
- `core/license.js` exposes `isLicensed()` → hardcoded `true` in v1, plus `getEntitlements()` → all-on.
- Future Pro (if pursued): Ed25519-signed keys verified offline via Web Crypto; the app embeds the public key, keys generated by a Node tool from the private key. **Not implemented now** — only the call sites route through `core/license.js` so adding it later is additive.

## 9. Testing strategy
- Reuse/extend the existing `tests/run.mjs` jsdom harness.
- **Add `fake-indexeddb`** (jsdom has no IndexedDB) so storage code runs headless.
- TDD for logic-bearing units: invoice money math (tax/discount/currency), time durations + week grouping + billable totals, CSV/JSON escaping, `core/storage.js` CRUD + the `onupgradeneeded` migration, and the localStorage→IndexedDB import.
- Smoke-level checks for manifest validity and SW registration; full install/offline behavior verified manually via the Hub over localhost.
- Keep the existing perf tests (500 line items, 2000 entries) green against the new storage layer.

## 10. Build order
1. **Invoice Maker, end-to-end** as the PWA template: `core/storage.js` + `core/print.js` + manifest + SW + build changes + hosting + tests. Proves the entire stack.
2. **Time Tracker**: reuse `core/`, add the two fixes + rate-snapshot model, its manifest/SW, tests.
3. Landing page + deploy + tip-jar/Fiverr footer links.

## 11. Risks & mitigations
- **IndexedDB in tests** — mitigated by `fake-indexeddb`.
- **SW update/caching staleness** — versioned cache names + activate cleanup; document a hard-refresh path.
- **First load requires internet** (accepted tradeoff) — after first load it's fully offline; communicate on the landing page.
- **No purchase gate** (accepted) — revenue via tip jar + funnel; Pro seam preserved.
- **Scope creep** — v1 explicitly excludes license, sync, Tauri, macOS, frameworks.

## 12. Open questions
- Final hosting choice (Cloudflare Pages vs GitHub Pages) — decide at deploy time; no code impact.
- Domain/origin name (affects manifest `scope`/`start_url`) — placeholder `tools.plainware.com` until confirmed.
