# Plainware Invoice Maker — PWA Verification Checklist

Run these checks in a real browser after building the app. All items must be
checked manually — jsdom cannot install PWAs or go offline.

---

## Step 1: Serve the built app locally

```bash
# Build
node products/theme/build.mjs

# Option A — via Hub (password: changeme, then open Invoice Maker)
node hub/server.mjs
# open http://localhost:8765

# Option B — direct static server rooted at dist/ (cleaner PWA scope)
npx serve products/dist
# open http://localhost:3000/offline-invoice-maker/
```

HTTPS is not required on `localhost`; browsers allow service-worker registration
on localhost without TLS.

---

## Step 2: Manual checklist

Run each check in the browser. Tick the box when confirmed.

- [ ] **Manifest loads** — DevTools → Application → Manifest: `name`, `icons`, and
  `theme_color` are populated with no errors shown.
- [ ] **Service worker activated** — DevTools → Application → Service Workers:
  `sw.js` status is **activated and running**.
- [ ] **Install prompt appears** — the install icon appears in the address bar
  and/or the `#installBtn` button is visible on the landing page. Clicking it
  installs the app as a standalone desktop app with its own window and icon.
- [ ] **Data persists across reload** — create an invoice, reload the page; the
  invoice data is still present (IndexedDB `plainware` → object store `documents`
  → record key `current`).
- [ ] **Offline load** — go offline via DevTools → Network → Offline, then reload;
  the app still loads and is fully usable.
- [ ] **Print / PDF** — File → Print (or `#printBtn`) → "Save as PDF" produces a
  clean, properly formatted document.

---

## Deploy (static hosting)

- Build: `node products/theme/build.mjs` → output in `products/dist/`.
- Cloudflare Pages or GitHub Pages: publish the `products/dist` directory.
- HTTPS is automatic on both → PWA install + service worker work in production.
- On each deploy, bump the SW cache name (`plainware-invoice-vN`) in
  `products/src/offline-invoice-maker/sw.js` so clients pick up the new shell.
- First load needs internet; fully offline thereafter.

---

## Smoke-check results (automated, file-existence only)

Checked at doc-creation time on branch `setup/plainware-pwa-spec`.
A GUI browser is required for the install/offline checks above.

| File | Status |
|------|--------|
| `products/dist/index.html` | present |
| `products/dist/offline-invoice-maker/index.html` | present |
| `products/dist/offline-invoice-maker/manifest.webmanifest` | present |
| `products/dist/offline-invoice-maker/sw.js` | present |
| `products/dist/offline-invoice-maker/icon.svg` | present |

All five files confirmed present. Build output is intact; no server was started
(long-running process would hang the agent).
