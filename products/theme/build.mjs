/* ============================================================
   PLAINWARE build step (zero dependencies — plain Node).

   Reads each product in  products/src/<name>/index.html,
   inlines the shared tokens + brand, and writes a single
   self-contained, offline file to  products/dist/<name>/.
   Any *.txt, *.webmanifest, *.svg, and sw.js files are copied alongside.

   Run from the products/ folder:   node theme/build.mjs
   ============================================================ */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");      // products/
const SRC  = join(ROOT, "src");
const DIST = join(ROOT, "dist");

const tokens = readFileSync(join(__dirname, "tokens.css"), "utf8");
const brand  = readFileSync(join(__dirname, "brand.js"), "utf8");
const core   = readFileSync(join(__dirname, "..", "src", "core", "storage.js"), "utf8");

mkdirSync(DIST, { recursive: true });

const products = readdirSync(SRC).filter((d) => {
  try { return d !== "core" && statSync(join(SRC, d)).isDirectory(); } catch (e) { return false; }
});

let ok = 0, warned = 0;
for (const name of products) {
  const srcDir = join(SRC, name);
  const outDir = join(DIST, name);
  mkdirSync(outDir, { recursive: true });

  let html = readFileSync(join(srcDir, "index.html"), "utf8");

  if (!html.includes("<!-- pw:tokens -->")) { console.warn("WARN: " + name + " is missing <!-- pw:tokens -->"); warned++; }
  if (!html.includes("<!-- pw:brand -->"))  { console.warn("WARN: " + name + " is missing <!-- pw:brand -->");  warned++; }
  if (!html.includes("<!-- pw:core -->"))   { console.warn("WARN: " + name + " is missing <!-- pw:core -->");   warned++; }

  html = html.replace("<!-- pw:tokens -->", "<style>\n" + tokens + "\n</style>");
  html = html.replace("<!-- pw:brand -->",  "<script>\n" + brand + "\n</script>");
  html = html.replace("<!-- pw:core -->",   "<script>\n" + core + "\n</script>");

  // Safety: shipped files must be fully offline.
  // Only flag resource loads (script/link/img/iframe); plain <a href> links are fine.
  if (/<(?:script|link|img|iframe)[^>]+(?:src|href)\s*=\s*["']https?:/i.test(html)) {
    console.warn("WARN: " + name + " references a remote resource URL — that breaks the offline promise.");
    warned++;
  }

  writeFileSync(join(outDir, "index.html"), html);

  for (const f of readdirSync(srcDir)) {
    const lf = f.toLowerCase();
    if (lf.endsWith(".txt") || lf.endsWith(".webmanifest") || lf.endsWith(".svg") || lf === "sw.js") {
      copyFileSync(join(srcDir, f), join(outDir, f));
    }
  }

  console.log("built  " + name + "  (" + html.length + " bytes)");
  ok++;
}

const landing = readFileSync(join(__dirname, "landing.html"), "utf8");
writeFileSync(join(DIST, "index.html"), landing);
console.log("built  landing page");

console.log("\n" + ok + " product(s) built to /dist" + (warned ? "  — " + warned + " warning(s)" : ""));
