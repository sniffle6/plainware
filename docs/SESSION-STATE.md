# Plainware — Session State (continuation handoff)

**As of:** 2026-06-19 · **Branch:** `main` · **Repo:** https://github.com/sniffle6/plainware (public)

This file is a resume point so work can continue on another machine. No secrets are stored here (see Security).

---

## TL;DR — where we are

- **Invoice Maker** is built, reviewed, merged to `main`, and **deployed live** as an installable offline PWA.
  - Landing: https://sniffle6.github.io/plainware/
  - App: https://sniffle6.github.io/plainware/offline-invoice-maker/
- **Gumroad product created (as a DRAFT)** via API: "Offline Invoice & Estimate Maker", name-your-price (min $0, suggested $5), the `.zip` attached, auto-delivery configured.
  - Store: https://plainwaretools.gumroad.com · Product id: `ydiLnpU0XMxjwkWnDppCmg==` · Draft URL: https://plainwaretools.gumroad.com/l/zjhqpd
- **BLOCKED on publishing:** Gumroad requires a payout method connected before a product can go live. See Next Steps.

---

## Next steps (in order)

1. **[USER] Connect a payout method** in Gumroad → **Settings → Payments** (bank account *or* PayPal; also fills basic identity/tax info). This is the only thing blocking publish, and only the account owner can do it.
2. **Publish the product** once payments are connected — either click **Publish** in the Gumroad dashboard, or call `PUT https://api.gumroad.com/v2/products/ydiLnpU0XMxjwkWnDppCmg==/enable` with an `edit_products`-scoped token.
3. **(Optional) Add a cover image** to the Gumroad product — a screenshot of the invoice maker. Bare products convert worse. SVG isn't accepted; needs JPG/PNG/GIF (square ≥600×600 for thumbnail).
4. **(Optional) Point the footer "Support" link directly at the product** (`/l/zjhqpd`) instead of the store root, for a cleaner buy path. Edit `products/src/offline-invoice-maker/index.html` footer + `products/theme/landing.html`, rebuild, push.
5. **[SECURITY] Revoke/regenerate the Gumroad OAuth token + app secret** used this session (Settings → Advanced → Applications). They were shared in chat. They are **not** in this repo and must never be committed.

---

## How the buy/deliver flow works (already done — nothing to build)

Gumroad handles the entire pipeline for the digital product: buyer names their price → checks out (Gumroad runs payment + receipts + tax) → Gumroad **automatically delivers the attached `.zip`** (download link, receipt email, library access). No server, no per-sale work. The free hosted PWA stays free; Gumroad is the optional "name your price / support + download the standalone file" path.

---

## Project layout & commands

- **Source of truth:** `products/src/<app>/index.html` — edit here, never `products/dist/` (generated).
- Shared: `products/src/core/storage.js` (IndexedDB `PWStorage`), `products/theme/{tokens.css,brand.js,build.mjs,landing.html}`.
- **Build:** `node products/theme/build.mjs` (inlines core/tokens/brand, emits `products/dist/` + landing + PWA assets).
- **Test:** `cd tests && npm install && npm test` (jsdom + fake-indexeddb; currently 81 passing). Build first — tests read `dist/`.
- **Dev serve (PWA-capable, localhost):** `node hub/server.mjs`.
- **Deploy:** push to `main` → `.github/workflows/deploy-pages.yml` builds and publishes `products/dist` to GitHub Pages. Pages was enabled with `build_type=workflow`.

## Key docs in repo

- Design spec: `docs/superpowers/specs/2026-06-19-plainware-pwa-design.md`
- Implementation plan (Plan 1): `docs/superpowers/plans/2026-06-19-invoice-maker-pwa.md`
- Manual PWA verification + deploy notes: `docs/superpowers/plans/invoice-pwa-verification.md`
- Working rules: `CLAUDE.md` (always give an engineering opinion, suggest next steps, keep "make money" in mind)

---

## What shipped (Invoice Maker PWA, Plan 1)

IndexedDB storage (`PWStorage`) with one-time localStorage→IndexedDB migration · build-time `core/` inlining via `<!-- pw:core -->` · web app manifest + SVG icon + versioned service worker (offline shell) · custom install prompt + first-run welcome · invoice hardening (negative qty/rate floored, over-discount warning) · landing/catalog page · monetization footer (now pointing at `plainwaretools.gumroad.com`).

Quality gates caught + fixed two real bugs: recovery-banner-hidden-on-save-failure, and Unicode curly-quotes breaking the footer links.

## Deferred / not done

- **Plan 2 — Time Tracker PWA:** scoped in the spec, **not built.** Reuses `core/`; needs the agreed fixes: inline editable entry date/project, overnight-timer date handling, and per-entry `rateSnapshot` so deleting/renaming a project doesn't rewrite history.
- **Fiverr "Custom AI Assistant" gig** (`gigs/custom-ai-assistant-gig.txt`): the research's pick for the actual income engine (tools are a low-ceiling trickle/funnel). Not yet listed on Fiverr.
- Minor findings (test-coverage niceties, un-awaited `deferredPrompt.prompt()`, pre-existing logo-import XSS) are non-blocking; logged historically in the SDD run.

---

## Security

A Gumroad OAuth application (id/secret) and an `edit_products` access token were used this session to create the product via API. **They were shared in chat and must be revoked/regenerated** (Settings → Advanced → Applications). They are intentionally **not** recorded in this repo — never commit Gumroad tokens (the repo is public).
