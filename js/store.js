// All app data lives in one object, saved to IndexedDB on this device.
// Nothing is sent to a server.
import { DEFAULT_TEMPLATES } from './data.js';

const DB_NAME = 'daybook', STORE = 'kv', KEY = 'state';

export const state = {};

function defaults() {
  return {
    version: 1,
    profile: null,                       // stats used for the calorie estimate
    settings: { unit: 'lb', rest: 90, autoProg: true, lastBackup: null },
    goals: { kcal: 2200, p: 160, c: 220, f: 70 },
    foods: [],                           // custom foods, favorites, cached barcode lookups
    savedMeals: [],
    log: [],                             // food diary entries
    templates: JSON.parse(JSON.stringify(DEFAULT_TEMPLATES)),
    sessions: [],                        // finished workouts
    active: null,                        // workout in progress
    weights: [],                         // { date, w }
    restDays: [],                        // dates marked as planned rest
    checkins: [],
  };
}

let dbPromise;
function openDb() {
  if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function idbGet() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction(STORE).objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idbPut(value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function replaceState(data) {
  for (const k of Object.keys(state)) delete state[k];
  const d = defaults();
  Object.assign(state, d, data || {});
  state.settings = { ...d.settings, ...(data?.settings || {}) };
  state.goals = { ...d.goals, ...(data?.goals || {}) };
}

export async function load() {
  let data = null;
  try { data = await idbGet(); }
  catch { try { data = JSON.parse(localStorage.getItem(DB_NAME) || 'null'); } catch { data = null; } }
  replaceState(data);
  try { navigator.storage?.persist?.(); } catch { /* optional */ }
}

let timer;
export function save() { clearTimeout(timer); timer = setTimeout(flush, 200); }
export async function flush() {
  clearTimeout(timer);
  const snapshot = JSON.parse(JSON.stringify(state));
  try { await idbPut(snapshot); }
  catch { try { localStorage.setItem(DB_NAME, JSON.stringify(snapshot)); } catch { /* storage full or blocked */ } }
}

window.addEventListener('pagehide', flush);
