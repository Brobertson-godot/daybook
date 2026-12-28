// Today tab: one screen with food, training and the streak.
import { state, save } from './store.js';
import { today, fmtDate, n0, esc } from './util.js';
import { dayEntries, totals, streak, sessionsOn, checkinDue, recentFoods } from './calc.js';
import { ring, macroBar, toast, bus, ICONS } from './ui.js';
import { MEALS } from './data.js';
import { logFood, mealForNow, mealLabel } from './eat.js';
import { nextTemplate } from './train.js';
import { todayCardHtml } from './plan.js';
import { countdownHtml } from './ift.js';
import { fitbitCardHtml } from './fitbit.js';

let recents = [];

export function render() {
  const t = today(), g = state.goals, entries = dayEntries(t), tot = totals(entries), st = streak();
  const done = sessionsOn(t), rest = state.restDays.includes(t);
  const h = new Date().getHours();
  const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const title = state.active ? state.active.name : state.activeSwim ? state.activeSwim.name : done.length ? `${done[0].name} done` : rest ? 'Rest day' : greet;
  const meal = mealForNow();
  const left = g.kcal - tot.kcal;
  recents = recentFoods(8);

  const meals = MEALS.map(([k, l]) => {
    const list = entries.filter(e => e.meal === k);
    if (!list.length) return '';
    return `<a class="entry" href="#eat"><span class="e-name">${l}<small>${esc(list.slice(0, 3).map(e => e.name).join(', '))}${list.length > 3 ? ` +${list.length - 3} more` : ''}</small></span>
      <span class="mono">${n0(totals(list).kcal)}</span></a>`;
  }).join('');

  return `
  <header class="hd">
    <div class="hd-main"><div class="eyebrow">${fmtDate(t, { weekday: 'long', month: 'short', day: 'numeric' })}</div><h1>${esc(title)}</h1></div>
    <div class="hd-side">
      <div class="streak"><b>${st.count}</b><span>day streak</span></div>
      <a href="#settings" class="icon-btn" aria-label="Settings">${ICONS.gear}</a>
    </div>
  </header>
  ${countdownHtml()}
  ${st.atRisk ? `<p class="nudge">Yesterday was a miss, and one miss is fine. Log anything today to keep your ${st.count}-day streak.</p>` : ''}
  ${!state.profile ? `<button class="banner" data-act="open-setup"><b class="serif-i">Start here.</b> Set your calorie and protein targets from your height, weight and goal. Takes a minute.</button>` : ''}
  ${checkinDue() ? `<button class="banner" data-act="open-checkin"><span class="hl">Weekly check-in</span> is ready. See how the week went and whether to adjust anything.</button>` : ''}

  <section class="panel fuel">
    ${ring(tot.kcal / g.kcal, n0(tot.kcal), `of ${n0(g.kcal)} kcal`)}
    <div class="macros">
      ${macroBar('Protein', tot.p, g.p, 'p')}${macroBar('Carbs', tot.c, g.c, 'c')}${macroBar('Fat', tot.f, g.f, 'f')}
      <p class="left mono">${left >= 0 ? `${n0(left)} kcal left` : `${n0(-left)} kcal over`}</p>
    </div>
  </section>

  ${trainingCard(t, done, rest)}
  ${fitbitCardHtml()}

  <section class="block">
    <div class="lbl">Quick add · ${mealLabel(meal)}</div>
    <div class="chips">
      ${recents.map((f, i) => `<button class="chip" data-act="quick-log" data-i="${i}">${esc(f.name)}</button>`).join('')}
      <button class="chip plus" data-act="add-food" data-meal="${meal}">+ Food</button>
      <button class="chip ghost" data-act="rough-estimate" data-meal="${meal}">Rough estimate</button>
    </div>
  </section>

  <section class="block">
    <div class="lbl">Today's food</div>
    ${meals || '<p class="empty">Nothing logged yet. Tap + Food, or a quick-add once you have some favorites.</p>'}
  </section>`;
}

function trainingCard(t, done, rest) {
  if (state.activeSwim) {
    const a = state.activeSwim, n = a.sets.filter(s => s.done).length;
    return `<section class="panel train-card"><div class="lbl">Swim in progress</div>
      <div class="tc-row"><div><b>${esc(a.name)}</b><span class="mono small muted">${n} of ${a.sets.length} sets done</span></div>
      <a class="btn primary" href="#train">Continue</a></div></section>`;
  }
  if (state.active) {
    const a = state.active;
    const sets = a.exercises.reduce((n, e) => n + e.sets.filter(s => s.done).length, 0);
    const total = a.exercises.reduce((n, e) => n + e.sets.length, 0);
    return `<section class="panel train-card"><div class="lbl">Workout in progress</div>
      <div class="tc-row"><div><b>${esc(a.name)}</b><span class="mono small muted">${sets} of ${total} sets done</span></div>
      <a class="btn primary" href="#train">Continue</a></div></section>`;
  }
  if (state.plan?.some(d => d.length)) return todayCardHtml();
  if (done.length) {
    const s = done[0];
    const sets = s.exercises.reduce((n, e) => n + e.sets.length, 0);
    return `<section class="panel train-card"><div class="lbl">Trained today</div>
      <div class="tc-row"><div><b>${esc(s.name)}</b><span class="mono small muted">${Math.round((s.end - s.start) / 60000)} min · ${sets} sets</span></div>
      ${s.prs?.length ? `<span class="hl swipe">${s.prs.length} PR${s.prs.length > 1 ? 's' : ''}</span>` : ''}</div></section>`;
  }
  if (rest) {
    return `<section class="panel train-card"><div class="lbl">Rest day</div>
      <div class="tc-row"><p class="small">Recovery is part of the plan. Today still counts toward your streak.</p>
      <button class="link" data-act="undo-rest">Undo</button></div></section>`;
  }
  const nt = nextTemplate();
  return `<section class="panel train-card"><div class="lbl">Today's training</div>
    ${nt ? `<div class="tc-row"><div><b>${esc(nt.name)}</b><span class="small muted">${esc(nt.items.slice(0, 3).map(i => i.name).join(' · '))}${nt.items.length > 3 ? ' …' : ''}</span></div>
      <button class="btn primary" data-act="start-template" data-id="${nt.id}">Start</button></div>` : ''}
    <div class="tc-actions"><a href="#train" class="btn sm">Pick another</a><button class="btn sm" data-act="rest-day">Rest day</button></div>
  </section>`;
}

export const actions = {
  'quick-log': el => {
    const f = recents[+el.dataset.i]; if (!f) return;
    const meal = mealForNow();
    const e = logFood(f, f.qty || 1, meal, today());
    bus.render();
    toast(`Logged ${f.name} to ${mealLabel(meal)}`, { label: 'Undo', fn: () => { state.log = state.log.filter(x => x.id !== e.id); save(); bus.render(); } });
  },
  'rest-day': () => { const t = today(); if (!state.restDays.includes(t)) state.restDays.push(t); save(); bus.render(); toast('Rest day logged'); },
  'undo-rest': () => { state.restDays = state.restDays.filter(d => d !== today()); save(); bus.render(); },
};
