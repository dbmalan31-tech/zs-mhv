// Free sync between the partners' phones through a Google Apps Script in one partner's Google account.
// Every phone keeps a full offline copy. Changes are merged record by record (newest edit wins),
// and slips/documents are copied to and from a Google Drive folder.
import { state, replaceState, save, onChange, COLLECTIONS, SINGLES, isPristine, deviceId, pref } from './store.js';
import { fileAll, filePut, fileDel, kvGet, kvSet } from './db.js';

const listeners = new Set();
export const onSyncStatus = fn => listeners.add(fn);
let status = { state: 'off', text: 'Sync not set up' };
const setStatus = (st, text, extra = {}) => { status = { state: st, text, ...extra }; listeners.forEach(fn => fn(status)); };
export const syncStatus = () => status;

export const getConfig = () => kvGet('sync');
const setConfig = c => kvSet('sync', c);

// ---------- doc conversion & merge (same rules as sync/Code.gs) ----------
function toDoc(s, fileMetas) {
  const collections = {};
  for (const c of COLLECTIONS) collections[c] = s[c];
  collections.files = fileMetas;
  const singles = {};
  for (const k of SINGLES) singles[k] = s[k];
  return { collections, singles, tombstones: s.tombstones || {} };
}

export function mergeDocs(a, b) {
  const out = { collections: {}, singles: {}, tombstones: { ...(a.tombstones || {}) } };
  for (const [id, t] of Object.entries(b.tombstones || {})) out.tombstones[id] = Math.max(out.tombstones[id] || 0, t);
  for (const n of new Set([...Object.keys(a.collections || {}), ...Object.keys(b.collections || {})])) {
    const map = new Map();
    for (const r of a.collections[n] || []) map.set(r.id, r);
    for (const r of b.collections[n] || []) {
      const ex = map.get(r.id);
      if (!ex) { map.set(r.id, r); continue; }
      const win = (r._u || 0) > (ex._u || 0) ? r : ex;
      const driveId = ex.driveId || r.driveId;
      map.set(r.id, driveId ? { ...win, driveId } : win);
    }
    out.collections[n] = [...map.values()].filter(r => !(out.tombstones[r.id] >= (r._u || 0)));
  }
  for (const k of new Set([...Object.keys(a.singles || {}), ...Object.keys(b.singles || {})])) {
    const x = a.singles?.[k], y = b.singles?.[k];
    out.singles[k] = !x ? y : !y ? x : ((y._u || 0) > (x._u || 0) ? y : x);
  }
  return out;
}

let applying = false;
async function applyDoc(doc) {
  const next = { ...state, tombstones: doc.tombstones || {} };
  for (const c of COLLECTIONS) if (doc.collections[c]) next[c] = doc.collections[c];
  for (const k of SINGLES) if (doc.singles[k]) next[k] = doc.singles[k];
  if (JSON.stringify(toDoc(next, [])) === JSON.stringify(toDoc(state, []))) return false;
  applying = true;
  try { await replaceState(next); } finally { applying = false; }
  return true;
}

// ---------- transport ----------
async function call(cfg, body, timeoutMs = 90000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    // no Content-Type header: a "simple" request that Apps Script accepts from any origin
    const r = await fetch(cfg.url, { method: 'POST', body: JSON.stringify({ ...body, key: cfg.key }), redirect: 'follow', signal: ctl.signal });
    let j;
    try { j = await r.json(); } catch { throw new Error(r.ok ? 'The sync address did not answer like the ZS-MHV sync script' : `Server error ${r.status}`); }
    if (!j.ok) throw new Error(j.error || 'Sync failed');
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('Sync timed out');
    if (e instanceof TypeError) throw new Error('Could not reach the sync server');
    throw e;
  } finally { clearTimeout(t); }
}

const toB64 = blob => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
function fromB64(b64, type) {
  const bin = atob(b64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type });
}
const meta = f => { const { blob, ...m } = f; return { ...m, _u: Date.parse(m.createdAt) || 0 }; };

function driveName(f) {
  const ext = (f.name.match(/\.\w+$/) || [''])[0];
  const clean = s => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').trim();
  if (f.ref?.type === 'expense') {
    const e = state.expenses.find(x => x.id === f.ref.id);
    if (e) return clean(`${e.date} ${e.vendor || e.description || 'expense'} R${Number(e.amount).toFixed(2)}`) + ext;
  }
  if (f.ref?.type === 'document') {
    const d = state.documents.find(x => x.id === f.ref.id);
    if (d) return clean(`${d.name} - ${f.name}`);
  }
  if (f.ref?.type === 'reference') {
    const r = state.refs.find(x => x.id === f.ref.id);
    if (r) return clean(`${r.title} - ${f.name}`);
  }
  return clean(f.name);
}

// ---------- phones that sync ----------
// Each phone keeps one record in the shared 'devices' list: whose phone it is and when it last synced.
// It travels like any other record, so the sync script needs no change.
export function deviceModel() {
  const ua = navigator.userAgent, app = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const kind = /iPad|Macintosh/.test(ua) && navigator.maxTouchPoints > 1 ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : 'Computer';
  const browser = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return app ? `${kind} · Home Screen app` : `${kind}${browser ? ' · ' + browser : ''}`;
}
async function checkIn() {
  const id = deviceId(), me = pref('me'), partnerId = state.partners.some(p => p.id === me) ? me : '';
  const rec = state.devices.find(d => d.id === id) || (state.devices.push({ id }), state.devices[state.devices.length - 1]);
  const before = { ...rec };
  Object.assign(rec, { partnerId, model: deviceModel(), lastSync: Date.now(), firstSeen: rec.firstSeen || Date.now() });
  await save({ quiet: true });
  return async () => { const r = state.devices.find(d => d.id === id); if (!r) return; if (before.lastSync) Object.assign(r, before); else state.devices = state.devices.filter(d => d.id !== id); await save({ quiet: true }); };
}

// ---------- sync ----------
let running = false, again = false;
export async function syncNow() {
  const cfg = await getConfig();
  if (!cfg?.url) { setStatus('off', 'Sync not set up'); return; }
  if (!navigator.onLine) { setStatus('offline', 'Offline. Changes will sync when you have signal', { lastSync: cfg.lastSync }); return; }
  if (running) { again = true; return; }
  running = true; again = false;
  setStatus('syncing', 'Syncing…', { lastSync: cfg.lastSync });
  let undoCheckIn = null;
  try {
    undoCheckIn = await checkIn();
    let files = await fileAll();
    const prevSynced = new Set((await kvGet('syncedFiles')) || []);
    const localIds = new Set(files.map(f => f.id));
    let tombAdded = false;
    for (const id of prevSynced) if (!localIds.has(id) && !state.tombstones[id]) { state.tombstones[id] = Date.now(); tombAdded = true; }
    if (tombAdded) await save({ quiet: true });

    const res = await call(cfg, { action: 'sync', doc: toDoc(state, files.map(meta)) });
    // merge again with whatever changed on this phone while the request was in flight
    const merged = mergeDocs(res.doc, toDoc(state, files.map(meta)));
    await applyDoc(merged);

    const tomb = merged.tombstones;
    const remote = new Map((merged.collections.files || []).map(f => [f.id, f]));
    for (const id of localIds) if (tomb[id]) await fileDel(id);
    files = files.filter(f => !tomb[f.id]);

    const ups = files.filter(f => !remote.get(f.id)?.driveId);
    const downs = [...remote.values()].filter(r => !localIds.has(r.id) && !tomb[r.id] && r.driveId);
    let n = 0;
    for (const f of ups) {
      setStatus('syncing', `Uploading files ${++n}/${ups.length}…`);
      await call(cfg, { action: 'putFile', meta: meta(f), data: await toB64(f.blob), displayName: driveName(f) }, 180000);
    }
    n = 0;
    for (const r of downs) {
      setStatus('syncing', `Downloading files ${++n}/${downs.length}…`);
      const g = await call(cfg, { action: 'getFile', id: r.id }, 180000);
      const { driveId, _u, ...m } = r;
      await filePut({ ...m, type: r.type || g.type, blob: fromB64(g.data, r.type || g.type) });
    }
    if (downs.length) listeners.forEach(fn => fn({ ...status, filesChanged: true }));

    const now = await fileAll();
    await kvSet('syncedFiles', now.map(f => f.id));
    Object.assign(cfg, { lastSync: Date.now(), folderUrl: res.folderUrl || cfg.folderUrl, lastError: '' });
    await setConfig(cfg);
    setStatus('ok', 'Synced', { lastSync: cfg.lastSync, filesChanged: downs.length > 0 });
  } catch (e) {
    console.warn('sync failed', e);
    if (undoCheckIn) await undoCheckIn().catch(() => {});
    cfg.lastError = e.message; await setConfig(cfg);
    setStatus('error', e.message, { lastSync: cfg.lastSync });
  } finally {
    running = false;
    if (again) setTimeout(syncNow, 500);
  }
}

// ---------- setup ----------
export async function connect(url, key) {
  url = url.trim(); key = key.trim();
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1):\d+/.test(url)) throw new Error('The address should start with https://script.google.com/');
  const cfg = { url, key };
  const ping = await call(cfg, { action: 'ping' }, 30000);
  // joining an existing partnership from a fresh phone: take the shared data as-is
  if (!ping.empty && isPristine()) {
    const res = await call(cfg, { action: 'sync', doc: { collections: {}, singles: {}, tombstones: {} } });
    const next = { ...state, tombstones: res.doc.tombstones || {} };
    for (const c of COLLECTIONS) next[c] = res.doc.collections[c] || [];
    for (const k of SINGLES) if (res.doc.singles[k]) next[k] = res.doc.singles[k];
    applying = true;
    try { await replaceState(next); } finally { applying = false; }
  }
  await setConfig({ ...cfg, folderUrl: ping.folderUrl, lastSync: 0 });
  await kvSet('syncedFiles', []);
  await syncNow();
  return ping;
}

export async function disconnect() { await kvSet('sync', null); setStatus('off', 'Sync not set up'); }

// share code: lets partners paste one string instead of a long address + key
export const makeCode = cfg => 'MHV1.' + btoa(unescape(encodeURIComponent(JSON.stringify({ u: cfg.url, k: cfg.key }))));
export function readCode(code) {
  const m = String(code).trim().match(/^MHV1\.(.+)$/);
  if (!m) throw new Error('That is not a ZS-MHV sync code');
  const o = JSON.parse(decodeURIComponent(escape(atob(m[1]))));
  return { url: o.u, key: o.k };
}

// ---------- automatic triggers ----------
let timer = null;
export async function initSync() {
  const cfg = await getConfig();
  if (cfg?.url) setStatus(cfg.lastError ? 'error' : 'ok', cfg.lastError || 'Synced', { lastSync: cfg.lastSync });
  onChange(() => { if (applying) return; clearTimeout(timer); timer = setTimeout(syncNow, 3000); });
  window.addEventListener('online', syncNow);
  window.addEventListener('offline', () => getConfig().then(c => c?.url && setStatus('offline', 'Offline. Changes will sync when you have signal', { lastSync: c.lastSync })));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); });
  setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 3 * 60 * 1000);
  syncNow();
}
