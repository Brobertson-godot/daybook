// Effort: "how hard was that?" (1–10 session rating), training load, and hard-streak detection.
// Session load = effort × minutes (Foster's session-RPE method).
import { state } from './store.js';
import { today, addDays, esc, n0, startOfWeek, daysBetween } from './util.js';
import { openSheet, closeSheet } from './ui.js';

export const EFFORT_TEXT = {
  1: 'Very easy. Barely working.', 2: 'Easy.', 3: 'Easy. Could chat the whole time.', 4: 'Moderate.',
  5: 'Moderate. Breathing harder, still in control.', 6: 'Somewhat hard.', 7: 'Hard. Could have done 2–3 more reps.',
  8: 'Hard. Maybe 2 more reps.', 9: 'Very hard. One more rep at most.', 10: 'Maximal. Nothing left.',
};

const mins = (a, b) => Math.max(1, Math.round((b - a) / 60000));

// Every finished session of any kind, newest first.
export function allLogs() {
  const out = [];
  state.sessions.filter(s => s.end).forEach(s => out.push({ type: 'lift', id: s.id, date: s.date, at: s.start, minutes: mins(s.start, s.end), effort: s.effort, name: s.name }));
  state.swims.filter(s => s.end).forEach(s => out.push({ type: 'swim', id: s.id, date: s.date, at: s.start, minutes: mins(s.start, s.end), effort: s.effort, name: s.name }));
  state.runs.forEach(r => out.push({ type: 'run', id: r.id, date: r.date, at: r.at, minutes: Math.max(1, Math.round(r.sec / 60)), effort: r.effort, name: `${r.runType} run` }));
  state.videoLogs.forEach(v => out.push({ type: 'video', id: v.id, date: v.date, at: v.at, minutes: v.minutes, effort: v.effort, name: v.title }));
  return out.sort((a, b) => b.at - a.at);
}
export const loadOf = x => (x.effort || 0) * (x.minutes || 0);

// Load per Monday-start week, oldest first.
export function weeklyLoads(weeks = 8) {
  const thisWeek = startOfWeek(today());
  const rows = [...Array(weeks)].map((_, i) => ({ start: addDays(thisWeek, -7 * (weeks - 1 - i)), load: 0 }));
  allLogs().forEach(l => {
    const w = startOfWeek(l.date);
    const row = rows.find(r => r.start === w);
    if (row) row.load += loadOf(l);
  });
  return rows;
}

// Why today might want to be lighter, or null.
export function easyDayReason() {
  const rated = allLogs().filter(l => l.effort);
  const recent = rated.filter(l => daysBetween(l.date, today()) <= 6).slice(0, 3);
  if (recent.length === 3 && recent.every(l => l.effort >= 8)) return 'Your last three sessions were all 8 or higher out of 10.';
  const last7 = rated.filter(l => daysBetween(l.date, today()) <= 6).reduce((a, l) => a + loadOf(l), 0);
  const prev = [1, 2, 3].map(w => rated.filter(l => { const d = daysBetween(l.date, today()); return d > 7 * w - 1 && d <= 7 * w + 6; }).reduce((a, l) => a + loadOf(l), 0));
  const avgPrev = prev.reduce((a, b) => a + b, 0) / 3;
  if (avgPrev > 300 && last7 > avgPrev * 1.5) return `This week's training load (${n0(last7)}) is more than 1.5× your recent average (${n0(avgPrev)}).`;
  return null;
}

// The effort sheet. exercises: optional [{name}] to ask "reps left on your last set".
// onSave({ effort, rir: {index: 0|1|2|3} })
export function openEffort({ title, minutes, exercises = [], onSave, onSkip }) {
  let effort = null;
  const rir = {};
  const html = () => `<div class="sheet-hd"><div><div class="eyebrow">${esc(title)} · ${minutes} min</div><h2>How hard was it?</h2></div></div>
    <div class="scale10" role="radiogroup" aria-label="Effort from 1 to 10">
      ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button type="button" role="radio" aria-checked="${effort === n}" data-act="effort-pick" data-n="${n}">${n}</button>`).join('')}
    </div>
    <p class="effort-text" id="effort-text">${effort ? `<b>${effort}</b> · ${EFFORT_TEXT[effort]}` : 'Rate the whole session, not just the hardest part.'}</p>
    ${exercises.length ? `<div class="block"><div class="lbl">Reps left on your last set (optional)</div>
      ${exercises.map((e, i) => `<div class="rir-row"><span class="e-name">${esc(e.name)}</span><span class="rir">${[0, 1, 2, 3].map(v => `<button type="button" aria-pressed="${rir[i] === v}" data-act="rir-pick" data-i="${i}" data-v="${v}">${v === 3 ? '3+' : v}</button>`).join('')}</span></div>`).join('')}</div>` : ''}
    <div class="sheet-actions"><button type="button" class="btn" data-act="effort-skip">Skip</button><button type="button" class="btn primary" data-act="effort-save" ${effort ? '' : 'disabled'}>Save</button></div>`;
  effortCtx = {
    pick(n) { effort = n; redraw(); },
    rir(i, v) { rir[i] = rir[i] === v ? undefined : v; redraw(); },
    save() { const cb = onSave; effortCtx = null; closeSheet(); cb?.({ effort, rir }); },
    skip() { const cb = onSkip || onSave; effortCtx = null; closeSheet(); cb?.({ effort: null, rir }); },
  };
  const redraw = () => { const s = document.querySelector('.sheet'); if (s) s.innerHTML = '<div class="grab"></div>' + html(); };
  openSheet(html());
}
let effortCtx = null;

export const actions = {
  'effort-pick': el => effortCtx?.pick(+el.dataset.n),
  'rir-pick': el => effortCtx?.rir(+el.dataset.i, +el.dataset.v),
  'effort-save': () => effortCtx?.save(),
  'effort-skip': () => effortCtx?.skip(),
};
