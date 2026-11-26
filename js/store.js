// Journal data: a copy in this browser, synced to the private repo when connected.
import { uid, debounce, addDays, today } from './util.js';
import * as gh from './github.js';
import { getBlob as localBlob, putBlob, delBlob } from './blobs.js';
import { bytesToBase64 } from './github.js';

const DB_KEY = 'edgebook.db.v1', CONN_KEY = 'edgebook.conn', PREF_KEY = 'edgebook.prefs', PENDING_KEY = 'edgebook.pending';
export const DATA_PATH = 'data.json';
const COLLECTIONS = ['trades', 'days'];

export const DEFAULT_SETTINGS = {
  updatedAt: '', demoBalance: 100000, liveBalance: 0, maxTrades: 0,
  mistakes: ['FOMO entry', 'Moved stop', 'Took partials', 'Overtraded', 'Revenge trade', 'Chased entry', 'Ignored a rule', 'Exited early'],
};

const blank = () => ({ version: 1, trades: [], days: [], settings: { ...DEFAULT_SETTINGS } });

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

let db = read(DB_KEY, null) || blank();
let status = 'local', statusText = '';
const listeners = new Set();
const remoteListeners = new Set();

export const onStatus = fn => listeners.add(fn);
export const onRemoteChange = fn => remoteListeners.add(fn);
export const syncStatus = () => ({ status, statusText });
function setStatus(s, text = '') { status = s; statusText = text; listeners.forEach(f => f()); }

function ensureDefaults() { db.settings = { ...DEFAULT_SETTINGS, ...db.settings }; }
ensureDefaults();

// ---- Reading ----
export const list = coll => db[coll].filter(r => !r.deleted);
export const get = (coll, id) => db[coll].find(r => r.id === id && !r.deleted) || null;
export const settings = () => db.settings;
export const hasData = () => list('trades').length > 0;
export const snapshot = () => JSON.parse(JSON.stringify(db));

// ---- Writing ----
const stamp = () => new Date().toISOString();
function persist() {
  if (!write(DB_KEY, db)) setStatus('error', 'This device is out of storage');
}
const scheduleSync = debounce(() => sync(), 2000);
function touched() { persist(); scheduleSync(); }

export function save(coll, rec) {
  rec.id = rec.id || uid();
  rec.updatedAt = stamp();
  const i = db[coll].findIndex(r => r.id === rec.id);
  if (i >= 0) db[coll][i] = rec; else db[coll].push(rec);
  touched();
  return rec;
}
// Deleted records stay as markers, otherwise the other device would bring them back.
export function remove(coll, id) {
  const rec = db[coll].find(r => r.id === id);
  if (rec) { for (const k of Object.keys(rec)) if (k !== 'id') delete rec[k]; rec.deleted = true; rec.updatedAt = stamp(); }
  touched();
}
export function saveSettings(patch) {
  db.settings = { ...db.settings, ...patch, updatedAt: stamp() };
  touched();
}
// A backup adds to what is here, so nothing logged since it was made is lost. It also brings back
// records deleted here, with a new time so the next sync doesn't delete them again.
export function restore(data) {
  const t = stamp(), back = { settings: data.settings || {} };
  for (const c of COLLECTIONS) {
    back[c] = (data[c] || []).map(r => !r.deleted && db[c].some(x => x.id === r.id && x.deleted) ? { ...r, updatedAt: t } : r);
  }
  db = mergeDb(db, back);
  ensureDefaults();
  touched();
}

// ---- Merging two copies ----
// Record by record, the newest edit wins, so edits on two devices don't erase each other.
export function mergeDb(a, b) {
  const out = blank();
  for (const c of COLLECTIONS) {
    const m = new Map();
    for (const r of [...(a[c] || []), ...(b[c] || [])]) {
      const cur = m.get(r.id);
      if (!cur || (r.updatedAt || '') > (cur.updatedAt || '')) m.set(r.id, r);
    }
    out[c] = [...m.values()].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  }
  const sa = a.settings || {}, sb = b.settings || {};
  out.settings = { ...DEFAULT_SETTINGS, ...((sb.updatedAt || '') > (sa.updatedAt || '') ? sb : sa) };
  return out;
}

// ---- Connection ----
export const connection = () => read(CONN_KEY, null);
export async function connect(conn) {
  await gh.checkRepo(conn);
  write(CONN_KEY, conn);
  return sync();
}
export function disconnect() { localStorage.removeItem(CONN_KEY); setStatus('local'); }

// ---- Screenshots ----
const pending = () => read(PENDING_KEY, []);
export async function addShot(path, blob) {
  await putBlob(path, blob);
  write(PENDING_KEY, [...pending(), path]);
  scheduleSync();
}
export async function removeShot(path) {
  await delBlob(path);
  write(PENDING_KEY, pending().filter(p => p !== path));
  const c = connection();
  if (c) gh.deleteFile(c, path, 'Remove screenshot').catch(() => {});
}
export async function shot(path) {
  const cached = await localBlob(path);
  if (cached) return cached;
  const c = connection();
  if (!c) return null;
  const blob = await gh.getBlob(c, path);
  await putBlob(path, blob);
  return blob;
}
async function pushShots(c) {
  for (const path of pending()) {
    const blob = await localBlob(path);
    if (blob) {
      const content = bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
      const sha = await gh.getSha(c, path);
      await gh.putBase64(c, path, content, sha, 'Add screenshot');
    }
    write(PENDING_KEY, pending().filter(p => p !== path));
  }
}

// ---- Sync ----
let syncing = false, again = false;
export async function sync() {
  const c = connection();
  if (!c) return setStatus('local');
  if (syncing) { again = true; return; }
  syncing = true;
  setStatus('syncing');
  try {
    await pushShots(c);
    for (let attempt = 0; ; attempt++) {
      const remote = await gh.getText(c, DATA_PATH);
      const theirs = remote ? JSON.parse(remote.text) : blank();
      const merged = mergeDb(db, theirs);
      const text = JSON.stringify(merged);
      if (text !== JSON.stringify(mergeDb(db, db))) {
        db = merged; ensureDefaults(); persist();
        remoteListeners.forEach(f => f());
      }
      if (remote && text === JSON.stringify(mergeDb(theirs, theirs))) break;
      try {
        await gh.putText(c, DATA_PATH, text, remote?.sha, 'Update journal');
        break;
      } catch (e) {
        // Someone else saved between our read and write: read again and re-merge.
        if ((e.status === 409 || e.status === 422) && attempt < 3) continue;
        throw e;
      }
    }
    setStatus('synced');
  } catch (e) {
    if (e.status === 0) setStatus('offline', 'Saved on this device, will sync when back online');
    else if (e.status === 401) setStatus('error', 'GitHub rejected the key. Add a new one in Settings.');
    else setStatus('error', e.message);
  } finally {
    syncing = false;
    if (again) { again = false; sync(); }
  }
}

// ---- Device preferences (not synced) ----
// lastSymbol and lastQty pre-fill the next new trade.
const prefs = { view: 'dollars', preset: 'all', from: '', to: '', accountId: 'demo', lastSymbol: 'MNQ', lastQty: 1, ...read(PREF_KEY, {}) };
export const pref = k => prefs[k];
export function setPref(k, v) { prefs[k] = v; write(PREF_KEY, prefs); }
// Demo or Live. Trades saved before the switch existed belong to Demo.
export const account = () => (prefs.accountId === 'live' ? 'live' : 'demo');
export const isLive = t => t.accountId === 'live';

export function dateRange() {
  const t = today();
  const firstOfMonth = t.slice(0, 8) + '01';
  switch (prefs.preset) {
    case '7d': return [addDays(t, -6), t];
    case '30d': return [addDays(t, -29), t];
    case '90d': return [addDays(t, -89), t];
    case 'month': return [firstOfMonth, t];
    case 'lastMonth': return [addDays(firstOfMonth, -1).slice(0, 8) + '01', addDays(firstOfMonth, -1)];
    case 'year': return [t.slice(0, 4) + '-01-01', t];
    case 'custom': return [prefs.from, prefs.to];
    default: return ['', ''];
  }
}
