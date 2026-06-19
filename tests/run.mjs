/* Headless functional + performance tests for the shipped Plainware products.
   Loads products/dist/<name>/index.html in jsdom and drives the real code paths.
   Dev-only; nothing here ships with a product. Run: npm test (from tests/). */
import { JSDOM, VirtualConsole } from "jsdom";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { testStorage } from "./storage.test.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = join(__dirname, "..", "products", "dist");

let pass = 0, fail = 0;
const fails = [];
function ok(cond, msg) {
  if (cond) { pass++; } else { fail++; fails.push(msg); console.log("    FAIL: " + msg); }
}
function section(t) { console.log("\n— " + t); }

async function newDom(product) {
  const html = readFileSync(join(DIST, product, "index.html"), "utf8");
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => errors.push("jsdomError: " + (e && e.message ? e.message : e)));
  vc.on("error", (...a) => errors.push("console.error: " + a.join(" ")));
  const t0 = Date.now();
  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    url: "https://plainware.test/",
    virtualConsole: vc,
    pretendToBeVisual: true,
    beforeParse(window) {
      window.indexedDB = new IDBFactory();
      window.IDBKeyRange = IDBKeyRange;
      window.URL.createObjectURL = () => "blob:stub";
      window.URL.revokeObjectURL = () => {};
      window.print = () => {};
      window.alert = () => {};
      window.confirm = () => true;
      window.prompt = (m, d) => d;
      window.scrollTo = () => {};
    },
  });
  const initMs = Date.now() - t0;
  await new Promise((res) => {
    if (dom.window.document.readyState === "complete") return res();
    dom.window.addEventListener("load", () => res(), { once: true });
    setTimeout(res, 300); // fallback so the suite can't hang
  });
  return { dom, win: dom.window, doc: dom.window.document, errors, initMs };
}
const $ = (doc, sel) => doc.querySelector(sel);
const $id = (doc, id) => doc.getElementById(id);
function input(win, el, v) { el.value = v; el.dispatchEvent(new win.Event("input", { bubbles: true })); }
function change(win, el, v) { el.value = v; el.dispatchEvent(new win.Event("change", { bubbles: true })); }

/* ============================= INVOICE ============================= */
async function testInvoice() {
  console.log("\n=========== offline-invoice-maker ===========");
  const P = "offline-invoice-maker";

  // load + chrome
  let { win, doc, errors, initMs } = await newDom(P);
  section("load");
  ok(typeof win.indexedDB === "object" && win.indexedDB !== null, "jsdom window has indexedDB");
  ok(errors.length === 0, "no console/script errors on load (" + errors.join(" | ") + ")");
  ok($(doc, ".pw-bar"), "brand bar injected");
  ok($(doc, ".pw-footer") && /Plainware/.test($(doc, ".pw-footer").textContent), "footer shows Plainware");
  ok(/no subscriptions, no accounts/.test($(doc, ".pw-footer").textContent), "footer carries privacy tagline");
  ok($id(doc, "vBizName").textContent.length > 0, "document renders default business name");
  console.log("    init time: " + initMs + "ms");
  win.close();

  // totals math via the real input handlers
  ({ win, doc } = await newDom(P));
  section("totals math (driven through input handlers)");
  const qty = $(doc, '#lineEditor [data-k="qty"]');
  const rate = $(doc, '#lineEditor [data-k="rate"]');
  input(win, qty, "2"); input(win, rate, "50");
  ok($id(doc, "vSubtotal").textContent === "$100.00", "subtotal 2×50 = $100.00 (got " + $id(doc, "vSubtotal").textContent + ")");
  ok($id(doc, "vTotal").textContent === "$100.00", "total with no tax/discount = $100.00");
  input(win, $id(doc, "taxPct"), "10");
  input(win, $id(doc, "discount"), "20");
  // taxable 80, tax 8 => 88
  ok($id(doc, "vTotal").textContent === "$88.00", "total after 10% tax + $20 discount = $88.00 (got " + $id(doc, "vTotal").textContent + ")");
  ok($id(doc, "vTaxRow").style.display !== "none", "tax row visible when tax > 0");
  ok($id(doc, "vDiscountRow").style.display !== "none", "discount row visible when discount > 0");
  win.close();

  // row visibility defaults + add/remove lines
  ({ win, doc } = await newDom(P));
  section("line item add/remove + default row hiding");
  ok($id(doc, "vTaxRow").style.display === "none", "tax row hidden by default (0%)");
  ok($id(doc, "vDiscountRow").style.display === "none", "discount row hidden by default ($0)");
  $id(doc, "addLine").click();
  ok(doc.querySelectorAll("#lineEditor .line-item").length === 2, "add line -> 2 rows");
  doc.querySelector("#lineEditor .line-item .x").click(); // delete first
  ok(doc.querySelectorAll("#lineEditor .line-item").length === 1, "delete -> back to 1 row");
  doc.querySelector("#lineEditor .line-item .x").click(); // delete the last one
  ok(doc.querySelectorAll("#lineEditor .line-item").length === 1, "deleting last row re-adds an empty row (never 0)");
  win.close();

  // doc type + currency + bad input
  ({ win, doc } = await newDom(P));
  section("doc type, currency, garbage input");
  change(win, $id(doc, "docType"), "ESTIMATE");
  ok($id(doc, "vDueLbl").textContent === "Valid until:", "ESTIMATE relabels due date to 'Valid until:'");
  ok($id(doc, "vBillToLbl").textContent === "Prepared for", "ESTIMATE relabels 'Bill to' to 'Prepared for'");
  change(win, $id(doc, "currency"), "£");
  input(win, $(doc, '#lineEditor [data-k="rate"]'), "10");
  ok($id(doc, "vSubtotal").textContent.charAt(0) === "£", "currency change updates symbol");
  ok(typeof win.eval("typeof state") === "string" && win.eval("typeof state") === "object", "global state reachable");
  win.eval("state.items=[{desc:'x',qty:1,rate:'abc'}]; render();");
  ok($id(doc, "vSubtotal").textContent === "£0.00", "non-numeric rate coerces to 0, no NaN (got " + $id(doc, "vSubtotal").textContent + ")");
  win.close();

  // persistence + export
  ({ win, doc, errors } = await newDom(P));
  section("persistence + export");
  input(win, $id(doc, "bizName"), "Acme Co");
  await new Promise((r) => setTimeout(r, 50)); // allow async save to flush
  const savedDoc = await win.PWStorage.get("documents", "current");
  ok(savedDoc && savedDoc.bizName === "Acme Co", "state persisted to IndexedDB documents/current");
  let threw = false;
  try { win.eval("exportData()"); } catch (e) { threw = true; }
  ok(!threw, "exportData() runs without throwing");
  win.close();

  // theme toggle
  ({ win, doc } = await newDom(P));
  section("theme toggle");
  $id(doc, "pwThemeToggle").click();
  ok(doc.documentElement.getAttribute("data-theme") === "dark", "toggle -> dark");
  ok(win.localStorage.getItem("pw-theme") === "dark", "dark theme persisted");
  $id(doc, "pwThemeToggle").click();
  ok(doc.documentElement.getAttribute("data-theme") === "light", "toggle again -> light");
  win.close();

  // data-loss safeguards
  ({ win, doc } = await newDom(P));
  section("data-loss safeguards");
  ok($id(doc, "recoverBanner"), "recovery banner exists");
  ok($id(doc, "recoverBanner").style.display !== "none", "recovery banner shown when no saved data");
  ok(/never/.test($id(doc, "backupInfo").textContent), "backup info starts at 'never'");
  input(win, $id(doc, "bizName"), "Acme");
  ok($id(doc, "recoverBanner").style.display === "none", "saving data hides the recovery banner");
  win.close();
  ({ win, doc } = await newDom(P));
  $id(doc, "recoverDismiss").click();
  ok($id(doc, "recoverBanner").style.display === "none", "dismiss hides the recovery banner");
  win.eval("exportData()");
  await new Promise((r) => setTimeout(r, 50));
  ok(!/never/.test($id(doc, "backupInfo").textContent), "backup info updates after export");
  const lb = await win.PWStorage.get("settings", "lastBackup");
  ok(lb && typeof lb.value === "number", "export records a last-backup timestamp in IndexedDB");
  win.close();

  // hardening: negative inputs and oversized discount
  ({ win, doc } = await newDom(P));
  section("hardening: negative inputs and oversized discount");
  win.eval("state.items=[{desc:'a',qty:-3,rate:10}]; render();");
  ok($id(doc, "vSubtotal").textContent === "$0.00", "negative qty floored to 0 (got " + $id(doc, "vSubtotal").textContent + ")");
  win.eval("state.items=[{desc:'a',qty:1,rate:100}]; state.discount=250; render();");
  ok($id(doc, "vTotal").textContent === "$0.00", "discount over subtotal still totals $0.00");
  ok($id(doc, "vDiscountRow").textContent.indexOf("exceeds") !== -1 || $id(doc, "vDiscount").textContent.indexOf("exceeds") !== -1, "shows an 'exceeds subtotal' warning when over-discounted");
  win.close();

  // install button
  ({ win, doc } = await newDom(P));
  section("install button present and hidden by default");
  ok($id(doc, "installBtn"), "install button exists");
  ok($id(doc, "installBtn").style.display === "none", "install button hidden until beforeinstallprompt");
  win.close();

  // footer monetization links
  ({ win, doc } = await newDom(P));
  section("footer monetization links");
  ok(!!doc.querySelector('a[href^="https://plainware.gumroad.com"]'), "footer tip-jar link has a valid https href");
  ok(!!doc.querySelector('a[href^="https://www.fiverr.com"]'), "footer Fiverr link has a valid https href");
  win.close();

  // performance: 500 line items
  ({ win, doc } = await newDom(P));
  section("performance: 500 line items");
  win.eval("state.items=[]; for(var i=0;i<500;i++) state.items.push({desc:'Item '+i,qty:2,rate:9.99});");
  const t = Date.now(); win.eval("renderLineEditor(); render();"); const ms = Date.now() - t;
  ok($id(doc, "vSubtotal").textContent === "$9,990.00", "500×(2×9.99) subtotal correct ($9,990.00, got " + $id(doc, "vSubtotal").textContent + ")");
  ok(ms < 1000, "render 500 line items < 1000ms (took " + ms + "ms)");
  console.log("    500-item render: " + ms + "ms");
  win.close();
}

/* ============================= TIME TRACKER ============================= */
async function testTracker() {
  console.log("\n=========== offline-time-tracker ===========");
  const P = "offline-time-tracker";

  let { win, doc, errors, initMs } = await newDom(P);
  section("load");
  ok(errors.length === 0, "no console/script errors on load (" + errors.join(" | ") + ")");
  ok($(doc, ".pw-bar"), "brand bar injected");
  ok(/Plainware/.test($(doc, ".pw-footer").textContent), "footer shows Plainware");
  ok($id(doc, "timerDisplay").textContent === "0:00:00", "timer starts at 0:00:00");
  console.log("    init time: " + initMs + "ms");
  win.close();

  // add project -> manual entry -> totals
  ({ win, doc } = await newDom(P));
  section("add project, manual entry, billable totals");
  input(win, $id(doc, "newProjName"), "Web Design");
  input(win, $id(doc, "newProjRate"), "100");
  $id(doc, "addProj").click();
  ok(doc.querySelectorAll("#projList .proj").length === 2, "project added to list (2 total)");
  ok($id(doc, "manualProject").options.length === 2, "project added to manual dropdown");
  const mp = $id(doc, "manualProject");
  change(win, mp, mp.options[mp.options.length - 1].value); // select Web Design
  input(win, $id(doc, "manualH"), "2");
  input(win, $id(doc, "manualM"), "30");
  $id(doc, "addManual").click();
  ok($id(doc, "totalTime").textContent === "2h 30m", "total time 2h 30m (got " + $id(doc, "totalTime").textContent + ")");
  ok($id(doc, "totalAmt").textContent === "$250.00", "billable 2.5h × $100 = $250.00 (got " + $id(doc, "totalAmt").textContent + ")");
  // delete the entry
  const del = $(doc, "#sheetBody [data-del-ent]");
  ok(!!del, "entry has a delete control");
  if (del) del.click();
  ok(/No time logged/.test($id(doc, "sheetBody").textContent), "after delete, week shows empty state");
  win.close();

  // timer start/stop creates an entry
  ({ win, doc, errors } = await newDom(P));
  section("timer start/stop");
  input(win, $id(doc, "newProjName"), "Consulting");
  input(win, $id(doc, "newProjRate"), "120");
  $id(doc, "addProj").click();
  const tp = $id(doc, "timerProject");
  change(win, tp, tp.options[tp.options.length - 1].value);
  $id(doc, "timerToggle").click();
  ok($id(doc, "timerToggle").textContent === "Stop", "timer running -> button says Stop");
  ok(/Tracking:/.test($id(doc, "timerProj").textContent), "shows which project is tracking");
  $id(doc, "timerToggle").click();
  ok($id(doc, "timerToggle").textContent === "Start", "timer stopped -> button says Start");
  ok(win.eval("state.entries.length") === 1, "stopping the timer logged exactly 1 entry");
  ok(win.eval("state.entries[0].minutes") >= 1, "logged entry has >= 1 minute");
  win.close(); // clears the setInterval

  // week navigation
  ({ win, doc } = await newDom(P));
  section("week navigation");
  const wk0 = $id(doc, "weekLabel").textContent;
  $id(doc, "prevWeek").click();
  const wk1 = $id(doc, "weekLabel").textContent;
  ok(wk0 !== wk1, "Prev week changes the week label");
  $id(doc, "thisWeek").click();
  ok($id(doc, "weekLabel").textContent === wk0, "This week returns to current week");
  win.close();

  // CSV export
  ({ win, doc } = await newDom(P));
  section("CSV export");
  let threw = false;
  try { win.eval("exportCSV()"); } catch (e) { threw = true; }
  ok(!threw, "exportCSV() runs without throwing");
  win.close();

  // theme toggle
  ({ win, doc } = await newDom(P));
  section("theme toggle");
  $id(doc, "pwThemeToggle").click();
  ok(doc.documentElement.getAttribute("data-theme") === "dark", "toggle -> dark");
  ok(win.localStorage.getItem("pw-theme") === "dark", "dark persisted (shared key with other products)");
  win.close();

  // data-loss safeguards
  ({ win, doc } = await newDom(P));
  section("data-loss safeguards");
  ok($id(doc, "recoverBanner"), "recovery banner exists");
  ok($id(doc, "recoverBanner").style.display !== "none", "recovery banner shown when no saved data");
  ok(/never/.test($id(doc, "backupInfo").textContent), "backup info starts at 'never'");
  input(win, $id(doc, "newProjName"), "X");
  $id(doc, "addProj").click();
  ok($id(doc, "recoverBanner").style.display === "none", "saving data hides the recovery banner");
  win.close();
  ({ win, doc } = await newDom(P));
  $id(doc, "recoverDismiss").click();
  ok($id(doc, "recoverBanner").style.display === "none", "dismiss hides the recovery banner");
  win.eval("backup()");
  ok(!!win.localStorage.getItem("offline-time-tracker-v1-lastBackup"), "backup records a last-backup timestamp");
  ok(!/never/.test($id(doc, "backupInfo").textContent), "backup info updates after backup");
  win.close();

  // performance: 2000 entries in one week
  ({ win, doc } = await newDom(P));
  section("performance: 2000 entries in current week");
  win.eval("var d=isoDate(new Date()); state.entries=[]; for(var i=0;i<2000;i++) state.entries.push({id:'e'+i,projId:state.projects[0].id,date:d,minutes:30,note:'n'+i});");
  const t = Date.now(); win.eval("renderSheet()"); const ms = Date.now() - t;
  ok($id(doc, "totalTime").textContent === "1000h 00m", "2000×30min = 1000h total (got " + $id(doc, "totalTime").textContent + ")");
  ok(ms < 1500, "render 2000 entries < 1500ms (took " + ms + "ms)");
  console.log("    2000-entry render: " + ms + "ms");
  win.close();
}

try {
  await testStorage(ok, section);
  await testInvoice();
  await testTracker();
} catch (e) {
  console.log("\nHARNESS CRASH: " + (e && e.stack ? e.stack : e));
  process.exitCode = 2;
}

console.log("\n========================================");
console.log("RESULT: " + pass + " passed, " + fail + " failed");
if (fail > 0) { console.log("Failures:\n - " + fails.join("\n - ")); process.exitCode = 1; }
