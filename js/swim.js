// Pool sessions: set-by-set logging (8 × 50 @ 0:55), gear per set, pace, and safe underwater reps.
// Underwater work is recorded but never pushed: no suggestions to go farther, and every underwater set
// needs "a lifeguard or coach is watching" before it can be checked off.
import { state, save } from './store.js';
import { uid, today, esc, fmtDate, fmtDur, n0, mmss, daysBetween, startOfWeek } from './util.js';
import { STROKES, GEAR, POOLS } from './data.js';
import { openSheet, closeSheet, setSheet, toast, bus } from './ui.js';
import { openEffort } from './effort.js';
import { feedback } from './feedback.js';

const clone = x => JSON.parse(JSON.stringify(x));
export const poolUnit = p => (p === '25y' ? 'yd' : 'm');
const poolName = p => (POOLS.find(x => x[0] === p) || POOLS[0])[1];
const isUW = st => st.underwater || st.stroke === 'Underwater';

// "48" → 48 s, "1:05" or "1.05" → 65 s, "105" → 1:05, "15:30" → 930 s.
export function parseTime(s) {
  s = String(s || '').trim().replace(/\./g, ':');
  if (!s) return null;
  if (!s.includes(':')) {
    if (!/^\d+$/.test(s)) return null;
    return s.length >= 3 ? +s.slice(0, -2) * 60 + +s.slice(-2) : +s;
  }
  const parts = s.split(':').map(Number);
  if (parts.some(n => isNaN(n))) return null;
  return parts.reduce((a, b) => a * 60 + b, 0);
}
export const fmtTime = sec => (sec == null ? '' : sec >= 3600 ? fmtDur(sec) : mmss(sec));

export function setLabel(st) {
  const amount = st.dist ? `${st.dist}` : st.minutes ? `${st.minutes} min` : '';
  return `${st.reps > 1 ? `${st.reps} × ` : ''}${amount} ${st.stroke}${st.interval ? ` @ ${mmss(st.interval)}` : ''}`.trim();
}

export function totals(sw) {
  let dist = 0, planned = 0, time = 0, timedDist = 0, doneSets = 0, uwReps = 0;
  const byGear = {};
  sw.sets.forEach(st => {
    const d = (+st.dist || 0) * (+st.reps || 1);
    planned += d;
    if (!st.done) return;
    doneSets++; dist += d;
    if (isUW(st)) uwReps += +st.reps || 1;
    if (st.avg && d) { time += st.avg * (+st.reps || 1); timedDist += d; }
    (st.gear || []).forEach(g => { byGear[g] = (byGear[g] || 0) + d; });
  });
  return { dist, planned, doneSets, uwReps, pace: timedDist ? (time / timedDist) * 100 : null, byGear };
}

const finished = () => state.swims.filter(s => s.end);
function lastSwim(templateId) {
  return finished().filter(s => s.templateId === templateId).sort((a, b) => b.start - a.start)[0] || null;
}
function prevAvg(prev, it, i) {
  const p = prev?.sets?.[i];
  return p && p.done && p.avg && p.dist === it.dist && p.stroke === it.stroke && p.reps === it.reps ? p.avg : null;
}

export function startSwim(tpl) {
  if (state.active) { toast('Finish your lifting workout first.'); if (location.hash !== '#train') location.hash = '#train'; return; }
  if (!state.activeSwim) {
    const prev = tpl ? lastSwim(tpl.id) : null;
    state.activeSwim = {
      id: uid(), name: tpl ? tpl.name : 'Swim', templateId: tpl?.id || null, date: today(), start: Date.now(), end: null,
      pool: state.settings.pool || '25y',
      sets: (tpl?.items || []).map((it, i) => ({ ...clone(it), gear: [...(it.gear || [])], avg: null, done: false, supervised: false, lastAvg: prevAvg(prev, it, i) })),
    };
    state.restDays = state.restDays.filter(d => d !== today());
    save();
  }
  if (location.hash !== '#train') location.hash = '#train'; else bus.render();
}

// ---------- Live session ----------
export function activeHtml() {
  const a = state.activeSwim, u = poolUnit(a.pool), t = totals(a);
  return `<header class="hd"><div class="hd-main"><div class="eyebrow">Pool · ${poolName(a.pool)} · <span id="elapsed" class="mono">${fmtDur((Date.now() - a.start) / 1000)}</span></div><h1>${esc(a.name)}</h1></div></header>
  <div class="stats3">
    <div class="stat"><span>${u === 'yd' ? 'Yards' : 'Meters'}</span><b>${n0(t.dist)}</b><small>of ${n0(t.planned)}</small></div>
    <div class="stat"><span>Pace</span><b>${t.pace ? mmss(t.pace) : '–'}</b><small>per 100 ${u}</small></div>
    <div class="stat"><span>Sets</span><b>${t.doneSets}/${a.sets.length}</b></div>
  </div>
  ${a.sets.map((st, i) => setRowHtml(st, i)).join('') || '<p class="empty">Add your first set.</p>'}
  <div class="row-actions"><button class="link danger" data-act="swim-discard">Discard swim</button></div>
  <div class="dock"><button class="btn" data-act="swim-add-set">+ Set</button>
    <button class="btn" data-act="poolside-open">Poolside</button>
    <button class="btn primary" data-act="swim-finish">Finish</button></div>`;
}

function setRowHtml(st, i) {
  const uw = isUW(st), timed = +st.dist > 0;
  return `<section class="panel swim-set swipeable${st.done ? ' done' : ''}">
    <div class="ss-hd"><div class="e-name"><b class="ss-title">${esc(setLabel(st))}</b>
      ${st.gear?.length ? `<small>${esc(st.gear.join(' · '))}</small>` : ''}${st.note ? `<small>${esc(st.note)}</small>` : ''}</div>
      ${!uw && timed && !st.done ? `<button class="btn sm" data-act="poolside-open" data-i="${i}" aria-label="Poolside mode for set ${i + 1}">▶ Pool</button>` : ''}
      <button class="icon-btn sm" data-act="swim-set-menu" data-i="${i}" aria-label="Options for set ${i + 1}">⋯</button></div>
    ${uw ? `<div class="safety-box"><p><b>Underwater safety.</b> Never hyperventilate before going under. Come up as soon as you feel the urge to breathe, and rest fully between reps.</p>
      <label class="check-row"><input type="checkbox" id="sup-${i}" data-change="swim-supervised" data-i="${i}" ${st.supervised ? 'checked' : ''}> A lifeguard or coach is watching me</label></div>` : ''}
    <div class="ss-row">
      ${timed ? `<label class="tfield"><input class="num" id="sa-${i}" type="text" inputmode="decimal" placeholder="0:00" value="${fmtTime(st.avg)}" data-change="swim-avg" data-i="${i}" aria-label="${st.reps > 1 ? 'Average time per rep' : 'Time'}"><span>${st.reps > 1 ? 'avg per rep' : 'time'}</span></label>` : '<span></span>'}
      <span class="mono small faint">${st.lastAvg ? `last time ${fmtTime(st.lastAvg)}` : ''}</span>
      <button class="check${st.done ? ' on' : ''}" data-act="swim-toggle" data-i="${i}" data-swipe-target aria-pressed="${st.done}" aria-label="Set ${i + 1} done" ${uw && !st.supervised && !st.done ? 'disabled' : ''}>✓</button>
    </div></section>`;
}

// ---------- Set form (live session or template editor) ----------
let formTarget = null;   // { where: 'active' | 'tpl', index: number | null }
function setFormHtml(st) {
  const u = poolUnit(formTarget.where === 'active' ? state.activeSwim.pool : (state.settings.pool || '25y'));
  return `<div class="sheet-hd"><h2>${st ? 'Edit set' : 'Add set'}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <form data-submit="swim-set-save" class="form">
    <div class="grid2">
      <label class="field"><span>Reps</span><input class="input" name="reps" type="number" inputmode="numeric" min="1" value="${st?.reps ?? 1}"></label>
      <label class="field"><span>Distance each (${u})</span><input class="input" name="dist" type="number" inputmode="numeric" min="0" step="25" value="${st?.dist ?? 50}"></label>
    </div>
    <label class="field"><span>Stroke</span><select class="input" name="stroke">${STROKES.map(s => `<option ${s === (st?.stroke || 'Free') ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <fieldset class="field"><span>Gear</span><div class="chips">${GEAR.map(g => `<label class="chip-check"><input type="checkbox" name="gear" value="${g}" ${st?.gear?.includes(g) ? 'checked' : ''}><span>${g}</span></label>`).join('')}</div></fieldset>
    <div class="grid2">
      <label class="field"><span>Send-off per rep</span><input class="input" name="interval" type="text" inputmode="decimal" placeholder="1:00" value="${st?.interval ? mmss(st.interval) : ''}"></label>
      <label class="field"><span>Or minutes (tread)</span><input class="input" name="minutes" type="number" inputmode="numeric" min="0" value="${st?.minutes ?? ''}"></label>
    </div>
    <label class="field"><span>Note</span><input class="input" name="note" value="${esc(st?.note || '')}" autocomplete="off"></label>
    <p class="small muted">Underwater sets always ask for a lifeguard or coach before they can be checked off.</p>
    <button class="btn primary wide" type="submit">${st ? 'Save set' : 'Add set'}</button>
  </form>`;
}
function readSet(form) {
  const fd = new FormData(form);
  const stroke = fd.get('stroke');
  return {
    reps: Math.max(1, +fd.get('reps') || 1), dist: Math.max(0, +fd.get('dist') || 0), stroke,
    gear: fd.getAll('gear'), interval: parseTime(fd.get('interval')) || null,
    minutes: +fd.get('minutes') || null, note: String(fd.get('note') || '').trim(), underwater: stroke === 'Underwater',
  };
}

// ---------- Swim tab (in Train) ----------
export function landingHtml() {
  const pool = state.settings.pool || '25y', u = poolUnit(pool);
  const wk = startOfWeek(today());
  const week = finished().filter(s => s.date >= wk);
  const wt = week.reduce((acc, s) => { const t = totals(s); acc.dist += t.dist; acc.uw += t.uwReps; Object.entries(t.byGear).forEach(([g, d]) => { acc.gear[g] = (acc.gear[g] || 0) + d; }); return acc; }, { dist: 0, uw: 0, gear: {} });
  const fb = state.fitbitActs.filter(x => /swim/i.test(x.name)).map(x => ({ ...x, fitbit: true }));
  const hist = [...finished().map(s => ({ ...s, at: s.start })), ...fb.map(x => ({ ...x, at: x.at || 0 }))].sort((a, b) => b.at - a.at).slice(0, 30);
  return `<section class="panel form">
    <div class="lbl">Pool length</div>
    <div class="seg">${POOLS.map(([k, l]) => `<button type="button" aria-pressed="${pool === k}" data-act="swim-pool" data-p="${k}">${l}</button>`).join('')}</div>
    <p class="small muted">${pool === '25y' ? 'The IFT is in meters: 500 m is about 547 yd (22 lengths), and a 25 yd length is about 23 m.' : 'Distances are logged in meters.'}</p>
  </section>
  <section class="tpl-list">${state.swimTemplates.map(t => `<div class="panel tpl">
    <div class="tpl-main"><h2>${esc(t.name)}</h2><p class="muted small">${esc(t.items.map(setLabel).join(' · '))}</p>
      <p class="mono small faint">${lastDoneText(t.id)}</p></div>
    <div class="tpl-btns"><button class="btn primary" data-act="start-swim" data-id="${t.id}">Start</button><button class="link" data-act="swim-tpl-edit" data-id="${t.id}">Edit</button></div></div>`).join('')}</section>
  <div class="row-actions"><button class="btn" data-act="start-swim-empty">Empty swim</button><button class="btn" data-act="swim-tpl-new">New template</button></div>
  <section class="block"><div class="lbl">This week</div>
    <div class="stats3"><div class="stat"><span>${u === 'yd' ? 'Yards' : 'Meters'}</span><b>${n0(wt.dist)}</b></div><div class="stat"><span>Swims</span><b>${week.length}</b></div><div class="stat"><span>Underwater</span><b>${wt.uw}</b><small>reps</small></div></div>
    ${Object.keys(wt.gear).length ? `<div class="chips">${Object.entries(wt.gear).map(([g, d]) => `<span class="chip static">${esc(g)} ${n0(d)}</span>`).join('')}</div>` : ''}
  </section>
  <section class="block"><div class="lbl">Swim history</div>
    ${hist.length ? hist.map(s => s.fitbit
      ? `<div class="entry static"><span class="e-name">${esc(s.name)} <span class="tag">Fitbit</span><small>${fmtDate(s.date)} · ${s.minutes} min${s.lengths ? ` · ${s.lengths} lengths` : ''}</small></span><span class="mono small">${s.distance ? `${s.distance} ${esc(s.unit || '')}` : ''}</span></div>`
      : `<button class="entry" data-act="swim-detail" data-id="${s.id}"><span class="e-name">${esc(s.name)}<small>${fmtDate(s.date)} · ${Math.round((s.end - s.start) / 60000)} min${s.effort ? ` · effort ${s.effort}/10` : ''}</small></span><span class="mono small">${n0(totals(s).dist)} ${poolUnit(s.pool)}</span></button>`).join('')
      : '<p class="empty">Finished swims show up here.</p>'}
  </section>`;
}
function lastDoneText(id) {
  const s = lastSwim(id);
  if (!s) return 'Not done yet';
  const d = daysBetween(s.date, today());
  return d === 0 ? 'Last done today' : d === 1 ? 'Last done yesterday' : `Last done ${d} days ago`;
}

// ---------- Template editor ----------
let tplDraft = null;
function tplHtml() {
  const d = tplDraft;
  return `<div class="sheet-hd"><h2>${d.isNew ? 'New swim template' : 'Edit swim template'}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <label class="field"><span>Name</span><input class="input" id="swim-tpl-name" value="${esc(d.name)}" data-input="swim-tpl-name" autocomplete="off"></label>
  <div class="tpl-items">${d.items.map((it, i) => `<div class="tpl-item"><span class="ti-name">${esc(setLabel(it))}${it.gear?.length ? `<small class="muted"> · ${esc(it.gear.join(', '))}</small>` : ''}</span>
    <button class="icon-btn sm" data-act="swim-tpl-edit-set" data-i="${i}" aria-label="Edit set">✎</button>
    <button class="icon-btn sm" data-act="swim-tpl-move" data-i="${i}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>↑</button>
    <button class="icon-btn sm" data-act="swim-tpl-remove" data-i="${i}" aria-label="Remove set">×</button></div>`).join('') || '<p class="empty">No sets yet.</p>'}</div>
  <button class="btn" data-act="swim-tpl-add-set">+ Add set</button>
  <div class="sheet-actions">${d.isNew ? '' : '<button class="btn" data-act="swim-tpl-delete">Delete</button>'}<button class="btn primary" data-act="swim-tpl-save">Save template</button></div>`;
}
const openTpl = () => openSheet(tplHtml());

// ---------- Finish ----------
function finish() {
  const a = state.activeSwim;
  if (!a.sets.some(s => s.done)) return toast('Check off at least one set first, or discard the swim.');
  a.end = Date.now();
  a.sets.forEach(s => { delete s.lastAvg; });
  state.swims.push(a);
  state.activeSwim = null;
  save(); bus.render();
  const minutes = Math.max(1, Math.round((a.end - a.start) / 60000));
  openEffort({ title: a.name, minutes, onSave: ({ effort }) => {
    if (effort) { a.effort = effort; a.load = effort * minutes; }
    save(); bus.render(); summary(a, minutes);
  } });
}
function summary(a, minutes) {
  const t = totals(a), u = poolUnit(a.pool);
  openSheet(`<div class="sheet-hd"><h2>Swim saved</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
    <div class="stats">
      <div class="stat"><span>Distance</span><b>${n0(t.dist)}</b><small>${u}</small></div>
      <div class="stat"><span>Time</span><b>${minutes} min</b></div>
      <div class="stat"><span>Pace</span><b>${t.pace ? mmss(t.pace) : '–'}</b><small>per 100 ${u}</small></div>
      <div class="stat"><span>Effort</span><b>${a.effort ? `${a.effort}/10` : '–'}</b></div>
    </div>
    ${Object.keys(t.byGear).length ? `<div class="chips">${Object.entries(t.byGear).map(([g, d]) => `<span class="chip static">${esc(g)} ${n0(d)} ${u}</span>`).join('')}</div>` : ''}
    ${a.templateId ? '' : `<button class="btn wide" data-act="swim-save-as-tpl" data-id="${a.id}">Save these sets as a template</button>`}
    <button class="btn primary wide" data-act="close-sheet">Done</button>`);
}

export const actions = {
  'start-swim': el => startSwim(state.swimTemplates.find(t => t.id === el.dataset.id)),
  'start-swim-empty': () => startSwim(null),
  'swim-pool': el => { state.settings.pool = el.dataset.p; save(); bus.render(); },
  'swim-avg': el => { const st = state.activeSwim?.sets[+el.dataset.i]; if (!st) return; st.avg = parseTime(el.value); el.value = fmtTime(st.avg); save(); },
  'swim-supervised': el => { const st = state.activeSwim?.sets[+el.dataset.i]; if (!st) return; st.supervised = el.checked; save(); bus.render(); },
  'swim-toggle': el => {
    const st = state.activeSwim?.sets[+el.dataset.i]; if (!st) return;
    if (!st.done && isUW(st) && !st.supervised) return toast('Underwater sets need a lifeguard or coach watching.');
    const inp = document.getElementById(`sa-${el.dataset.i}`);
    if (inp && inp.value) st.avg = parseTime(inp.value);
    st.done = !st.done; if (st.done) feedback('done');
    save(); bus.render();
  },
  'swim-add-set': () => { formTarget = { where: 'active', index: null }; openSheet(setFormHtml(null)); },
  'swim-set-menu': el => {
    const i = +el.dataset.i, n = state.activeSwim.sets.length;
    openSheet(`<div class="sheet-hd"><h2>${esc(setLabel(state.activeSwim.sets[i]))}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
      <div class="menu"><button class="btn wide" data-act="swim-set-edit" data-i="${i}">Edit set</button>
      ${i > 0 ? `<button class="btn wide" data-act="swim-set-move" data-i="${i}" data-d="-1">Move up</button>` : ''}
      ${i < n - 1 ? `<button class="btn wide" data-act="swim-set-move" data-i="${i}" data-d="1">Move down</button>` : ''}
      <button class="btn wide danger" data-act="swim-set-remove" data-i="${i}">Remove set</button></div>`);
  },
  'swim-set-edit': el => { formTarget = { where: 'active', index: +el.dataset.i }; openSheet(setFormHtml(state.activeSwim.sets[+el.dataset.i])); },
  'swim-set-move': el => { const s = state.activeSwim.sets, i = +el.dataset.i, j = i + +el.dataset.d; if (j >= 0 && j < s.length) [s[i], s[j]] = [s[j], s[i]]; save(); closeSheet(); bus.render(); },
  'swim-set-remove': el => { state.activeSwim.sets.splice(+el.dataset.i, 1); save(); closeSheet(); bus.render(); },
  'swim-set-save': form => {
    const set = readSet(form);
    if (formTarget.where === 'active') {
      const sets = state.activeSwim.sets;
      if (formTarget.index == null) sets.push({ ...set, avg: null, done: false, supervised: false, lastAvg: null });
      else Object.assign(sets[formTarget.index], set);
      save(); closeSheet(); bus.render();
    } else {
      if (formTarget.index == null) tplDraft.items.push(set); else tplDraft.items[formTarget.index] = set;
      openTpl();
    }
  },
  'swim-finish': finish,
  'swim-discard': el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to discard'; return; }
    state.activeSwim = null; save(); bus.render(); toast('Swim discarded');
  },
  'swim-detail': el => {
    const s = state.swims.find(x => x.id === el.dataset.id); if (!s) return;
    const t = totals(s), u = poolUnit(s.pool);
    openSheet(`<div class="sheet-hd"><div><div class="eyebrow">${fmtDate(s.date, { weekday: 'long', month: 'short', day: 'numeric' })} · ${poolName(s.pool)}</div><h2>${esc(s.name)}</h2></div><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
      <div class="stats3"><div class="stat"><span>Distance</span><b>${n0(t.dist)}</b><small>${u}</small></div><div class="stat"><span>Pace</span><b>${t.pace ? mmss(t.pace) : '–'}</b><small>/100 ${u}</small></div><div class="stat"><span>Effort</span><b>${s.effort ? `${s.effort}/10` : '–'}</b></div></div>
      ${s.sets.filter(x => x.done).map(x => `<div class="entry static"><span class="e-name">${esc(setLabel(x))}${x.gear?.length ? `<small>${esc(x.gear.join(' · '))}</small>` : ''}</span><span class="mono small">${x.avg ? fmtTime(x.avg) : ''}</span></div>`).join('')}
      <button class="link danger" data-act="swim-delete" data-id="${s.id}">Delete this swim</button>`);
  },
  'swim-delete': el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to delete'; return; }
    state.swims = state.swims.filter(s => s.id !== el.dataset.id); save(); closeSheet(); bus.render(); toast('Swim deleted');
  },
  'swim-save-as-tpl': el => {
    const s = state.swims.find(x => x.id === el.dataset.id); if (!s) return;
    tplDraft = { id: uid(), name: s.name === 'Swim' ? 'My swim' : s.name, isNew: true,
      items: s.sets.map(({ reps, dist, stroke, gear, interval, minutes, note, underwater }) => ({ reps, dist, stroke, gear, interval, minutes, note, underwater })) };
    openTpl();
  },
  'swim-tpl-new': () => { tplDraft = { id: uid(), name: 'New swim', items: [], isNew: true }; openTpl(); },
  'swim-tpl-edit': el => { tplDraft = clone(state.swimTemplates.find(t => t.id === el.dataset.id)); openTpl(); },
  'swim-tpl-name': el => { tplDraft.name = el.value; },
  'swim-tpl-add-set': () => { formTarget = { where: 'tpl', index: null }; openSheet(setFormHtml(null)); },
  'swim-tpl-edit-set': el => { formTarget = { where: 'tpl', index: +el.dataset.i }; openSheet(setFormHtml(tplDraft.items[+el.dataset.i])); },
  'swim-tpl-move': el => { const i = +el.dataset.i, it = tplDraft.items; if (i > 0) [it[i - 1], it[i]] = [it[i], it[i - 1]]; setSheet(tplHtml()); },
  'swim-tpl-remove': el => { tplDraft.items.splice(+el.dataset.i, 1); setSheet(tplHtml()); },
  'swim-tpl-save': () => {
    const d = tplDraft; d.name = d.name.trim() || 'Swim';
    const isNew = d.isNew; delete d.isNew;
    const i = state.swimTemplates.findIndex(t => t.id === d.id);
    if (i >= 0) state.swimTemplates[i] = d; else state.swimTemplates.push(d);
    save(); closeSheet(); bus.render(); toast(isNew ? 'Swim template created' : 'Swim template saved');
  },
  'swim-tpl-delete': el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to delete'; return; }
    state.swimTemplates = state.swimTemplates.filter(t => t.id !== tplDraft.id); save(); closeSheet(); bus.render();
  },
};
