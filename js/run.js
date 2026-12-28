// Runs: easy, tempo, intervals, long, and the 1.5-mile test (which can also go into the IFT tracker).
import { state, save } from './store.js';
import { uid, today, esc, fmtDate, n1, mmss, startOfWeek } from './util.js';
import { RUN_TYPES } from './data.js';
import { openSheet, closeSheet, toast, bus } from './ui.js';
import { parseTime, fmtTime } from './swim.js';
import { EFFORT_TEXT } from './effort.js';

const MI = 1.609344;
export const distUnit = () => (state.settings.unit === 'kg' ? 'km' : 'mi');
// Runs are stored in miles; shown in the user's unit.
const toShow = mi => (distUnit() === 'km' ? mi * MI : mi);
const fromShow = v => (distUnit() === 'km' ? v / MI : v);
const pace = r => (r.mi ? r.sec / toShow(r.mi) : null);

export function landingHtml() {
  const u = distUnit(), wk = startOfWeek(today());
  const week = state.runs.filter(r => r.date >= wk);
  const tests = state.runs.filter(r => r.runType === '1.5-mile test').sort((a, b) => a.sec - b.sec);
  const hist = [...state.runs].sort((a, b) => b.at - a.at).slice(0, 30);
  return `<div class="row-actions"><button class="btn primary" data-act="log-run">Log a run</button>
    <button class="btn" data-act="log-run" data-type="1.5-mile test">1.5-mile test</button></div>
  <section class="block"><div class="lbl">This week</div>
    <div class="stats3">
      <div class="stat"><span>Distance</span><b>${n1(toShow(week.reduce((a, r) => a + (r.mi || 0), 0)))}</b><small>${u}</small></div>
      <div class="stat"><span>Runs</span><b>${week.length}</b></div>
      <div class="stat"><span>Best 1.5 mi</span><b>${tests[0] ? fmtTime(tests[0].sec) : '–'}</b></div>
    </div></section>
  <section class="block"><div class="lbl">Run history</div>
    ${hist.length ? hist.map(r => `<button class="entry" data-act="run-detail" data-id="${r.id}"><span class="e-name">${esc(r.runType)} run${r.note ? ` · ${esc(r.note)}` : ''}
      <small>${fmtDate(r.date)}${r.effort ? ` · effort ${r.effort}/10` : ''}${r.reps ? ` · ${r.reps} × ${r.repM} m${r.repSec ? ` avg ${fmtTime(r.repSec)}` : ''}` : ''}</small></span>
      <span class="mono small">${r.mi ? `${n1(toShow(r.mi))} ${u} · ` : ''}${fmtTime(r.sec)}${pace(r) ? ` · ${mmss(pace(r))}/${u}` : ''}</span></button>`).join('')
      : '<p class="empty">Logged runs show up here.</p>'}
  </section>`;
}

export function openRun(type = 'Easy', note = '') {
  const u = distUnit(), test = type === '1.5-mile test';
  openSheet(`<div class="sheet-hd"><h2>Log a run</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <form data-submit="run-save" class="form" data-input="run-live">
    <div class="seg radio wrap">${RUN_TYPES.map(t => `<label><input type="radio" name="type" value="${t}" ${t === type ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
    <div class="grid2">
      <label class="field"><span>Distance (${u})</span><input class="input" name="dist" type="number" inputmode="decimal" step="0.01" min="0" value="${test ? n1(toShow(1.5)) : ''}"></label>
      <label class="field"><span>Time</span><input class="input" name="time" type="text" inputmode="decimal" placeholder="${test ? '9:45' : '25:00'}" required></label>
    </div>
    <div class="grid3">
      <label class="field"><span>Interval reps</span><input class="input" name="reps" type="number" inputmode="numeric" min="0" placeholder="4"></label>
      <label class="field"><span>Rep meters</span><input class="input" name="repM" type="number" inputmode="numeric" min="0" placeholder="400"></label>
      <label class="field"><span>Avg rep</span><input class="input" name="repTime" type="text" inputmode="decimal" placeholder="1:35"></label>
    </div>
    <p class="small muted" id="run-pace">Time can be typed as 25:00, 25.00 or 2500.</p>
    <fieldset class="field"><span>How hard was it?</span>
      <div class="scale10 radio">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<label><input type="radio" name="effort" value="${n}"><span>${n}</span></label>`).join('')}</div>
      <p class="small muted" id="run-effort-text">Rate the whole run.</p></fieldset>
    <label class="field"><span>Note</span><input class="input" name="note" value="${esc(note)}" autocomplete="off"></label>
    <label class="check-row"><input type="checkbox" name="toIft" ${test ? 'checked' : ''}> Also add to the IFT tracker (1.5-mile tests only)</label>
    <label class="field"><span>Date</span><input class="input" name="date" type="date" value="${today()}" max="${today()}"></label>
    <button class="btn primary wide" type="submit">Save run</button>
  </form>`);
}

export const actions = {
  'log-run': el => openRun(el.dataset.type || 'Easy', el.dataset.note || ''),
  'run-live': form => {
    const fd = new FormData(form), sec = parseTime(fd.get('time')), d = +fd.get('dist');
    const p = document.getElementById('run-pace');
    if (p) p.textContent = sec && d ? `Pace ${mmss(sec / d)} per ${distUnit()}` : 'Time can be typed as 25:00, 25.00 or 2500.';
    const e = +fd.get('effort'), et = document.getElementById('run-effort-text');
    if (et && e) et.textContent = `${e} · ${EFFORT_TEXT[e]}`;
  },
  'run-save': form => {
    const fd = new FormData(form), sec = parseTime(fd.get('time'));
    if (!sec) return toast('Enter the run time, like 25:00.');
    const effort = +fd.get('effort') || null, type = fd.get('type'), date = fd.get('date') || today();
    const r = {
      id: uid(), date, at: Date.now(), runType: type, mi: fromShow(+fd.get('dist') || 0), sec, effort,
      load: effort ? effort * Math.round(sec / 60) : null, note: String(fd.get('note') || '').trim(),
      reps: +fd.get('reps') || null, repM: +fd.get('repM') || null, repSec: parseTime(fd.get('repTime')),
    };
    state.runs.push(r);
    if (fd.get('toIft') && type === '1.5-mile test') state.ift.tests.push({ id: uid(), date, run: sec, note: 'From run log' });
    save(); closeSheet(); bus.render();
    toast(`Run saved${type === '1.5-mile test' ? ` · 1.5 mi in ${fmtTime(sec)}` : ''}`);
  },
  'run-detail': el => {
    const r = state.runs.find(x => x.id === el.dataset.id); if (!r) return;
    const u = distUnit();
    openSheet(`<div class="sheet-hd"><div><div class="eyebrow">${fmtDate(r.date, { weekday: 'long', month: 'short', day: 'numeric' })}</div><h2>${esc(r.runType)} run</h2></div><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
      <div class="stats3"><div class="stat"><span>Distance</span><b>${r.mi ? n1(toShow(r.mi)) : '–'}</b><small>${u}</small></div>
        <div class="stat"><span>Time</span><b>${fmtTime(r.sec)}</b></div><div class="stat"><span>Pace</span><b>${pace(r) ? mmss(pace(r)) : '–'}</b><small>per ${u}</small></div></div>
      ${r.reps ? `<p class="small">${r.reps} × ${r.repM} m${r.repSec ? `, average ${fmtTime(r.repSec)}` : ''}</p>` : ''}
      ${r.note ? `<p class="small">${esc(r.note)}</p>` : ''}
      <button class="link danger" data-act="run-delete" data-id="${r.id}">Delete this run</button>`);
  },
  'run-delete': el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to delete'; return; }
    state.runs = state.runs.filter(r => r.id !== el.dataset.id); save(); closeSheet(); bus.render(); toast('Run deleted');
  },
};
