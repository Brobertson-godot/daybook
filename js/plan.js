// Weekly plan: Mon–Sun mix of lifting, swims, runs, video workouts and rest.
// Effort steers it: after a hard streak or a load spike, Today suggests a lighter option.
import { state, save } from './store.js';
import { today, addDays, startOfWeek, esc, parseYmd } from './util.js';
import { DAY_NAMES, RUN_TYPES, VIDEO_TAGS, DEFAULT_PLAN } from './data.js';
import { allLogs, easyDayReason } from './effort.js';
import { pickVideo } from './videos.js';
import { openSheet, closeSheet, setSheet, toast, bus } from './ui.js';

const clone = x => JSON.parse(JSON.stringify(x));
export const dayIndex = d => (parseYmd(d).getDay() + 6) % 7;

export function itemLabel(it) {
  if (it.kind === 'lift') return state.templates.find(t => t.id === it.ref)?.name || 'Lifting';
  if (it.kind === 'swim') return state.swimTemplates.find(t => t.id === it.ref)?.name || 'Swim';
  if (it.kind === 'run') return `${it.runType} run`;
  if (it.kind === 'video') return `${it.tag} video`;
  return 'Rest';
}
const kindWord = { lift: 'Lifting', swim: 'Pool', run: 'Run', video: 'Video', rest: 'Rest' };

export function itemDone(it, date) {
  if (it.kind === 'lift') return state.sessions.some(s => s.end && s.date === date && (!it.ref || s.templateId === it.ref));
  if (it.kind === 'swim') return state.swims.some(s => s.end && s.date === date && (!it.ref || s.templateId === it.ref)) || state.fitbitActs.some(a => a.date === date && /swim/i.test(a.name));
  if (it.kind === 'run') return state.runs.some(r => r.date === date) || state.fitbitActs.some(a => a.date === date && /run/i.test(a.name));
  if (it.kind === 'video') return state.videoLogs.some(v => v.date === date);
  return state.restDays.includes(date);
}
const dayEffort = date => Math.max(0, ...allLogs().filter(l => l.date === date && l.effort).map(l => l.effort));

function startButton(it) {
  if (it.kind === 'lift') return `<button class="btn sm primary" data-act="start-template" data-id="${esc(it.ref)}">Start</button>`;
  if (it.kind === 'swim') return `<button class="btn sm primary" data-act="start-swim" data-id="${esc(it.ref)}">Start</button>`;
  if (it.kind === 'run') return `<button class="btn sm primary" data-act="log-run" data-type="${esc(it.runType)}" data-note="${esc(it.note || '')}">Log</button>`;
  if (it.kind === 'video') {
    const v = pickVideo(it.tag);
    return v ? `<button class="btn sm primary" data-act="video-play" data-id="${v.id}">Play</button>` : `<button class="btn sm" data-act="video-add" data-tag="${esc(it.tag)}">Add one</button>`;
  }
  return `<button class="btn sm" data-act="rest-day">Mark rest</button>`;
}
function itemSub(it) {
  if (it.kind === 'video') { const v = pickVideo(it.tag); return v ? v.title : `Save a ${it.tag.toLowerCase()} video to your library`; }
  if (it.kind === 'run') return it.note || '';
  if (it.kind === 'lift') { const t = state.templates.find(x => x.id === it.ref); return t ? t.items.slice(0, 3).map(i => i.name).join(' · ') : ''; }
  if (it.kind === 'swim') { const t = state.swimTemplates.find(x => x.id === it.ref); return t ? `${t.items.length} sets` : ''; }
  return 'Recovery counts toward your streak';
}

// Today screen card.
export function todayCardHtml() {
  const t = today(), items = state.plan[dayIndex(t)] || [];
  const reason = easyDayReason();
  const pending = items.filter(it => it.kind !== 'rest' && !itemDone(it, t));
  const light = reason && pending.length ? pickVideo('Recovery', true) || pickVideo('Mobility', true) : null;
  return `<section class="panel train-card"><div class="lbl">Today's plan · ${DAY_NAMES[dayIndex(t)]}</div>
    ${items.length ? items.map(it => `<div class="plan-row"><span class="e-name"><b>${esc(itemLabel(it))}</b><small>${esc(itemSub(it))}</small></span>
      ${itemDone(it, t) ? '<span class="done-mark" aria-label="Done">✓</span>' : startButton(it)}</div>`).join('')
      : '<p class="empty">Nothing planned today.</p>'}
    ${reason && pending.length ? `<p class="nudge">${esc(reason)} Consider a lighter day: ${light ? '' : 'do today\'s session at an easy 5 or 6 out of 10.'}</p>
      ${light ? `<button class="btn sm" data-act="video-play" data-id="${light.id}">Swap for ${esc(light.title)}</button>` : ''}` : ''}
    <div class="tc-actions"><a href="#train" class="btn sm">See the week</a></div>
  </section>`;
}

// Train tab week view.
export function weekHtml() {
  const mon = startOfWeek(today()), t = today();
  return `<section class="week">${DAY_NAMES.map((name, i) => {
    const date = addDays(mon, i), items = state.plan[i] || [], eff = dayEffort(date);
    const done = items.length && items.every(it => itemDone(it, date));
    return `<div class="week-day${date === t ? ' today' : ''}"><b>${name}</b>
      <span class="e-name">${items.length ? esc(items.map(itemLabel).join(' + ')) : 'Nothing planned'}</span>
      <span class="dot${eff ? ' done' : done ? ' ok' : ''}" title="${eff ? `Effort ${eff}/10` : ''}">${eff || (done ? '✓' : '')}</span></div>`;
  }).join('')}</section>`;
}

// ---------- Editor ----------
let draft = null;
function editorHtml() {
  const opts = [
    ...state.templates.map(t => [`lift:${t.id}`, `Lifting · ${t.name}`]),
    ...state.swimTemplates.map(t => [`swim:${t.id}`, `Pool · ${t.name}`]),
    ...RUN_TYPES.map(r => [`run:${r}`, `Run · ${r}`]),
    ...VIDEO_TAGS.map(v => [`video:${v}`, `Video · ${v}`]),
    ['rest:', 'Rest day'],
  ];
  return `<div class="sheet-hd"><h2>Weekly plan</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  ${DAY_NAMES.map((name, d) => `<div class="plan-day"><div class="lbl">${name}</div>
    ${(draft[d] || []).map((it, i) => `<div class="tpl-item"><span class="ti-name">${kindWord[it.kind]} · ${esc(itemLabel(it))}${it.note ? `<small class="muted"> · ${esc(it.note)}</small>` : ''}</span>
      <button class="icon-btn sm" data-act="plan-remove" data-d="${d}" data-i="${i}" aria-label="Remove">×</button></div>`).join('')}
    <select class="input sm" data-change="plan-add" data-d="${d}" aria-label="Add to ${name}"><option value="">+ Add to ${name}</option>${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>
  </div>`).join('')}
  <div class="sheet-actions"><button class="btn" data-act="plan-reset">Starter plan</button><button class="btn primary" data-act="plan-save">Save plan</button></div>`;
}

export const actions = {
  'plan-edit': () => { draft = clone(state.plan); openSheet(editorHtml()); },
  'plan-remove': el => { draft[+el.dataset.d].splice(+el.dataset.i, 1); setSheet(editorHtml()); },
  'plan-add': el => {
    const [kind, val] = el.value.split(':'); if (!kind) return;
    const it = kind === 'lift' || kind === 'swim' ? { kind, ref: val } : kind === 'run' ? { kind, runType: val } : kind === 'video' ? { kind, tag: val } : { kind: 'rest' };
    (draft[+el.dataset.d] = draft[+el.dataset.d] || []).push(it);
    setSheet(editorHtml());
  },
  'plan-reset': el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to reset'; return; }
    draft = clone(DEFAULT_PLAN); setSheet(editorHtml());
  },
  'plan-save': () => { state.plan = draft; save(); closeSheet(); bus.render(); toast('Plan saved'); },
};
