// Fitbit data import from your own export (Google Takeout or the Fitbit account archive).
// Reads the "Global Export Data" JSON files: steps, sleep, resting heart rate and exercise (including swims).
// Everything is parsed on this device; nothing is uploaded.
import { state, save } from './store.js';
import { today, addDays, fmtDate, n0 } from './util.js';
import { toast, bus } from './ui.js';

const JSZIP_URL = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';

// "12/27/26 07:15:00" → "2026-12-27"
function fbDate(s) {
  const m = String(s || '').match(/^(\d{2})\/(\d{2})\/(\d{2,4})/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[1]}-${m[2]}`;
  const iso = String(s || '').match(/^(\d{4}-\d{2}-\d{2})/);
  return iso ? iso[1] : null;
}
const day = d => (state.daily[d] = state.daily[d] || {});

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.JSZip) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Could not load the zip reader'));
    document.head.appendChild(s);
  });
}

// Returns counts of what was read from one file.
function readJson(name, data, acc) {
  const base = name.split('/').pop().toLowerCase();
  if (!Array.isArray(data)) return false;
  if (/^steps-\d{4}-\d{2}-\d{2}\.json$/.test(base)) {
    const sums = {};
    data.forEach(r => { const d = fbDate(r.dateTime); if (d) sums[d] = (sums[d] || 0) + (+r.value || 0); });
    Object.entries(sums).forEach(([d, v]) => { day(d).steps = v; acc.steps.add(d); });
    return true;
  }
  if (/^sleep-\d{4}-\d{2}-\d{2}\.json$/.test(base)) {
    const sums = {};
    data.forEach(r => { const d = r.dateOfSleep || fbDate(r.endTime); if (d && r.minutesAsleep != null) sums[d] = (sums[d] || 0) + (+r.minutesAsleep || 0); });
    Object.entries(sums).forEach(([d, v]) => { day(d).sleepMin = v; acc.sleep.add(d); });
    return true;
  }
  if (/^resting_heart_rate-\d{4}-\d{2}-\d{2}\.json$/.test(base)) {
    data.forEach(r => { const d = fbDate(r.value?.date || r.dateTime); const v = +r.value?.value; if (d && v > 0) { day(d).rhr = Math.round(v); acc.rhr.add(d); } });
    return true;
  }
  if (/^exercise-\d+\.json$/.test(base)) {
    const have = new Set(state.fitbitActs.map(a => String(a.id)));
    data.forEach(r => {
      const id = String(r.logId ?? `${r.startTime}-${r.activityName}`);
      const d = fbDate(r.startTime);
      if (!d || have.has(id)) return;
      have.add(id);
      const unit = r.distanceUnit ? String(r.distanceUnit).toLowerCase().replace('mile', 'mi').replace('kilometer', 'km').replace(/s$/, '') : '';
      state.fitbitActs.push({
        id, date: d, at: Date.parse(r.startTime) || 0, name: r.activityName || 'Workout',
        minutes: Math.round((+r.duration || +r.activeDuration || 0) / 60000), distance: r.distance ? Math.round(r.distance * 100) / 100 : null, unit,
        lengths: r.swimLengths || null, avgHr: r.averageHeartRate || null, calories: r.calories || null,
      });
      acc.acts++; if (/swim/i.test(r.activityName || '')) acc.swims++;
    });
    return true;
  }
  return false;
}

export async function importFiles(files) {
  const acc = { steps: new Set(), sleep: new Set(), rhr: new Set(), acts: 0, swims: 0, files: 0 };
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      await loadScript(JSZIP_URL);
      const zip = await window.JSZip.loadAsync(f);
      const wanted = Object.values(zip.files).filter(z => !z.dir && /(steps|sleep|resting_heart_rate)-\d{4}-\d{2}-\d{2}\.json$|exercise-\d+\.json$/i.test(z.name));
      for (const z of wanted) {
        try { if (readJson(z.name, JSON.parse(await z.async('string')), acc)) acc.files++; } catch { /* skip unreadable file */ }
      }
    } else if (/\.json$/i.test(f.name)) {
      try { if (readJson(f.name, JSON.parse(await f.text()), acc)) acc.files++; } catch { /* skip */ }
    }
  }
  save();
  return acc;
}

// Most recent day with any Fitbit numbers (today or the last week).
function latestDay() {
  for (let i = 0; i < 8; i++) { const d = addDays(today(), -i); if (state.daily[d] && Object.keys(state.daily[d]).length) return d; }
  return null;
}
const fmtSleep = m => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;

export function fitbitCardHtml() {
  const d = latestDay();
  if (!d) return '';
  const x = state.daily[d];
  return `<section class="panel fitbit"><div class="lbl">Fitbit · ${d === today() ? 'today' : fmtDate(d, { weekday: 'short', month: 'short', day: 'numeric' })}</div>
    <div class="stats3">
      <div class="stat"><span>Steps</span><b>${x.steps != null ? n0(x.steps) : '–'}</b></div>
      <div class="stat"><span>Sleep</span><b>${x.sleepMin != null ? fmtSleep(x.sleepMin) : '–'}</b></div>
      <div class="stat"><span>Resting HR</span><b>${x.rhr ?? '–'}</b><small>bpm</small></div>
    </div></section>`;
}

// 7-day averages for Progress.
export function recoveryHtml() {
  const days = [...Array(7)].map((_, i) => state.daily[addDays(today(), -i)]).filter(Boolean);
  if (!days.length) return '';
  const avg = k => { const v = days.map(x => x[k]).filter(v => v != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const s = avg('sleepMin'), r = avg('rhr'), st = avg('steps');
  return `<section class="block"><div class="lbl">Recovery · Fitbit, last 7 days</div><div class="stats3">
    <div class="stat"><span>Avg sleep</span><b>${s != null ? fmtSleep(Math.round(s)) : '–'}</b></div>
    <div class="stat"><span>Resting HR</span><b>${r != null ? Math.round(r) : '–'}</b><small>bpm</small></div>
    <div class="stat"><span>Avg steps</span><b>${st != null ? n0(st) : '–'}</b></div></div></section>`;
}

export function settingsHtml() {
  const n = Object.keys(state.daily).length;
  return `<section class="panel form">
    <div class="lbl">Fitbit</div>
    <p class="small">Google shut down live Fitbit connections for apps like this in November 2026, so Daybook reads your Fitbit data export instead.</p>
    <ol class="small steps">
      <li>Go to <a href="https://takeout.google.com" target="_blank" rel="noopener">takeout.google.com</a>, choose <b>Deselect all</b>, then tick <b>Fitbit</b>.</li>
      <li>Create the export and download the .zip when Google emails you.</li>
      <li>Import the .zip here. If it's very large, unzip it and pick just the steps, sleep, resting_heart_rate and exercise .json files from "Global Export Data".</li>
    </ol>
    <p class="mono small muted">${n ? `${n} days of Fitbit data · ${state.fitbitActs.length} workouts` : 'Nothing imported yet'}</p>
    <label class="btn" for="fitbit-file">Import Fitbit export</label>
    <input type="file" id="fitbit-file" accept=".zip,.json,application/zip,application/json" multiple data-change="fitbit-import" hidden>
  </section>`;
}

export const actions = {
  'fitbit-import': async el => {
    const files = [...(el.files || [])];
    if (!files.length) return;
    toast('Reading your Fitbit export…');
    try {
      const a = await importFiles(files);
      if (!a.files) toast('No Fitbit steps, sleep, heart rate or exercise files were found in that.');
      else toast(`Imported ${a.steps.size} days of steps, ${a.sleep.size} nights of sleep, ${a.rhr.size} heart-rate days and ${a.acts} workouts (${a.swims} swims).`);
    } catch (e) {
      console.error(e);
      toast('Could not read that file. Try unzipping it and picking the .json files.');
    }
    el.value = '';
    bus.render();
  },
};
