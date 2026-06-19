/* Plainware Hub — a tiny local server that serves all owned products behind
   one catalog password. Zero dependencies (Node built-ins only).

   Run:   node server.mjs            (localhost only — safe, single machine)
          node server.mjs --lan      (also reachable from other devices on your LAN)
   Env:   HUB_PORT (default 8765), HUB_PASSWORD (default "changeme")

   NOTE: LAN mode serves over plain HTTP — the password is sent in the clear,
   so only enable it on a network you trust. This is a localhost-first proof. */
import http from "node:http";
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, extname, dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import os from "node:os";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PRODUCTS_DIR = resolve(__dirname, "..", "products", "dist");
const PORT = Number(process.env.HUB_PORT || 8765);
const LAN = process.argv.includes("--lan") || process.env.HUB_LAN === "1";
const HOST = LAN ? "0.0.0.0" : "127.0.0.1";
const PASSWORD = process.env.HUB_PASSWORD || "changeme";

// Password is kept only as a scrypt hash; we never store the plaintext.
const SALT = crypto.randomBytes(16);
const PW_HASH = crypto.scryptSync(PASSWORD, SALT, 32);
function checkPassword(p) {
  try {
    const h = crypto.scryptSync(String(p), SALT, 32);
    return crypto.timingSafeEqual(h, PW_HASH);
  } catch (e) { return false; }
}

const sessions = new Set();
function newSession() { const t = crypto.randomBytes(24).toString("base64url"); sessions.add(t); return t; }
function cookies(req) {
  const out = {};
  (req.headers.cookie || "").split(";").forEach((c) => {
    const i = c.indexOf("="); if (i > 0) out[c.slice(0, i).trim()] = c.slice(i + 1).trim();
  });
  return out;
}
function authed(req) { const c = cookies(req); return c.hub_session && sessions.has(c.hub_session); }

const TYPES = { ".html": "text/html; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".json": "application/json", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };

function products() {
  if (!existsSync(PRODUCTS_DIR)) return [];
  return readdirSync(PRODUCTS_DIR).filter((d) => {
    try { return statSync(join(PRODUCTS_DIR, d)).isDirectory() && existsSync(join(PRODUCTS_DIR, d, "index.html")); }
    catch (e) { return false; }
  });
}
const titleCase = (s) => s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function send(res, code, type, body, headers = {}) { res.writeHead(code, { "Content-Type": type, ...headers }); res.end(body); }

function loginPage(msg) {
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Plainware Hub — Sign in</title><style>
body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f7;color:#1c2333;display:grid;place-items:center;height:100vh;margin:0}
.card{background:#fff;border:1px solid #e4e7ec;border-radius:12px;box-shadow:0 1px 3px rgba(16,24,40,.1);padding:28px;width:300px}
h1{font-size:16px;margin:0 0 4px}p{color:#6b7280;font-size:12px;margin:0 0 16px}
input{width:100%;padding:10px;border:1px solid #e4e7ec;border-radius:8px;font-size:14px;box-sizing:border-box;margin-bottom:10px}
button{width:100%;padding:10px;border:0;border-radius:8px;background:#2f6f6b;color:#fff;font-weight:600;cursor:pointer}
.err{color:#b42318;font-size:12px;margin-bottom:10px}</style>
<div class=card><h1>Plainware Hub</h1><p>Enter your catalog password.</p>
${msg ? `<div class=err>${msg}</div>` : ""}
<form method=POST action=/login><input type=password name=password placeholder=Password autofocus>
<button type=submit>Unlock</button></form></div>`;
}

function libraryPage() {
  const tiles = products().map((p) =>
    `<a class=tile href="/p/${encodeURIComponent(p)}/"><div class=dot></div><div><div class=name>${titleCase(p)}</div><div class=sub>Open &rsaquo;</div></div></a>`
  ).join("");
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Plainware Hub</title><style>
body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f5f7;color:#1c2333;margin:0;padding:24px}
.bar{max-width:760px;margin:0 auto 18px;display:flex;justify-content:space-between;align-items:center}
h1{font-size:18px;margin:0}.bar a{font-size:12px;color:#6b7280;text-decoration:none}
.grid{max-width:760px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
.tile{display:flex;gap:10px;align-items:center;background:#fff;border:1px solid #e4e7ec;border-radius:12px;padding:16px;text-decoration:none;color:inherit;box-shadow:0 1px 3px rgba(16,24,40,.08)}
.dot{width:34px;height:34px;border-radius:8px;background:#2f6f6b;flex:0 0 auto}
.name{font-weight:700;font-size:14px}.sub{color:#6b7280;font-size:12px}</style>
<div class=bar><h1>Plainware Hub</h1><a href=/logout>Sign out</a></div>
<div class=grid>${tiles || "<p>No products found.</p>"}</div>`;
}

function serveProduct(req, res, pathname) {
  const rel = decodeURIComponent(pathname.slice("/p/".length));
  const parts = rel.split("/");
  const product = parts.shift();
  let sub = parts.join("/");
  if (sub === "" || sub.endsWith("/")) sub += "index.html";
  const baseDir = resolve(PRODUCTS_DIR, product);
  const target = resolve(baseDir, sub);
  // path-traversal guards
  if (baseDir !== PRODUCTS_DIR && !baseDir.startsWith(PRODUCTS_DIR + sep)) return send(res, 403, "text/plain", "Forbidden");
  if (target !== baseDir && !target.startsWith(baseDir + sep)) return send(res, 403, "text/plain", "Forbidden");
  if (!existsSync(target) || !statSync(target).isFile()) return send(res, 404, "text/plain", "Not found");
  send(res, 200, TYPES[extname(target).toLowerCase()] || "application/octet-stream", readFileSync(target));
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, "http://x").pathname;

  if (req.method === "POST" && pathname === "/login") {
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 1e4) req.destroy(); });
    req.on("end", () => {
      const pw = new URLSearchParams(body).get("password") || "";
      if (checkPassword(pw)) {
        const t = newSession();
        send(res, 302, "text/plain", "", { "Set-Cookie": `hub_session=${t}; HttpOnly; SameSite=Strict; Path=/`, "Location": "/" });
      } else {
        send(res, 401, "text/html; charset=utf-8", loginPage("Wrong password. Try again."));
      }
    });
    return;
  }
  if (pathname === "/login") return send(res, 200, "text/html; charset=utf-8", loginPage(""));
  if (pathname === "/logout") {
    const c = cookies(req); if (c.hub_session) sessions.delete(c.hub_session);
    return send(res, 302, "text/plain", "", { "Set-Cookie": "hub_session=; Max-Age=0; Path=/", "Location": "/login" });
  }

  if (!authed(req)) return send(res, 302, "text/plain", "", { "Location": "/login" });
  if (pathname === "/" || pathname === "") return send(res, 200, "text/html; charset=utf-8", libraryPage());
  if (pathname.startsWith("/p/")) return serveProduct(req, res, pathname);
  send(res, 404, "text/plain", "Not found");
});

server.listen(PORT, HOST, () => {
  console.log(`Plainware Hub on http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
  if (LAN) {
    const nets = os.networkInterfaces();
    for (const k in nets) for (const n of nets[k]) if (n.family === "IPv4" && !n.internal) console.log(`  On your network: http://${n.address}:${PORT}`);
    console.log("  LAN mode: anyone on this network with the password can reach your products.");
  }
  console.log("listening"); // readiness marker
});
