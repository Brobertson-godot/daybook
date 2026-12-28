// Numbers: totals, streaks, trends, progression and the weekly check-in.
import { state } from './store.js';
import { today, addDays, daysBetween, e1rm, round1, parseYmd, n0, foodKey } from './util.js';
import { EXERCISES } from './data.js';

export const dayEntries = d => state.log.filter(e => e.date === d);

export function totals(entries) {
  return entries.reduce((t, e) => {
    const q = +e.qty || 0;
    t.kcal += e.kcal * q; t.p += e.p * q; t.c += e.c * q; t.f += e.f * q;
    return t;
  }, { kcal: 0, p: 0, c: 0, f: 0 });
}

export const finishedSessions = () => state.sessions.filter(s => s.end);
export const sessionsOn = d => finishedSessions().filter(s => s.date === d);

// ---- Calorie targets (Mifflin-St Jeor) ----
export function targetsFromProfile(pr) {
  const kg = pr.unit === 'lb' ? pr.weight * 0.45359237 : pr.weight;
  const bmr = 10 * kg + 6.25 * pr.heightCm - 5 * pr.age + (pr.sex === 'female' ? -161 : 5);
  const tdee = bmr * pr.activity;
  const adj = { cut: -500, lean: -250, maintain: 0, gain: 250 }[pr.goal] ?? 0;
  const floor = pr.sex === 'female' ? 1200 : 1500;
  const kcal = Math.max(floor, Math.round((tdee + adj) / 10) * 10);
  const p = Math.round((kg / 0.45359237) * 0.8);       // 0.8 g per lb of body weight
  const f = Math.round(kcal * 0.27 / 9);              // ~27% of calories from fat
  const c = Math.max(0, Math.round((kcal - p * 4 - f * 9) / 4));
  return { kcal, p, c, f, tdee: Math.round(tdee) };
}

// ---- Forgiving streak: one missed day is fine, two in a row ends it ----
// Every day with any training (lifting, swim, run, video, or a Fitbit workout).
export function trainingDays() {
  const s = new Set();
  finishedSessions().forEach(x => s.add(x.date));
  state.swims.filter(x => x.end).forEach(x => s.add(x.date));
  state.runs.forEach(x => s.add(x.date));
  state.videoLogs.forEach(x => s.add(x.date));
  state.fitbitActs.forEach(x => s.add(x.date));
  return s;
}
export function activeDays() {
  const s = trainingDays();
  state.log.forEach(e => s.add(e.date));
  state.restDays.forEach(d => s.add(d));
  if (state.active) s.add(state.active.date);
  if (state.activeSwim) s.add(state.activeSwim.date);
  return s;
}
export function earliestDate() {
  const all = [...activeDays(), ...state.weights.map(w => w.date)].sort();
  return all[0] || null;
}
export function streak() {
  const hit = activeDays();
  if (!hit.size) return { count: 0, atRisk: false };
  const t = today(), y = addDays(t, -1);
  const earliest = [...hit].sort()[0];
  let d = hit.has(t) ? t : y, count = 0, miss = 0;
  while (d >= earliest) {
    if (hit.has(d)) { count++; miss = 0; }
    else if (++miss >= 2) break;
    d = addDays(d, -1);
  }
  return { count, atRisk: count > 0 && !hit.has(t) && !hit.has(y) };
}

// ---- Lifting ----
export const exInfo = name => EXERCISES.find(e => e.name === name) || { name, group: 'Yours', inc: 5 };
export const incFor = name => { const inc = exInfo(name).inc; return state.settings.unit === 'kg' ? inc / 2 : inc; };

export function exHistory(name, excludeId) {
  return finishedSessions()
    .filter(s => s.id !== excludeId)
    .map(s => { const ex = s.exercises.find(e => e.name === name); return { s, sets: (ex?.sets || []).filter(x => x.done), rir: ex?.rir }; })
    .filter(x => x.sets.length)
    .sort((a, b) => b.s.start - a.s.start);
}
export const bestE1rm = sets => Math.max(0, ...sets.map(x => e1rm(+x.w || 0, +x.r || 0)));

// Double progression, steered by "reps left" on the last set (reps in reserve):
// hit every set → add weight (twice the usual jump with 3+ reps left; hold if there was nothing left).
export function suggest(name, tSets, tReps) {
  const last = exHistory(name)[0];
  if (!last) return null;
  const sets = last.sets, rir = last.rir;
  const top = Math.max(...sets.map(x => +x.w || 0));
  const hitAll = sets.length >= tSets && sets.every(x => (+x.r || 0) >= tReps);
  const lastOut = sets.map(x => ({ w: x.w, r: x.r }));
  if (state.settings.autoProg === false || !hitAll) return { w: top, r: tReps, up: false, last: lastOut };
  if (rir === 0) return { w: top, r: tReps, up: false, maxed: true, last: lastOut };
  const big = rir >= 3;
  const inc = incFor(name);
  if (inc === 0 || top === 0) {
    return { w: top, r: Math.max(...sets.map(x => +x.r || 0)) + (big ? 2 : 1), up: true, big, reps: true, last: lastOut };
  }
  return { w: round1(top + inc * (big ? 2 : 1)), r: tReps, up: true, big, last: lastOut };
}

// ---- Body weight trend (exponentially smoothed) ----
export function weightSeries() {
  const ws = [...state.weights].sort((a, b) => (a.date < b.date ? -1 : 1));
  let t = null;
  return ws.map(w => { t = t == null ? w.w : t + 0.1 * (w.w - t); return { date: w.date, w: w.w, trend: t }; });
}
// Change per week from a straight-line fit over the last 3 weeks of weigh-ins.
export function weeklyRate(days = 21) {
  const end = today();
  const pts = state.weights.filter(p => daysBetween(p.date, end) <= days).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (pts.length < 4) return null;
  const x0 = pts[0].date;
  if (daysBetween(x0, pts.at(-1).date) < 7) return null;
  const xs = pts.map(p => daysBetween(x0, p.date)), ys = pts.map(p => p.w);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  return den ? (num / den) * 7 : null;
}

// ---- Weekly check-in ----
export function weekReview() {
  const end = today();
  const dates = [...Array(7)].map((_, i) => addDays(end, i - 6));
  const logged = dates.filter(d => dayEntries(d).length);
  const tots = logged.map(d => totals(dayEntries(d)));
  const avg = k => (tots.length ? tots.reduce((a, t) => a + t[k], 0) / tots.length : 0);
  const inWeek = x => x.date >= dates[0] && x.date <= end;
  const workouts = finishedSessions().filter(inWeek).length + state.swims.filter(s => s.end && inWeek(s)).length
    + state.runs.filter(inWeek).length + state.videoLogs.filter(inWeek).length;
  const rate = weeklyRate();
  const bw = weightSeries().at(-1)?.trend;
  const g = state.goals, goal = state.profile?.goal || 'maintain';
  const avgKcal = avg('kcal');
  let delta = 0, note;

  if (logged.length < 4) note = 'Log food on at least 4 days to get a calorie suggestion. Rough estimates count.';
  else if (rate == null || !bw) note = 'Weigh in 3 or more mornings a week so the check-in can read your trend.';
  else if (avgKcal > g.kcal + 150) note = `You averaged ${n0(avgKcal - g.kcal)} kcal over target. Try hitting the current target for a week before changing it.`;
  else {
    const pct = (rate / bw) * 100;
    if (goal === 'cut' || goal === 'lean') {
      if (pct > -0.15) { delta = -100; note = 'Your weight trend is flat. A small cut keeps progress moving.'; }
      else if (pct < -1) { delta = 100; note = 'You are losing more than 1% of body weight a week. Eating a little more protects muscle.'; }
      else note = 'Right on pace. Keep the same targets.';
    } else if (goal === 'gain') {
      if (pct < 0.05) { delta = 100; note = 'Your weight is not moving up. Add a little food.'; }
      else if (pct > 0.5) { delta = -100; note = 'Gaining faster than about 0.5% a week is mostly fat. Ease off slightly.'; }
      else note = 'Gaining at a lean pace. Keep going.';
    } else {
      if (pct > 0.25) { delta = -100; note = 'Trending up. Trim a little to hold steady.'; }
      else if (pct < -0.25) { delta = 100; note = 'Trending down. Add a little to hold steady.'; }
      else note = 'Holding steady. Keep the same targets.';
    }
  }
  return { dates, loggedDays: logged.length, avgKcal, avgP: avg('p'), workouts, rate, bw, delta, note };
}

export function checkinDue() {
  const first = earliestDate();
  const t = today();
  if (!first || daysBetween(first, t) < 6) return false;
  const last = state.checkins.at(-1)?.date;
  if (last && daysBetween(last, t) < 6) return false;
  return parseYmd(t).getDay() === 0 || !last || daysBetween(last, t) >= 8;
}

// ---- Food helpers ----
export function recentFoods(limit = 12) {
  const seen = new Set(), out = [];
  const sorted = state.log.filter(e => !e.rough).sort((a, b) => (b.at || 0) - (a.at || 0));
  for (const e of sorted) {
    const k = foodKey(e);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ name: e.name, brand: e.brand, serving: e.serving, kcal: e.kcal, p: e.p, c: e.c, f: e.f, qty: e.qty });
    if (out.length >= limit) break;
  }
  return out;
}

// ---- Year heatmap: 1 = food or rest day, 2 = workout, 3 = both ----
export function heatLevels() {
  const m = new Map();
  const bump = (d, v) => m.set(d, (m.get(d) || 0) | v);
  state.log.forEach(e => bump(e.date, 1));
  state.restDays.forEach(d => bump(d, 1));
  trainingDays().forEach(d => bump(d, 2));
  return m;
}
