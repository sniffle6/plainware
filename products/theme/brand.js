/* ============================================================
   PLAINWARE — shared brand + theme behavior (single source).
   Injected into every product by theme/build.mjs.

   To rename the whole catalog, change PW_BRAND below.
   To reword the footer line, change PW_TAGLINE below.
   ============================================================ */
(function () {
  "use strict";

  var PW_BRAND   = "Plainware";
  var PW_TAGLINE = "Your data stays on your computer — nobody else's. One payment, no subscriptions, no accounts.";
  var THEME_KEY  = "pw-theme";

  function logoSVG() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">' +
      '<rect x="2" y="2" width="20" height="20" rx="5" fill="var(--accent)"/>' +
      '<rect x="6.5" y="7"  width="11" height="2.2" rx="1.1" fill="var(--accent-ink)"/>' +
      '<rect x="6.5" y="11" width="11" height="2.2" rx="1.1" fill="var(--accent-ink)" opacity=".75"/>' +
      '<rect x="6.5" y="15" width="7"  height="2.2" rx="1.1" fill="var(--accent-ink)" opacity=".5"/>' +
      '</svg>';
  }

  function getTheme() {
    try { return localStorage.getItem(THEME_KEY) || "light"; } catch (e) { return "light"; }
  }
  function applyTheme(t) { document.documentElement.setAttribute("data-theme", t); }
  function setTheme(t) {
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    applyTheme(t); updateToggle(t);
  }
  function updateToggle(t) {
    var b = document.getElementById("pwThemeToggle");
    if (b) { b.textContent = (t === "dark" ? "☀ Light" : "☾ Dark"); b.setAttribute("aria-pressed", t === "dark"); }
  }

  function build() {
    if (document.querySelector(".pw-bar")) return; // idempotent

    var product = document.body.getAttribute("data-product") || "";

    var bar = document.createElement("div");
    bar.className = "pw-bar no-print";
    bar.innerHTML =
      '<div class="pw-brand">' + logoSVG() +
        '<span class="pw-wordmark">' + PW_BRAND + '</span>' +
        (product ? '<span class="pw-sep">/</span><span class="pw-prod">' + product + '</span>' : '') +
      '</div>' +
      '<button class="pw-theme-toggle" id="pwThemeToggle" type="button"></button>';
    document.body.insertBefore(bar, document.body.firstChild);

    var foot = document.createElement("div");
    foot.className = "pw-footer no-print";
    foot.innerHTML = '<strong>' + PW_BRAND + '</strong> &middot; ' + PW_TAGLINE;
    document.body.appendChild(foot);

    document.getElementById("pwThemeToggle").addEventListener("click", function () {
      setTheme(getTheme() === "dark" ? "light" : "dark");
    });
    updateToggle(getTheme());
  }

  applyTheme(getTheme()); // set theme early to avoid a flash
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
