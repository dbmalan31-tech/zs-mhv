// Minimal IndexedDB wrapper: one key/value store for app state, one store for files (blobs).
const DB_NAME = 'mhv-tracker';
const DB_VERSION = 1;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r instanceof IDBRequest ? r.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export const kvGet = key => tx('kv', 'readonly', s => s.get(key));
export const kvSet = (key, val) => tx('kv', 'readwrite', s => { s.put(val, key); });

// file record: {id, name, type, size, blob, kind:'slip'|'document'|'reference', createdAt, ref:{type,id}}
export const fileGet = id => tx('files', 'readonly', s => s.get(id));
export const filePut = rec => tx('files', 'readwrite', s => { s.put(rec); });
export const fileDel = id => tx('files', 'readwrite', s => { s.delete(id); });
export const fileAll = () => tx('files', 'readonly', s => s.getAll());
export const fileClear = () => tx('files', 'readwrite', s => { s.clear(); });
