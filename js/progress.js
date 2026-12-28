// Progress tab: weight trend, weekly numbers, lift history, the year heatmap and check-ins.
import { state, save } from './store.js';
import { today, addDays, daysBetween, esc, fmtDate, n0, n1, fmtW, e1rm } from './util.js';
import { weightSeries, weeklyRate, weekReview, exHistory, bestE1rm, heatLevels, finishedSessions } from './calc.js';
import { lineChart, heatmap, openSheet, closeSheet, toast, bus } from './ui.js';
import { panelHtml as iftPanelHtml } from './ift.js';
import { weeklyLoads, easyDayReason } from './effort.js';
import { recoveryHtml } from './fitbit.js';

let liftSel = null;

// Weekly training load (effort × minutes), last 8 weeks, as bars.
function loadHtml() {
  const rows = weeklyLoads(8);
  if (!rows.some(r => r.load)) return `<section class="block"><div class="lbl">Training load</div><p class="empty">Rate your sessions (1–10) when you finish them, and your weekly load shows up here.</p></section>`;
  const W = 340, H = 140, L = 8, B = 20, T = 14, max = Math.max(...rows.map(r => r.load)) || 1;
  const bw = (W - L * 2) / rows.length;
  const reason = easyDayReason();
  return `<section class="block"><div class="lbl">Training load · effort × minutes</div>
    <svg class="chart bars" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly training load">
      ${rows.map((r, i) => { const h = (r.load / max) * (H - T - B), x = L + i * bw + 3, y = H - B - h; return `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${h.toFixed(1)}" class="${i === rows.length - 1 ? 'now' : ''}"/>
        ${r.load ? `<text x="${(x + (bw - 6) / 2).toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle">${n0(r.load)}</text>` : ''}
        <text x="${(x + (bw - 6) / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle">${fmtDate(r.start, { month: 'numeric', day: 'numeric' })}</text>`; }).join('')}
    </svg>
    ${reason ? `<p class="nudge">${esc(reason)} An easier day or two helps you absorb the work.</p>` : ''}</section>`;
}

const liftNames = () => {
  const counts = new Map();
  finishedSessions().forEach(s => s.exercises.forEach(e => counts.set(e.name, (counts.get(e.name) || 0) + 1)));
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
};

function liftChart(name) {
  const hist = exHistory(name).reverse();
  if (!hist.length) return '';
  const first = hist[0].s.date;
  const pts = hist.map(h => ({ x: daysBetween(first, h.s.date), y: bestE1rm(h.sets) }));
  let best = null;
  hist.forEach(h => h.sets.forEach(x => { if (!best || e1rm(x.w, x.r) > e1rm(best.w, best.r)) best = x; }));
  const u = state.settings.unit;
  return `${pts.length > 1 ? lineChart(pts, { lineKey: 'y', dotKey: 'y', xFmt: x => fmtDate(addDays(first, Math.round(x)), { month: 'short', day: 'numeric' }) }) : ''}
    <p class="small">Best set <span class="mono">${fmtW(best.w)} ${u} × ${best.r}</span> · estimated 1RM <span class="mono">${n0(e1rm(best.w, best.r))} ${u}</span> · ${hist.length} session${hist.length > 1 ? 's' : ''}</p>`;
}

export function render() {
  const u = state.settings.unit, t = today();
  const ser = weightSeries(), rate = weeklyRate(), last = ser.at(-1);
  const todayW = state.weights.find(w => w.date === t);
  const recent = ser.filter(p => daysBetween(p.date, t) <= 120);
  const first = recent[0]?.date;
  const pts = recent.map(p => ({ x: daysBetween(first, p.date), raw: p.w, trend: p.trend }));
  const r = weekReview();
  const lifts = liftNames();
  if (!liftSel || !lifts.includes(liftSel)) liftSel = lifts[0] || null;

  return `<header class="hd"><div><div class="eyebrow">Progress</div><h1>How it's going</h1></div></header>

  ${iftPanelHtml()}

  <section class="panel">
    <div class="lbl">Body weight</div>
    <form class="inline-form" data-submit="log-weight">
      <input class="input" id="bw" name="bw" type="number" inputmode="decimal" step="0.1" min="0" placeholder="${last ? fmtW(last.w) : "Today's weight"}" value="${todayW ? fmtW(todayW.w) : ''}" aria-label="Today's weight in ${u}">
      <span class="unit mono">${u}</span>
      <button class="btn primary" type="submit">${todayW ? 'Update' : 'Log'}</button>
    </form>
    ${last ? `<p class="small">Trend <span class="mono">${n1(last.trend)} ${u}</span>${rate != null ? ` · <span class="mono">${rate > 0 ? '+' : ''}${n1(rate)} ${u}/week</span>` : ' · log a few more weigh-ins to see your weekly rate'}</p>`
      : '<p class="empty">Weigh in a few mornings a week. The line smooths out day-to-day water swings so you see the real trend.</p>'}
    ${pts.length > 1 ? lineChart(pts, { dotKey: 'raw', lineKey: 'trend', fmtY: v => n1(v), xFmt: x => fmtDate(addDays(first, Math.round(x)), { month: 'short', day: 'numeric' }) }) : ''}
  </section>

  <section class="block">
    <div class="lbl">Last 7 days</div>
    <div class="stats">
      <div class="stat"><span>Avg calories</span><b>${r.loggedDays ? n0(r.avgKcal) : '–'}</b><small>target ${n0(state.goals.kcal)}</small></div>
      <div class="stat"><span>Avg protein</span><b>${r.loggedDays ? n0(r.avgP) + ' g' : '–'}</b><small>target ${state.goals.p} g</small></div>
      <div class="stat"><span>Workouts</span><b>${r.workouts}</b><small>in 7 days</small></div>
      <div class="stat"><span>Days logged</span><b>${r.loggedDays}/7</b><small>food diary</small></div>
    </div>
    <button class="btn wide" data-act="open-checkin">Weekly check-in</button>
  </section>

  ${loadHtml()}
  ${recoveryHtml()}

  <section class="panel">
    <div class="lbl">Lifts · estimated one-rep max</div>
    ${lifts.length ? `<select class="input" id="lift-sel" data-change="lift-sel" aria-label="Exercise">${lifts.map(n => `<option value="${esc(n)}" ${n === liftSel ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>${liftChart(liftSel)}`
      : '<p class="empty">Finish a workout to start your lift history.</p>'}
  </section>

  <section class="block">
    <div class="lbl">Your year</div>
    <div class="heat-wrap" id="heat-wrap">${heatmap(heatLevels(), t)}</div>
    <div class="legend"><span><i class="l0"></i>Nothing</span><span><i class="l1"></i>Food or rest</span><span><i class="l2"></i>Workout</span><span><i class="l3"></i>Both</span></div>
  </section>

  ${state.checkins.length ? `<section class="block"><div class="lbl">Past check-ins</div>
    ${state.checkins.slice(-5).reverse().map(c => `<div class="entry static"><span class="e-name">${fmtDate(c.date, { month: 'short', day: 'numeric' })}<small>${esc(c.note || 'No note')}</small></span>
      <span class="mono small">${c.delta ? `${c.delta > 0 ? '+' : ''}${c.delta} kcal` : 'no change'}</span></div>`).join('')}</section>` : ''}`;
}

export function after() {
  const w = document.getElementById('heat-wrap');
  if (w) w.scrollLeft = w.scrollWidth;
}

export function openCheckin() {
  const r = weekReview(), g = state.goals, u = state.settings.unit;
  openSheet(`<div class="sheet-hd"><div><div class="eyebrow">${fmtDate(r.dates[0], { month: 'short', day: 'numeric' })} – ${fmtDate(r.dates[6], { month: 'short', day: 'numeric' })}</div><h2>Weekly check-in</h2></div>
    <button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <div class="stats">
    <div class="stat"><span>Days logged</span><b>${r.loggedDays}/7</b></div>
    <div class="stat"><span>Workouts</span><b>${r.workouts}</b></div>
    <div class="stat"><span>Avg calories</span><b>${r.loggedDays ? n0(r.avgKcal) : '–'}</b><small>target ${n0(g.kcal)}</small></div>
    <div class="stat"><span>Weight trend</span><b>${r.rate != null ? `${r.rate > 0 ? '+' : ''}${n1(r.rate)}` : '–'}</b><small>${u} per week</small></div>
  </div>
  <div class="panel advice"><p>${esc(r.note)}</p>${r.delta ? `<p class="mono small">Suggested target: ${n0(g.kcal + r.delta)} kcal</p>` : ''}</div>
  <form data-submit="save-checkin" data-delta="${r.delta}" class="form">
    <label class="field"><span>What went well? What will you change?</span><textarea id="ci-note" name="note" rows="3" placeholder="Hit protein 5 of 7 days. Meal prep Sunday."></textarea></label>
    ${r.delta ? `<label class="check-row"><input type="checkbox" name="apply" checked> Change my target by ${r.delta > 0 ? '+' : ''}${r.delta} kcal (carbs ${r.delta > 0 ? '+' : ''}${r.delta / 4} g)</label>` : ''}
    <button class="btn primary wide" type="submit">Save check-in</button>
  </form>`);
}

export const actions = {
  'log-weight': form => {
    const v = parseFloat(form.bw.value);
    if (!(v > 0)) return toast('Enter your weight first.');
    const t = today(), ex = state.weights.find(w => w.date === t);
    if (ex) ex.w = v; else state.weights.push({ date: t, w: v });
    save(); closeSheet(); bus.render(); toast(`Logged ${fmtW(v)} ${state.settings.unit}`);
  },
  'lift-sel': el => { liftSel = el.value; bus.render(); },
  'open-checkin': openCheckin,
  'save-checkin': form => {
    const r = weekReview(), delta = +form.dataset.delta || 0, apply = delta && form.apply?.checked;
    if (apply) {
      state.goals.kcal = Math.max(1200, state.goals.kcal + delta);
      state.goals.c = Math.max(0, Math.round(state.goals.c + delta / 4));
    }
    state.checkins.push({ date: today(), note: form.note.value.trim(), delta: apply ? delta : 0, avgKcal: Math.round(r.avgKcal), avgP: Math.round(r.avgP), workouts: r.workouts, rate: r.rate });
    save(); closeSheet(); bus.render();
    toast(apply ? `Check-in saved. New target ${n0(state.goals.kcal)} kcal` : 'Check-in saved');
  },
};
