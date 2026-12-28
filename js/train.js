// Train tab: templates, the live workout logger, PRs and history.
import { state, save } from './store.js';
import { uid, today, esc, fmtDate, fmtW, e1rm, n0, fmtDur, daysBetween } from './util.js';
import { suggest, exHistory, finishedSessions, bestE1rm } from './calc.js';
import { EXERCISES } from './data.js';
import { openSheet, closeSheet, setSheet, toast, bus } from './ui.js';
import { startRest, stopRest } from './timer.js';
import { openEffort } from './effort.js';
import { feedback } from './feedback.js';
import { weekHtml } from './plan.js';
import * as Swim from './swim.js';
import * as Run from './run.js';
import * as Videos from './videos.js';

let trainTab = 'lift';

let tplDraft = null, pickerCb = null, wakeLock = null;

export function nextTemplate() {
  const ts = state.templates;
  if (!ts.length) return null;
  const last = finishedSessions().filter(s => s.templateId).sort((a, b) => b.start - a.start)[0];
  if (!last) return ts[0];
  const i = ts.findIndex(t => t.id === last.templateId);
  return ts[(i + 1) % ts.length] || ts[0];
}

function makeExercise(name, tSets = 3, tReps = 8) {
  const sug = suggest(name, tSets, tReps);
  return {
    name, tSets, tReps,
    sug: sug ? { w: sug.w, r: sug.r, up: sug.up, reps: !!sug.reps } : null,
    last: sug ? sug.last : [],
    sets: Array.from({ length: tSets }, () => ({ w: sug ? sug.w : '', r: sug ? sug.r : tReps, done: false })),
  };
}

export function startWorkout(tpl) {
  if (state.activeSwim) { if (location.hash !== '#train') location.hash = '#train'; toast('Finish your swim first.'); return; }
  if (!state.active) {
    state.active = {
      id: uid(), name: tpl ? tpl.name : 'Workout', templateId: tpl?.id || null,
      date: today(), start: Date.now(), end: null,
      exercises: (tpl?.items || []).map(it => makeExercise(it.name, it.sets, it.reps)),
    };
    state.restDays = state.restDays.filter(d => d !== today());
    save();
  }
  if (location.hash !== '#train') location.hash = '#train'; else bus.render();
}

// ---------- Views ----------
export function render() {
  if (state.active) return activeHtml(state.active);
  if (state.activeSwim) return Swim.activeHtml();
  return landingHtml();
}
export function after() {
  if (state.active || state.activeSwim) requestWake();
  if (!state.active && !state.activeSwim && trainTab === 'video') Videos.after?.();
}

function landingHtml() {
  const tabs = [['lift', 'Lift'], ['swim', 'Swim'], ['run', 'Run'], ['video', 'Videos']];
  const body = trainTab === 'swim' ? Swim.landingHtml() : trainTab === 'run' ? Run.landingHtml() : trainTab === 'video' ? Videos.landingHtml() : liftHtml();
  return `<header class="hd"><div><div class="eyebrow">Train</div><h1>This week</h1></div>
    <div class="hd-side"><button class="btn sm" data-act="plan-edit">Edit plan</button></div></header>
  ${weekHtml()}
  <div class="seg" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${trainTab === k}" data-act="train-tab" data-tab="${k}">${l}</button>`).join('')}</div>
  ${body}`;
}

export function showTab(t) { trainTab = t; }

function liftHtml() {
  const nt = nextTemplate();
  const hist = finishedSessions().sort((a, b) => b.start - a.start).slice(0, 30);
  return `<section class="tpl-list">${state.templates.map(t => `<div class="panel tpl">
    <div class="tpl-main"><h2>${esc(t.name)}${nt && nt.id === t.id ? '<span class="tag">Next up</span>' : ''}</h2>
      <p class="muted small">${esc(t.items.map(i => i.name).join(' · ')) || 'No exercises yet'}</p>
      <p class="mono small faint">${lastDoneText(t.id)}</p></div>
    <div class="tpl-btns"><button class="btn primary" data-act="start-template" data-id="${t.id}">Start</button>
      <button class="link" data-act="edit-template" data-id="${t.id}">Edit</button></div></div>`).join('')}</section>
  <div class="row-actions"><button class="btn" data-act="start-empty">Empty workout</button><button class="btn" data-act="new-template">New template</button></div>
  <section class="block"><div class="lbl">History</div>${hist.length ? hist.map(histRow).join('') : '<p class="empty">Finished workouts show up here.</p>'}</section>`;
}
function lastDoneText(id) {
  const s = finishedSessions().filter(x => x.templateId === id).sort((a, b) => b.start - a.start)[0];
  if (!s) return 'Not done yet';
  const d = daysBetween(s.date, today());
  return d === 0 ? 'Last done today' : d === 1 ? 'Last done yesterday' : `Last done ${d} days ago`;
}
const volume = s => s.exercises.reduce((v, e) => v + e.sets.reduce((a, x) => a + (+x.w || 0) * (+x.r || 0), 0), 0);
function histRow(s) {
  const sets = s.exercises.reduce((n, e) => n + e.sets.length, 0);
  const mins = Math.round((s.end - s.start) / 60000);
  return `<button class="entry" data-act="session-detail" data-id="${s.id}">
    <span class="e-name">${esc(s.name)} ${s.prs?.length ? `<span class="hl">${s.prs.length} PR${s.prs.length > 1 ? 's' : ''}</span>` : ''}
      <small>${fmtDate(s.date)} · ${mins} min · ${sets} sets</small></span>
    <span class="mono small">${n0(volume(s))} ${state.settings.unit}</span></button>`;
}

function activeHtml(a) {
  const u = state.settings.unit;
  return `<header class="hd"><div class="hd-main"><div class="eyebrow">${fmtDate(a.date)} · <span id="elapsed" class="mono">${fmtDur((Date.now() - a.start) / 1000)}</span></div><h1>${esc(a.name)}</h1></div></header>
  <p class="small muted">Swipe a set to the right, or tap ✓, to check it off.</p>
  ${a.exercises.length ? a.exercises.map((ex, i) => exHtml(ex, i, u)).join('') : '<p class="empty">Add your first exercise to get going.</p>'}
  <div class="row-actions"><button class="link danger" data-act="discard-workout">Discard workout</button></div>
  <div class="dock"><button class="btn" data-act="add-exercise">+ Exercise</button><button class="btn primary" data-act="finish-workout">Finish</button></div>`;
}

function exHtml(ex, i, u) {
  let hint;
  if (!ex.sug) hint = 'First time logging this. Pick a weight you could lift for 2 more reps than the target.';
  else if (ex.sug.up) hint = `<span class="hl">${ex.sug.reps ? `Go for ${ex.sug.r} reps` : `Try ${fmtW(ex.sug.w)} ${u}`}</span>. ${ex.sug.big ? 'Last time felt easy, with 3+ reps left, so this is a bigger jump.' : 'You hit every set last time.'}`;
  else if (ex.sug.maxed) hint = `Hold ${fmtW(ex.sug.w)} ${u}. You hit every set last time but had nothing left, so own this weight first.`;
  else hint = 'Match or beat your last session.';
  return `<section class="panel ex">
    <div class="ex-hd"><h2>${esc(ex.name)}</h2><span class="mono muted small">${ex.tSets} × ${ex.tReps}</span>
      <button class="icon-btn sm" data-act="ex-menu" data-ex="${i}" aria-label="Options for ${esc(ex.name)}">⋯</button></div>
    <p class="hint">${hint}</p>
    <div class="sets-grid">
      <div class="sg-hd"><span>Set</span><span>Last time</span><span>${u}</span><span>Reps</span><span></span></div>
      ${ex.sets.map((s, j) => `<div class="sg-row swipeable${s.done ? ' done' : ''}${s.pr ? ' pr' : ''}">
        <span class="mono">${j + 1}</span>
        <span class="mono last">${ex.last[j] ? `${fmtW(ex.last[j].w)}×${ex.last[j].r}` : '–'}</span>
        <input class="num" id="w-${i}-${j}" type="number" inputmode="decimal" step="any" value="${fmtW(s.w)}" data-input="set-w" data-ex="${i}" data-set="${j}" aria-label="${esc(ex.name)} set ${j + 1} weight">
        <input class="num" id="r-${i}-${j}" type="number" inputmode="numeric" value="${s.r}" data-input="set-r" data-ex="${i}" data-set="${j}" aria-label="${esc(ex.name)} set ${j + 1} reps">
        <button class="check${s.done ? ' on' : ''}" data-act="toggle-set" data-ex="${i}" data-set="${j}" data-swipe-target aria-pressed="${s.done}" aria-label="Set ${j + 1} done">✓</button>
      </div>`).join('')}
    </div>
    <div class="ex-actions"><button class="link" data-act="add-set" data-ex="${i}">+ Set</button>
      ${ex.sets.length > 1 ? `<button class="link" data-act="remove-set" data-ex="${i}">− Set</button>` : ''}</div>
  </section>`;
}

// ---------- Wake lock keeps the screen on mid-workout ----------
function requestWake() {
  if (wakeLock || !('wakeLock' in navigator) || document.hidden) return;
  navigator.wakeLock.request('screen').then(l => { wakeLock = l; l.addEventListener('release', () => { wakeLock = null; }); }).catch(() => {});
}
function releaseWake() { try { wakeLock?.release(); } catch { /* ignore */ } wakeLock = null; }

setInterval(() => {
  const el = document.getElementById('elapsed'), a = state.active || state.activeSwim;
  if (el && a) el.textContent = fmtDur((Date.now() - a.start) / 1000);
}, 1000);

// ---------- PRs ----------
function checkPR(ex, s) {
  const hist = exHistory(ex.name);
  if (!hist.length) return;
  const prev = Math.max(...hist.map(h => bestE1rm(h.sets)));
  const v = e1rm(+s.w || 0, +s.r || 0);
  const others = Math.max(0, ...ex.sets.filter(x => x !== s && x.done).map(x => e1rm(+x.w || 0, +x.r || 0)));
  if (v > prev && v > others) {
    ex.sets.forEach(x => { x.pr = x === s; });
    toast(`New PR on ${ex.name}`);
  }
}

function finish() {
  const a = state.active;
  const done = a.exercises.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
  if (!done) return toast('Check off at least one set first, or discard the workout.');
  a.end = Date.now();
  a.exercises = a.exercises
    .map(e => ({ name: e.name, tSets: e.tSets, tReps: e.tReps, sets: e.sets.filter(s => s.done).map(s => ({ w: +s.w || 0, r: +s.r || 0, done: true })) }))
    .filter(e => e.sets.length);
  a.prs = a.exercises.filter(e => {
    const h = exHistory(e.name, a.id);
    return h.length && bestE1rm(e.sets) > Math.max(...h.map(x => bestE1rm(x.sets)));
  }).map(e => e.name);
  state.sessions.push(a);
  state.active = null;
  save(); stopRest(); releaseWake(); bus.render();
  const minutes = Math.max(1, Math.round((a.end - a.start) / 60000));
  openEffort({
    title: a.name, minutes, exercises: a.exercises,
    onSave: ({ effort, rir }) => {
      if (effort) { a.effort = effort; a.load = effort * minutes; }
      a.exercises.forEach((e, i) => { if (rir[i] != null) e.rir = rir[i]; });
      save(); bus.render();
      showSummary(a, done, minutes);
    },
  });
}

function showSummary(a, done, minutes) {
  const u = state.settings.unit;
  const best = name => { const ex = a.exercises.find(e => e.name === name); const s = [...ex.sets].sort((x, y) => e1rm(y.w, y.r) - e1rm(x.w, x.r))[0]; return `${fmtW(s.w)} ${u} × ${s.r}`; };
  const next = a.exercises.map(e => ({ name: e.name, sug: suggest(e.name, e.tSets || e.sets.length, e.tReps || e.sets[0].r) })).filter(x => x.sug);
  openSheet(`<div class="sheet-hd"><h2>Workout saved</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
    <div class="stats">
      <div class="stat"><span>Time</span><b>${minutes} min</b></div>
      <div class="stat"><span>Sets</span><b>${done}</b></div>
      <div class="stat"><span>Effort</span><b>${a.effort ? `${a.effort}/10` : '–'}</b><small>${a.load ? `load ${n0(a.load)}` : 'not rated'}</small></div>
      <div class="stat"><span>PRs</span><b>${a.prs.length}</b></div>
    </div>
    ${a.prs.length ? `<div class="pr-list">${a.prs.map(n => `<p><span class="hl swipe">${esc(n)}</span> <span class="mono small">${best(n)}</span></p>`).join('')}</div>` : '<p class="muted small">No PRs this time. Showing up is what builds them.</p>'}
    ${next.length ? `<div class="block"><div class="lbl">Next time</div>${next.map(x => `<div class="entry static"><span class="e-name">${esc(x.name)}</span><span class="mono small">${x.sug.up ? `<span class="hl">${x.sug.reps ? `${x.sug.r} reps` : `${fmtW(x.sug.w)} ${u}`}</span>` : x.sug.maxed ? `hold ${fmtW(x.sug.w)}` : `${fmtW(x.sug.w)} ${u}`}</span></div>`).join('')}</div>` : ''}
    <button class="btn primary wide" data-act="close-sheet">Done</button>`);
}

// ---------- Exercise picker ----------
function openPicker(cb) {
  pickerCb = cb;
  openSheet(`<div class="sheet-hd"><h2>Add exercise</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
    <input class="search" type="search" id="ex-q" placeholder="Search or type a new exercise" data-input="ex-search" autocomplete="off">
    <div id="ex-results">${pickerList('')}</div>`);
}
function pickerList(q) {
  q = q.trim(); const ql = q.toLowerCase();
  const known = new Set(EXERCISES.map(e => e.name));
  const yours = [...new Set([...state.sessions.flatMap(s => s.exercises.map(e => e.name)), ...state.templates.flatMap(t => t.items.map(i => i.name))])]
    .filter(n => !known.has(n)).map(name => ({ name, group: 'Yours' }));
  const all = [...yours, ...EXERCISES];
  const list = ql ? all.filter(e => e.name.toLowerCase().includes(ql)) : all;
  let html = '';
  if (q && !all.some(e => e.name.toLowerCase() === ql)) html += `<button class="food" data-act="pick-ex" data-name="${esc(q)}"><span class="e-name">Add “${esc(q)}”<small>New exercise</small></span></button>`;
  let g = '';
  for (const e of list) {
    if (e.group !== g) { g = e.group; html += `<div class="lbl group">${esc(g)}</div>`; }
    html += `<button class="food" data-act="pick-ex" data-name="${esc(e.name)}"><span class="e-name">${esc(e.name)}</span></button>`;
  }
  return html || '<p class="empty">No matches.</p>';
}

// ---------- Template editor ----------
function openTemplate(t) {
  tplDraft = t ? JSON.parse(JSON.stringify(t)) : { id: uid(), name: 'New workout', items: [], isNew: true };
  openSheet(tplHtml());
}
function tplHtml() {
  const d = tplDraft;
  return `<div class="sheet-hd"><h2>${d.isNew ? 'New template' : 'Edit template'}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <label class="field"><span>Name</span><input class="input" id="tpl-name" value="${esc(d.name)}" data-input="tpl-name" autocomplete="off"></label>
  <div class="tpl-items">${d.items.map((it, i) => `<div class="tpl-item">
    <span class="ti-name">${esc(it.name)}</span>
    <label class="mini"><input class="num" id="ts-${i}" type="number" inputmode="numeric" min="1" value="${it.sets}" data-input="tpl-num" data-k="sets" data-i="${i}" aria-label="Sets for ${esc(it.name)}"><span>sets</span></label>
    <label class="mini"><input class="num" id="tr-${i}" type="number" inputmode="numeric" min="1" value="${it.reps}" data-input="tpl-num" data-k="reps" data-i="${i}" aria-label="Reps for ${esc(it.name)}"><span>reps</span></label>
    <button class="icon-btn sm" data-act="tpl-move" data-i="${i}" aria-label="Move ${esc(it.name)} up" ${i === 0 ? 'disabled' : ''}>↑</button>
    <button class="icon-btn sm" data-act="tpl-remove" data-i="${i}" aria-label="Remove ${esc(it.name)}">×</button>
  </div>`).join('') || '<p class="empty">No exercises yet.</p>'}</div>
  <button class="btn" data-act="tpl-add-ex">+ Add exercise</button>
  <div class="sheet-actions">${d.isNew ? '' : '<button class="btn" data-act="tpl-delete">Delete</button>'}<button class="btn primary" data-act="tpl-save">Save template</button></div>`;
}

const setAt = el => state.active.exercises[+el.dataset.ex].sets[+el.dataset.set];

export const actions = {
  'train-tab': el => { trainTab = el.dataset.tab; bus.render(); },
  'start-template': el => startWorkout(state.templates.find(t => t.id === el.dataset.id)),
  'start-empty': () => startWorkout(null),
  'set-w': el => { setAt(el).w = el.value === '' ? '' : +el.value; save(); },
  'set-r': el => { setAt(el).r = el.value === '' ? '' : +el.value; save(); },
  'toggle-set': el => {
    const ex = state.active.exercises[+el.dataset.ex], s = ex.sets[+el.dataset.set];
    s.done = !s.done; s.pr = false;
    if (s.done) {
      if (s.w === '') s.w = 0;
      if (s.r === '' || s.r == null) s.r = ex.tReps;
      checkPR(ex, s);
      feedback(s.pr ? 'pr' : 'done');
      startRest(+state.settings.rest || 90);
    }
    save(); bus.render();
  },
  'add-set': el => {
    const ex = state.active.exercises[+el.dataset.ex], prev = ex.sets.at(-1);
    ex.sets.push({ w: prev ? prev.w : '', r: prev ? prev.r : ex.tReps, done: false });
    save(); bus.render();
  },
  'remove-set': el => { state.active.exercises[+el.dataset.ex].sets.pop(); save(); bus.render(); },
  'ex-menu': el => {
    const i = +el.dataset.ex, ex = state.active.exercises[i], n = state.active.exercises.length;
    openSheet(`<div class="sheet-hd"><h2>${esc(ex.name)}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
      <div class="menu">
        ${i > 0 ? `<button class="btn wide" data-act="ex-move" data-ex="${i}" data-d="-1">Move up</button>` : ''}
        ${i < n - 1 ? `<button class="btn wide" data-act="ex-move" data-ex="${i}" data-d="1">Move down</button>` : ''}
        <button class="btn wide danger" data-act="ex-remove" data-ex="${i}">Remove from this workout</button></div>`);
  },
  'ex-remove': el => { state.active.exercises.splice(+el.dataset.ex, 1); save(); closeSheet(); bus.render(); },
  'ex-move': el => {
    const a = state.active.exercises, i = +el.dataset.ex, j = i + +el.dataset.d;
    if (j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]];
    save(); closeSheet(); bus.render();
  },
  'add-exercise': () => openPicker(name => { state.active.exercises.push(makeExercise(name, 3, 8)); save(); bus.render(); }),
  'ex-search': el => { document.getElementById('ex-results').innerHTML = pickerList(el.value); },
  'pick-ex': el => { const cb = pickerCb; pickerCb = null; closeSheet(); cb?.(el.dataset.name); },
  'finish-workout': finish,
  'discard-workout': el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to discard'; return; }
    state.active = null; save(); stopRest(); releaseWake(); bus.render(); toast('Workout discarded');
  },
  'new-template': () => openTemplate(null),
  'edit-template': el => openTemplate(state.templates.find(t => t.id === el.dataset.id)),
  'tpl-name': el => { tplDraft.name = el.value; },
  'tpl-num': el => { tplDraft.items[+el.dataset.i][el.dataset.k] = Math.max(1, +el.value || 1); },
  'tpl-remove': el => { tplDraft.items.splice(+el.dataset.i, 1); setSheet(tplHtml()); },
  'tpl-move': el => { const i = +el.dataset.i, it = tplDraft.items; if (i > 0) [it[i - 1], it[i]] = [it[i], it[i - 1]]; setSheet(tplHtml()); },
  'tpl-add-ex': () => openPicker(name => { tplDraft.items.push({ name, sets: 3, reps: 8 }); openSheet(tplHtml()); }),
  'tpl-save': () => {
    const d = tplDraft; d.name = d.name.trim() || 'Workout';
    const isNew = d.isNew; delete d.isNew;
    const i = state.templates.findIndex(t => t.id === d.id);
    if (i >= 0) state.templates[i] = d; else state.templates.push(d);
    save(); closeSheet(); bus.render(); toast(isNew ? 'Template created' : 'Template saved');
  },
  'tpl-delete': el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to delete'; return; }
    state.templates = state.templates.filter(t => t.id !== tplDraft.id); save(); closeSheet(); bus.render();
  },
  'session-detail': el => {
    const s = state.sessions.find(x => x.id === el.dataset.id); if (!s) return;
    const u = state.settings.unit;
    openSheet(`<div class="sheet-hd"><div><div class="eyebrow">${fmtDate(s.date, { weekday: 'long', month: 'short', day: 'numeric' })}</div><h2>${esc(s.name)}</h2></div><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
      ${s.exercises.map(e => `<div class="sd-ex"><h3>${esc(e.name)} ${s.prs?.includes(e.name) ? '<span class="hl">PR</span>' : ''}</h3>
        <p class="mono small">${e.sets.map(x => `${fmtW(x.w)}×${x.r}`).join('&nbsp; ')} <span class="muted">${u}</span></p></div>`).join('')}
      <button class="link danger" data-act="session-delete" data-id="${s.id}">Delete this workout</button>`);
  },
  'session-delete': el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to delete'; return; }
    state.sessions = state.sessions.filter(s => s.id !== el.dataset.id); save(); closeSheet(); bus.render(); toast('Workout deleted');
  },
};
