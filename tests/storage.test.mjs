/* Unit tests for PWStorage (products/src/core/storage.js), run in jsdom
   with fake-indexeddb. Imported and invoked by run.mjs. */
import { JSDOM } from "jsdom";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = join(__dirname, "..", "products", "src", "core", "storage.js");

function newStorageWindow() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { runScripts: "outside-only" });
  const win = dom.window;
  win.indexedDB = new IDBFactory();
  win.IDBKeyRange = IDBKeyRange;
  win.eval(readFileSync(SRC, "utf8"));
  return win;
}

export async function testStorage(ok, section) {
  console.log("\n=========== core/storage.js ===========");
  const win = newStorageWindow();
  const S = win.PWStorage;

  section("api surface");
  ok(typeof S === "object" && S !== null, "PWStorage global is defined");
  ok(S.DB_NAME === "plainware", "DB_NAME is 'plainware'");
  ok(typeof S.put === "function" && typeof S.get === "function", "has get/put");

  section("put then get round-trips a record");
  await S.put("documents", { id: "current", bizName: "Acme" });
  const got = await S.get("documents", "current");
  ok(got && got.bizName === "Acme", "get returns the put record (got " + JSON.stringify(got) + ")");

  section("get of missing key returns null");
  const missing = await S.get("documents", "nope");
  ok(missing === null, "missing key -> null (got " + JSON.stringify(missing) + ")");

  section("getAll returns all records in a store");
  await S.put("projects", { id: "p1", name: "A" });
  await S.put("projects", { id: "p2", name: "B" });
  const all = await S.getAll("projects");
  ok(all.length === 2, "getAll projects -> 2 (got " + all.length + ")");

  section("del removes a record");
  await S.del("projects", "p1");
  const afterDel = await S.getAll("projects");
  ok(afterDel.length === 1 && afterDel[0].id === "p2", "del removed p1 (left " + JSON.stringify(afterDel.map(r=>r.id)) + ")");

  win.close();
}
