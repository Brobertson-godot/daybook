// The + button in the middle of the tab bar: log anything from any screen.
import { state } from './store.js';
import { today, esc } from './util.js';
import { openSheet, closeSheet, bus } from './ui.js';
import { mealForNow, mealLabel } from './eat.js';
import { dayIndex, itemLabel } from './plan.js';

function openQuick() {
  const items = state.plan[dayIndex(today())] || [];
  const lift = items.find(i => i.kind === 'lift'), swim = items.find(i => i.kind === 'swim');
  const meal = mealForNow();
  const liftBtn = state.active
    ? `<button class="btn" data-act="quick-train">Workout<small>back to ${esc(state.active.name)}</small></button>`
    : lift ? `<button class="btn" data-act="start-template" data-id="${esc(lift.ref)}">Lift<small>${esc(itemLabel(lift))}</small></button>`
      : '<button class="btn" data-act="start-empty">Lift<small>empty workout</small></button>';
  const swimBtn = state.activeSwim
    ? `<button class="btn" data-act="quick-train">Swim<small>back to ${esc(state.activeSwim.name)}</small></button>`
    : swim ? `<button class="btn" data-act="start-swim" data-id="${esc(swim.ref)}">Swim<small>${esc(itemLabel(swim))}</small></button>`
      : '<button class="btn" data-act="start-swim-empty">Swim<small>empty swim</small></button>';
  openSheet(`<div class="sheet-hd"><h2>Log something</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
    <div class="quick-grid">
      <button class="btn primary" data-act="add-food" data-meal="${meal}">Food<small>${mealLabel(meal)}</small></button>
      <button class="btn" data-act="rough-estimate" data-meal="${meal}">Rough estimate<small>calories only</small></button>
      ${liftBtn}${swimBtn}
      <button class="btn" data-act="log-run">Run<small>distance and time</small></button>
      <button class="btn" data-act="quick-weight">Weight<small>today's weigh-in</small></button>
    </div>`);
}

export const actions = {
  'quick-open': openQuick,
  'quick-train': () => { closeSheet(); if (location.hash !== '#train') location.hash = '#train'; else bus.render(); },
  'quick-weight': () => {
    const t = today(), w = state.weights.find(x => x.date === t);
    openSheet(`<div class="sheet-hd"><h2>Today's weight</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
      <form class="inline-form" data-submit="log-weight"><input class="input" id="bw" name="bw" type="number" inputmode="decimal" step="0.1" min="0" value="${w ? w.w : ''}" aria-label="Weight in ${state.settings.unit}">
      <span class="unit mono">${state.settings.unit}</span><button class="btn primary" type="submit">Save</button></form>`);
    setTimeout(() => document.getElementById('bw')?.focus(), 60);
  },
};
