// IFT tracker (Air Force Special Warfare Initial Fitness Test, formerly the PAST).
// Minimums vary between sources, so every number here is editable and labelled "confirm with your recruiter".
import { state, save } from './store.js';
import { uid, today, esc, fmtDate, daysBetween } from './util.js';
import { IFT_EVENTS } from './data.js';
import { openSheet, closeSheet, toast, bus, lineChart } from './ui.js';
import { parseTime, fmtTime } from './swim.js';

export const std = key => ({ ...IFT_EVENTS.find(e => e.key === key), ...(state.ift.standards[key] || {}) });
const vals = key => state.ift.tests.filter(t => t[key] != null && t[key] !== '').sort((a, b) => (a.date < b.date ? -1 : 1));

function best(e) {
  const v = vals(e.key);
  if (!v.length) return null;
  if (e.kind === 'pass') return v.some(t => t[e.key] === 'pass') ? 'pass' : v.at(-1)[e.key];
  const nums = v.map(t => +t[e.key]);
  return e.kind === 'time' ? Math.min(...nums) : Math.max(...nums);
}
function status(e, v) {
  if (v == null) return '';
  if (e.kind === 'pass') return v === 'pass' ? 'ok' : 'below';
  if (e.kind === 'time') return v <= e.target ? 'target' : v <= e.min ? 'ok' : 'below';
  return v >= e.target ? 'target' : v >= e.min ? 'ok' : 'below';
}
const show = (e, v) => (v == null ? '–' : e.kind === 'pass' ? (v === 'pass' ? 'Pass' : 'Fail') : e.kind === 'time' ? fmtTime(v) : String(v));
const showStd = (e, v) => (e.kind === 'time' ? fmtTime(v) : String(v));
export const daysToTest = () => (state.ift.testDate ? daysBetween(today(), state.ift.testDate) : null);

export function countdownHtml() {
  const d = daysToTest();
  if (d == null || d < 0) return '';
  return `<p class="countdown"><span class="hl">IFT ${d === 0 ? 'is today' : `in ${d} day${d === 1 ? '' : 's'}`}</span> · ${fmtDate(state.ift.testDate, { month: 'short', day: 'numeric' })}</p>`;
}

export function panelHtml() {
  const d = daysToTest();
  const events = IFT_EVENTS.map(x => std(x.key));
  return `<section class="panel ift">
    <div class="ift-hd"><div class="lbl">IFT test tracker</div><span class="mono small">${d == null ? '' : d < 0 ? 'test date passed' : `test in ${d} days`}</span></div>
    ${events.map(e => {
      const b = best(e), s = status(e, b);
      return `<button class="ift-row" data-act="ift-event" data-k="${e.key}"><span class="e-name">${esc(e.label)}
        <small>${e.kind === 'pass' ? 'Supervised · pass or fail' : `min ${showStd(e, e.min)} · target ${showStd(e, e.target)}`}</small></span>
        <span class="mono ift-val ${s}">${s === 'target' ? `<span class="hl">${show(e, b)}</span>` : show(e, b)}</span></button>`;
    }).join('')}
    <p class="small muted">Best results shown. Minimums differ between sources, so confirm them with your recruiter and edit them here.</p>
    <div class="row-actions"><button class="btn primary" data-act="mock-open">Start a mock test</button><button class="btn" data-act="ift-log">Enter results</button>
      <button class="btn sm" data-act="ift-date">Test date</button><button class="btn sm" data-act="ift-standards">Edit standards</button></div>
  </section>`;
}

function openTest() {
  openSheet(`<div class="sheet-hd"><h2>Mock IFT</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <p class="small muted">Fill in the events you did. Leave the rest blank.</p>
  <form data-submit="ift-save" class="form">
    <label class="field"><span>Date</span><input class="input" type="date" name="date" value="${today()}" max="${today()}"></label>
    <label class="field"><span>2 × 25 m underwater</span><select class="input" name="uw"><option value="">Not done</option><option value="pass">Pass</option><option value="fail">Fail</option></select></label>
    <p class="nudge">Underwater only with a lifeguard or coach watching, and never hyperventilate first.</p>
    <div class="grid2">
      <label class="field"><span>500 m swim time</span><input class="input" name="swim" type="text" inputmode="decimal" placeholder="11:30"></label>
      <label class="field"><span>1.5-mile run time</span><input class="input" name="run" type="text" inputmode="decimal" placeholder="9:50"></label>
    </div>
    <div class="grid3">
      <label class="field"><span>Pull-ups</span><input class="input" name="pullups" type="number" inputmode="numeric" min="0"></label>
      <label class="field"><span>Push-ups</span><input class="input" name="pushups" type="number" inputmode="numeric" min="0"></label>
      <label class="field"><span>Sit-ups</span><input class="input" name="situps" type="number" inputmode="numeric" min="0"></label>
    </div>
    <label class="field"><span>Note</span><input class="input" name="note" autocomplete="off" placeholder="Rest between events, how it felt"></label>
    <button class="btn primary wide" type="submit">Save test</button>
  </form>`);
}

export const actions = {
  'ift-log': openTest,
  'ift-save': form => {
    const fd = new FormData(form);
    const num = k => (fd.get(k) === '' ? null : +fd.get(k));
    const t = { id: uid(), date: fd.get('date') || today(), uw: fd.get('uw') || null, swim: parseTime(fd.get('swim')), run: parseTime(fd.get('run')),
      pullups: num('pullups'), pushups: num('pushups'), situps: num('situps'), note: String(fd.get('note') || '').trim() };
    if ([t.uw, t.swim, t.run, t.pullups, t.pushups, t.situps].every(v => v == null)) return toast('Fill in at least one event.');
    state.ift.tests.push(t); save(); closeSheet(); bus.render(); toast('Mock test saved');
  },
  'ift-event': el => {
    const e = std(el.dataset.k), v = vals(e.key);
    const pts = e.kind === 'pass' ? [] : v.map(t => ({ x: daysBetween(v[0].date, t.date), y: +t[e.key] }));
    openSheet(`<div class="sheet-hd"><h2>${esc(e.label)}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
      ${e.kind !== 'pass' ? `<p class="small">Minimum ${showStd(e, e.min)} · target ${showStd(e, e.target)}${e.kind === 'time' ? ' (lower is better)' : ''}</p>` : ''}
      ${pts.length > 1 ? lineChart(pts, { lineKey: 'y', dotKey: 'y', fmtY: y => (e.kind === 'time' ? fmtTime(y) : String(Math.round(y))) }) : ''}
      ${v.length ? [...v].reverse().map(t => `<div class="entry static"><span class="e-name">${fmtDate(t.date)}${t.note ? `<small>${esc(t.note)}</small>` : ''}</span><span class="mono">${show(e, e.kind === 'pass' ? t[e.key] : +t[e.key])}</span>
        <button class="icon-btn sm" data-act="ift-del" data-id="${t.id}" data-k="${e.key}" aria-label="Delete this result">×</button></div>`).join('') : '<p class="empty">No results yet.</p>'}`);
  },
  'ift-del': el => {
    const t = state.ift.tests.find(x => x.id === el.dataset.id); if (!t) return;
    t[el.dataset.k] = null;
    state.ift.tests = state.ift.tests.filter(x => ['uw', 'swim', 'run', 'pullups', 'pushups', 'situps'].some(k => x[k] != null));
    save(); closeSheet(); bus.render();
  },
  'ift-date': () => openSheet(`<div class="sheet-hd"><h2>Test date</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
    <form data-submit="ift-date-save" class="form"><label class="field"><span>When is your IFT?</span><input class="input" type="date" name="d" value="${state.ift.testDate || ''}" min="${today()}"></label>
    <div class="sheet-actions"><button type="button" class="btn" data-act="ift-date-clear">Clear</button><button class="btn primary" type="submit">Save</button></div></form>`),
  'ift-date-save': form => { state.ift.testDate = form.d.value || null; save(); closeSheet(); bus.render(); },
  'ift-date-clear': () => { state.ift.testDate = null; save(); closeSheet(); bus.render(); },
  'ift-standards': () => openSheet(`<div class="sheet-hd"><h2>Standards</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
    <p class="small muted">Defaults come from public guides and don't all agree. Set them to what your recruiter gives you.</p>
    <form data-submit="ift-standards-save" class="form">
      ${IFT_EVENTS.filter(e => e.kind !== 'pass').map(x => { const e = std(x.key); return `<div class="grid2">
        <label class="field"><span>${esc(e.label)} min</span><input class="input" name="${e.key}-min" type="text" inputmode="decimal" value="${showStd(e, e.min)}"></label>
        <label class="field"><span>Target</span><input class="input" name="${e.key}-target" type="text" inputmode="decimal" value="${showStd(e, e.target)}"></label></div>`; }).join('')}
      <div class="sheet-actions"><button type="button" class="btn" data-act="ift-standards-reset">Reset defaults</button><button class="btn primary" type="submit">Save</button></div>
    </form>`),
  'ift-standards-save': form => {
    const fd = new FormData(form);
    IFT_EVENTS.filter(e => e.kind !== 'pass').forEach(e => {
      const p = v => (e.kind === 'time' ? parseTime(v) : +v || null);
      const min = p(fd.get(`${e.key}-min`)), target = p(fd.get(`${e.key}-target`));
      state.ift.standards[e.key] = { ...(min != null ? { min } : {}), ...(target != null ? { target } : {}) };
    });
    save(); closeSheet(); bus.render(); toast('Standards saved');
  },
  'ift-standards-reset': () => { state.ift.standards = {}; save(); closeSheet(); bus.render(); toast('Back to the default standards'); },
};
