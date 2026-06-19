/* Self-test for the Plainware Hub: spawns the server and exercises the real
   auth + serving flow over HTTP. Dev-only. Run: node selftest.mjs */
import { spawn } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PORT = 8799, PW = "test1234";
let pass = 0, fail = 0; const fails = [];
const ok = (c, m) => { if (c) pass++; else { fail++; fails.push(m); console.log("  FAIL: " + m); } };

function req(method, path, { cookie, body } = {}) {
  return new Promise((resolve) => {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (body != null) { headers["Content-Type"] = "application/x-www-form-urlencoded"; headers["Content-Length"] = Buffer.byteLength(body); }
    const r = http.request({ host: "127.0.0.1", port: PORT, path, method, headers }, (res) => {
      let b = ""; res.on("data", (d) => (b += d)); res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: b }));
    });
    r.on("error", () => resolve({ status: 0, headers: {}, body: "" }));
    if (body != null) r.write(body);
    r.end();
  });
}

const child = spawn(process.execPath, [join(__dirname, "server.mjs")], { env: { ...process.env, HUB_PORT: String(PORT), HUB_PASSWORD: PW } });
let buf = "";
const ready = new Promise((resolve) => { child.stdout.on("data", (d) => { buf += d; if (buf.includes("listening")) resolve(); }); });
child.stderr.on("data", (d) => (buf += d));

const t0 = Date.now();
await ready;

try {
  let r = await req("GET", "/");
  ok(r.status === 302 && /\/login/.test(r.headers.location || ""), "unauthenticated / redirects to /login (got " + r.status + ")");

  r = await req("GET", "/login");
  ok(r.status === 200 && /Plainware Hub/.test(r.body), "login page renders");

  r = await req("POST", "/login", { body: "password=nope" });
  ok(r.status === 401, "wrong password rejected (got " + r.status + ")");

  r = await req("POST", "/login", { body: "password=" + PW });
  const setc = (r.headers["set-cookie"] || [])[0] || "";
  const cookie = setc.split(";")[0];
  ok(r.status === 302 && /hub_session=/.test(setc), "correct password sets a session cookie (got " + r.status + ")");

  r = await req("GET", "/", { cookie });
  ok(r.status === 200 && /Offline Invoice Maker/.test(r.body) && /Offline Time Tracker/.test(r.body), "library lists both owned products");

  r = await req("GET", "/p/offline-invoice-maker/", { cookie });
  ok(r.status === 200 && /Invoice/.test(r.body) && /Plainware/.test(r.body), "serves the invoice product when authed");

  r = await req("GET", "/p/offline-time-tracker/", { cookie });
  ok(r.status === 200 && /Time Tracker/.test(r.body), "serves the time tracker when authed");

  r = await req("GET", "/p/offline-invoice-maker/", {});
  ok(r.status === 302, "product requires auth without a cookie (got " + r.status + ")");

  r = await req("GET", "/p/offline-invoice-maker/..%2f..%2fhub%2fserver.mjs", { cookie });
  ok(r.status === 403 || r.status === 404, "path traversal is blocked (got " + r.status + ")");
} catch (e) {
  console.log("selftest error:", e);
}

const ms = Date.now() - t0;
child.kill();
console.log("\nHub self-test: " + pass + " passed, " + fail + " failed  (" + ms + "ms over real HTTP)");
if (fail) { console.log(" - " + fails.join("\n - ")); process.exitCode = 1; }
