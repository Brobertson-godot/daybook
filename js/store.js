// All app data lives in one object, saved to IndexedDB on this device.
// Nothing is sent to a server.
import { DEFAULT_TEMPLATES, PJ_TEMPLATES, SWIM_TEMPLATES, DEFAULT_PLAN } from './data.js';

const clone = x => JSON.parse(JSON.stringify(x));

const DB_NAME = 'daybook', STORE = 'kv', KEY = 'state';

export const state = {};

function defaults() {
  return {
    version: 2,
    profile: null,                       // stats used for the calorie estimate
    settings: { unit: 'lb', rest: 90, autoProg: true, lastBackup: null, pool: '25y', ytKey: '', fdcKey: '', skin: 'logbook', quiet: false },
    goals: { kcal: 2200, p: 160, c: 220, f: 70 },
    foods: [],                           // custom foods, favorites, cached barcode lookups
    savedMeals: [],
    log: [],                             // food diary entries
    templates: clone([...PJ_TEMPLATES, ...DEFAULT_TEMPLATES]),
    sessions: [],                        // finished lifting workouts (with effort and reps-left)
    active: null,                        // lifting workout in progress
    swimTemplates: clone(SWIM_TEMPLATES),
    swims: [],                           // finished pool sessions
    activeSwim: null,                    // pool session in progress
    runs: [],
    videos: [],                          // saved YouTube workouts
    videoLogs: [],                       // finished video workouts
    plan: clone(DEFAULT_PLAN),           // Mon..Sun
    ift: { testDate: null, tests: [], standards: {} },
    daily: {},                           // Fitbit numbers by date: { steps, sleepMin, rhr }
    fitbitActs: [],                      // workouts imported from Fitbit
    weights: [],                         // { date, w }
    restDays: [],                        // dates marked as planned rest
    checkins: [],
  };
}

// Brings older saved data up to the current shape without losing anything.
function migrate(s) {
  if ((s.version || 1) < 2) {
    const have = new Set(s.templates.map(t => t.id));
    s.templates = [...clone(PJ_TEMPLATES).filter(t => !have.has(t.id)), ...s.templates];
    s.version = 2;
  }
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
  state.ift = { ...d.ift, ...(data?.ift || {}) };
  if (data && !data.version) state.version = 1;
  migrate(state);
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
