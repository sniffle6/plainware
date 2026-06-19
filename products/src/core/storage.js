/* PWStorage — zero-dependency IndexedDB wrapper for Plainware.
   Inlined into each app at build time (<!-- pw:core -->). Exposes a small
   promise API over one shared database so both apps (same origin) can read
   each other's data. Every record uses keyPath "id". */
(function () {
  "use strict";
  var DB_NAME = "plainware";
  var DB_VERSION = 1;
  var STORES = ["documents", "projects", "entries", "timer", "settings", "meta"];
  var _dbPromise = null;

  function openDB() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        var db = req.result;
        STORES.forEach(function (name) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: "id" });
        });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return _dbPromise;
  }

  function get(store, id) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, "readonly");
        var r = tx.objectStore(store).get(id);
        r.onsuccess = function () { resolve(r.result || null); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }

  function put(store, value) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, "readwrite");
        tx.objectStore(store).put(value);
        tx.oncomplete = function () { resolve(value); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function getAll(store) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, "readonly");
        var r = tx.objectStore(store).getAll();
        r.onsuccess = function () { resolve(r.result || []); };
        r.onerror = function () { reject(r.error); };
      });
    });
  }

  function del(store, id) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(store, "readwrite");
        tx.objectStore(store).delete(id);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function migrateInvoiceFromLocalStorage() {
    return get("meta", "migration-invoice").then(function (m) {
      if (m && m.done) return false;
      var didImport = false;
      try {
        var raw = localStorage.getItem("offline-invoice-maker-v1");
        if (raw) {
          var data = JSON.parse(raw);
          data.id = "current";
          didImport = true;
          // chained puts; resolved below
          return put("documents", data).then(function () {
            var lb = localStorage.getItem("offline-invoice-maker-v1-lastBackup");
            var p = lb ? put("settings", { id: "lastBackup", value: Number(lb) }) : Promise.resolve();
            return p.then(function () { return put("meta", { id: "migration-invoice", done: true }); })
                    .then(function () { return true; });
          });
        }
      } catch (e) { /* ignore corrupt legacy data */ }
      return put("meta", { id: "migration-invoice", done: true }).then(function () { return didImport; });
    });
  }

  globalThis.PWStorage = {
    DB_NAME: DB_NAME, DB_VERSION: DB_VERSION,
    openDB: openDB, get: get, put: put, getAll: getAll, del: del,
    migrateInvoiceFromLocalStorage: migrateInvoiceFromLocalStorage
  };
})();
