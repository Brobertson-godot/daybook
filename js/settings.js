// Settings: goal setup, targets, units, training options, backup and reset.
import { state, save, flush, replaceState } from './store.js';
import { today, fmtDate, n0 } from './util.js';
import { targetsFromProfile, weightSeries } from './calc.js';
import { ACTIVITY, GOALS } from './data.js';
import { openSheet, closeSheet, setSheet, toast, bus } from './ui.js';
import { settingsHtml as fitbitSettingsHtml } from './fitbit.js';
import { SKINS, applySkin } from './skins.js';
import { feedback } from './feedback.js';

export const VERSION = '1.3.0';
const REPO_URL = 'https://github.com/Brobertson-godot/daybook';

const goalsHint = g => `Protein, carbs and fat add up to ${n0(g.p * 4 + g.c * 4 + g.f * 9)} kcal.`;

export function render() {
  const s = state.settings, g = state.goals;
  const skin = s.skin || 'logbook';
  return `<header class="hd"><div><a href="#today" class="link">‹ Today</a><h1>Settings</h1></div></header>

  <section class="panel form">
    <div class="lbl">Look</div>
    <div class="skins">${SKINS.map(k => `<button type="button" class="skin" data-act="set-skin" data-s="${k.id}" aria-pressed="${skin === k.id}">
      <i style="background:${k.bg};border-bottom:6px solid ${k.bar}"></i><b>${k.name}</b><small>${k.desc}</small></button>`).join('')}</div>
  </section>

  <section class="panel">
    <div class="lbl">Daily targets</div>
    <form data-submit="save-goals" data-input="goals-live" class="form">
      <div class="grid4">
        <label class="field"><span>kcal</span><input class="input" name="kcal" type="number" inputmode="numeric" value="${g.kcal}"></label>
        <label class="field"><span>Protein g</span><input class="input" name="p" type="number" inputmode="numeric" value="${g.p}"></label>
        <label class="field"><span>Carbs g</span><input class="input" name="c" type="number" inputmode="numeric" value="${g.c}"></label>
        <label class="field"><span>Fat g</span><input class="input" name="f" type="number" inputmode="numeric" value="${g.f}"></label>
      </div>
      <p class="muted small" id="goals-hint">${goalsHint(g)}</p>
      <div class="sheet-actions"><button class="btn" type="button" data-act="open-setup">Recalculate from my stats</button><button class="btn primary" type="submit">Save targets</button></div>
    </form>
  </section>

  <section class="panel">
    <div class="lbl">Units</div>
    <div class="seg">${['lb', 'kg'].map(u => `<button type="button" aria-pressed="${s.unit === u}" data-act="set-unit" data-u="${u}">${u === 'lb' ? 'Pounds' : 'Kilograms'}</button>`).join('')}</div>
  </section>

  <section class="panel form">
    <div class="lbl">Training</div>
    <label class="field"><span>Rest timer (seconds)</span><input class="input" id="set-rest" type="number" inputmode="numeric" min="15" step="15" value="${s.rest}" data-change="set-rest"></label>
    <label class="check-row"><input type="checkbox" id="set-autoprog" data-change="set-autoprog" ${s.autoProg !== false ? 'checked' : ''}> Suggest more weight when I hit every set</label>
    <label class="check-row"><input type="checkbox" id="set-sound" data-change="set-sound" ${!s.quiet ? 'checked' : ''}> Sounds and vibration</label>
    <p class="small muted">Clicks when a set is saved, a chime for PRs, and beeps for send-offs and timers. iPhone doesn't let web apps vibrate, so there it's sound only.</p>
  </section>

  ${fitbitSettingsHtml()}

  <section class="panel form">
    <div class="lbl">YouTube search</div>
    <p class="small">Pasting links works without this. To search YouTube inside Daybook, make a free API key (about 100 searches a day):</p>
    <ol class="small steps">
      <li>Open <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noopener">YouTube Data API v3 in Google Cloud</a>, sign in, create a project if asked, and tap <b>Enable</b>.</li>
      <li>Go to <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noopener">Credentials</a>, choose <b>Create credentials → API key</b>.</li>
      <li>Under the key's restrictions, pick <b>Websites</b> and add <span class="mono">https://brobertson-godot.github.io/*</span>, and limit it to the YouTube Data API v3. That keeps anyone else from using it.</li>
      <li>Paste the key here.</li>
    </ol>
    <label class="field"><span>YouTube API key</span><input class="input" id="set-yt-key" type="text" autocomplete="off" spellcheck="false" placeholder="Not set" value="${s.ytKey || ''}" data-change="set-yt-key"></label>
  </section>

  <section class="panel form">
    <div class="lbl">Barcode lookups</div>
    <p class="small">Scans check Open Food Facts first, then the USDA branded-foods database. The USDA part uses a shared demo key that allows only about 30 lookups an hour. A free personal key allows 1,000: sign up at <a href="https://fdc.nal.usda.gov/api-key-signup" target="_blank" rel="noopener">fdc.nal.usda.gov</a>, then paste the key from the email here.</p>
    <label class="field"><span>USDA API key (optional)</span><input class="input" id="set-fdc-key" type="text" autocomplete="off" spellcheck="false" placeholder="Using the demo key" value="${s.fdcKey || ''}" data-change="set-fdc-key"></label>
  </section>

  <section class="panel form">
    <div class="lbl">Backup</div>
    <p class="small">Your data lives only on this device. Export a backup now and then, and always before switching phones or clearing your browser.</p>
    <p class="mono small muted">${s.lastBackup ? `Last backup ${fmtDate(s.lastBackup)}` : 'No backup yet'}</p>
    <div class="sheet-actions">
      <button class="btn" type="button" data-act="export">Export backup</button>
      <label class="btn" for="import-file">Import backup</label>
      <input type="file" id="import-file" accept="application/json,.json" data-change="import-file" hidden>
    </div>
  </section>

  <section class="panel form">
    <div class="lbl">About</div>
    <p class="small">Daybook ${VERSION}. No account and no server: nothing you log leaves this device unless you export it. Food search and barcode lookups use <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>, a free public database.</p>
    <p class="small"><a href="${REPO_URL}" target="_blank" rel="noopener" id="repo-link">Source code on GitHub</a></p>
    <button class="link danger" type="button" data-act="erase">Erase all data on this device</button>
  </section>`;
}

// ---------- Goal setup ----------
let draft = null;
export function openSetup() {
  const p = state.profile || {};
  draft = {
    unit: state.settings.unit, sex: p.sex || 'male', age: p.age || '', heightCm: p.heightCm || '',
    weight: weightSeries().at(-1)?.w || p.weight || '', activity: p.activity || 1.55, goal: p.goal || 'maintain',
  };
  openSheet(setupHtml());
}
function setupHtml() {
  const d = draft, lb = d.unit === 'lb';
  let ft = '', inch = '';
  if (d.heightCm) { const total = Math.round(d.heightCm / 2.54); ft = Math.floor(total / 12); inch = total % 12; }
  const radio = (name, val, label, checked) => `<label><input type="radio" name="${name}" value="${val}" ${checked ? 'checked' : ''}><span>${label}</span></label>`;
  return `<div class="sheet-hd"><h2>Your targets</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <p class="small muted">Estimates your daily calories with the Mifflin-St Jeor formula, then sets protein at 0.8 g per lb of body weight. You can fine-tune the numbers afterwards.</p>
  <form data-submit="save-setup" data-input="setup-preview" id="setup-form" class="form">
    <div class="seg radio" data-change="setup-unit">${radio('unit', 'lb', 'lb and ft', lb)}${radio('unit', 'kg', 'kg and cm', !lb)}</div>
    <fieldset class="field"><span>Sex (used by the formula)</span><div class="seg radio">${radio('sex', 'male', 'Male', d.sex === 'male')}${radio('sex', 'female', 'Female', d.sex === 'female')}</div></fieldset>
    <div class="grid2">
      <label class="field"><span>Age</span><input class="input" name="age" type="number" inputmode="numeric" min="13" max="100" value="${d.age}" required></label>
      <label class="field"><span>Weight (${d.unit})</span><input class="input" name="weight" type="number" inputmode="decimal" step="0.1" min="1" value="${d.weight}" required></label>
    </div>
    ${lb ? `<div class="grid2">
      <label class="field"><span>Height ft</span><input class="input" name="ft" type="number" inputmode="numeric" min="3" max="8" value="${ft}" required></label>
      <label class="field"><span>Height in</span><input class="input" name="in" type="number" inputmode="numeric" min="0" max="11" value="${inch}" required></label></div>`
      : `<label class="field"><span>Height cm</span><input class="input" name="cm" type="number" inputmode="numeric" min="100" max="250" value="${d.heightCm ? Math.round(d.heightCm) : ''}" required></label>`}
    <fieldset class="field"><span>Activity</span><div class="opts">${ACTIVITY.map(([v, l, desc]) => `<label class="opt"><input type="radio" name="activity" value="${v}" ${+d.activity === v ? 'checked' : ''}><span><b>${l}</b><small>${desc}</small></span></label>`).join('')}</div></fieldset>
    <fieldset class="field"><span>Goal</span><div class="opts">${GOALS.map(([v, l, desc]) => `<label class="opt"><input type="radio" name="goal" value="${v}" ${d.goal === v ? 'checked' : ''}><span><b>${l}</b><small>${desc}</small></span></label>`).join('')}</div></fieldset>
    <div class="panel preview" id="setup-preview">${previewHtml(d)}</div>
    <button class="btn primary wide" type="submit">Use these targets</button>
  </form>`;
}
function readSetup(form, unit) {
  const fd = new FormData(form);
  unit = unit || fd.get('unit');
  const heightCm = unit === 'lb' ? ((+fd.get('ft') || 0) * 12 + (+fd.get('in') || 0)) * 2.54 : (+fd.get('cm') || 0);
  return { unit, sex: fd.get('sex'), age: +fd.get('age') || 0, heightCm, weight: +fd.get('weight') || 0, activity: +fd.get('activity') || 1.55, goal: fd.get('goal') || 'maintain' };
}
function previewHtml(d) {
  if (!d.age || !d.heightCm || !d.weight) return '<p class="muted small">Fill in age, height and weight to see your targets.</p>';
  const t = targetsFromProfile(d);
  return `<div class="lbl">Your daily targets</div><p class="mono big">${n0(t.kcal)} kcal</p>
    <p class="mono small">Protein ${t.p} g · Carbs ${t.c} g · Fat ${t.f} g</p>
    <p class="muted small">Your maintenance is about ${n0(t.tdee)} kcal a day.</p>`;
}

export function setUnit(u) {
  if (state.settings.unit === u) return;
  const f = u === 'kg' ? 0.45359237 : 1 / 0.45359237;
  const r = v => (v === '' || v == null ? v : Math.round(+v * f * 10) / 10);
  state.weights.forEach(w => { w.w = r(w.w); });
  state.sessions.forEach(s => s.exercises.forEach(e => e.sets.forEach(x => { x.w = r(x.w); })));
  state.active?.exercises.forEach(e => { e.sets.forEach(x => { x.w = r(x.w); }); e.last?.forEach(x => { x.w = r(x.w); }); if (e.sug) e.sug.w = r(e.sug.w); });
  if (state.profile) { state.profile.weight = r(state.profile.weight); state.profile.unit = u; }
  state.settings.unit = u;
  save();
}

async function exportBackup() {
  state.settings.lastBackup = today();
  await flush();
  const name = `daybook-backup-${today()}.json`;
  const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'Daybook backup' }); bus.render(); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  bus.render(); toast('Backup exported');
}

export const actions = {
  'open-setup': openSetup,
  'setup-preview': form => { const el = document.getElementById('setup-preview'); if (el) el.innerHTML = previewHtml(readSetup(form, draft.unit)); },
  'setup-unit': (el, e) => {
    const form = document.getElementById('setup-form');
    const next = e.target.value, old = draft.unit;
    draft = readSetup(form, old);
    if (draft.weight) draft.weight = Math.round(draft.weight * (next === 'kg' ? 0.45359237 : 1 / 0.45359237) * 10) / 10;
    draft.unit = next;
    setSheet(setupHtml());
  },
  'save-setup': form => {
    const d = readSetup(form, draft.unit);
    if (!d.age || !d.heightCm || !d.weight) return toast('Fill in age, height and weight.');
    setUnit(d.unit);
    const t = targetsFromProfile(d);
    state.profile = d;
    state.goals = { kcal: t.kcal, p: t.p, c: t.c, f: t.f };
    if (!state.weights.some(w => w.date === today())) state.weights.push({ date: today(), w: d.weight });
    save(); closeSheet(); bus.render();
    toast(`Targets set: ${n0(t.kcal)} kcal, ${t.p} g protein`);
  },
  'goals-live': form => {
    const g = { p: +form.p.value || 0, c: +form.c.value || 0, f: +form.f.value || 0 };
    document.getElementById('goals-hint').textContent = goalsHint(g);
  },
  'save-goals': form => {
    state.goals = { kcal: Math.max(800, +form.kcal.value || 0), p: +form.p.value || 0, c: +form.c.value || 0, f: +form.f.value || 0 };
    save(); bus.render(); toast('Targets saved');
  },
  'set-unit': el => { setUnit(el.dataset.u); bus.render(); },
  'set-rest': el => { state.settings.rest = Math.max(15, +el.value || 90); save(); },
  'set-autoprog': el => { state.settings.autoProg = el.checked; save(); },
  'set-sound': el => { state.settings.quiet = !el.checked; save(); if (el.checked) feedback('done'); },
  'set-skin': el => { state.settings.skin = el.dataset.s; applySkin(el.dataset.s); save(); bus.render(); },
  'set-yt-key': el => { state.settings.ytKey = el.value.trim().replace(/[^\w-]/g, ''); save(); toast(state.settings.ytKey ? 'YouTube key saved. Search is on the Train → Videos tab.' : 'YouTube key removed'); },
  'set-fdc-key': el => { state.settings.fdcKey = el.value.trim().replace(/[^\w-]/g, ''); save(); toast(state.settings.fdcKey ? 'USDA key saved' : 'Using the demo key'); },
  'export': exportBackup,
  'import-file': async el => {
    const file = el.files?.[0]; if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || !Array.isArray(data.log) || !Array.isArray(data.sessions)) throw new Error('bad file');
      replaceState(data); await flush(); bus.render();
      toast(`Backup restored: ${data.log.length} food entries, ${data.sessions.length} workouts`);
    } catch {
      toast('That file is not a Daybook backup.');
    }
    el.value = '';
  },
  'erase': async el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to erase everything. This cannot be undone.'; return; }
    replaceState(null); await flush(); location.hash = '#today'; bus.render(); toast('All data erased');
  },
};
