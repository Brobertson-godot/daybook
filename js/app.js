// Entry point: loads data, routes between tabs and dispatches every tap and input.
import { load, flush } from './store.js';
import { bus, closeSheet, toast, ICONS } from './ui.js';
import * as Today from './today.js';
import * as Train from './train.js';
import * as Eat from './eat.js';
import * as Progress from './progress.js';
import * as Settings from './settings.js';
import * as Timer from './timer.js';
import * as Effort from './effort.js';
import * as Swim from './swim.js';
import * as Run from './run.js';
import * as Videos from './videos.js';
import * as Plan from './plan.js';
import * as Ift from './ift.js';
import * as Fitbit from './fitbit.js';
import * as Quick from './quicklog.js';
import * as Poolside from './poolside.js';
import * as Mock from './mock.js';
import { initSwipe } from './swipe.js';
import { applySkin } from './skins.js';
import { state } from './store.js';

const views = { today: Today, train: Train, eat: Eat, progress: Progress, settings: Settings };
const actions = Object.assign(
  { 'close-sheet': () => closeSheet() },
  Today.actions, Train.actions, Eat.actions, Progress.actions, Settings.actions, Timer.actions,
  Effort.actions, Swim.actions, Run.actions, Videos.actions, Plan.actions, Ift.actions, Fitbit.actions,
  Quick.actions, Poolside.actions, Mock.actions,
);

const current = () => { const h = location.hash.slice(1); return views[h] ? h : 'today'; };

function render() {
  const r = current();
  document.getElementById('view').innerHTML = views[r].render();
  const tab = r === 'settings' ? 'today' : r;
  document.querySelectorAll('#tabs a').forEach(a => {
    const on = a.dataset.tab === tab;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  views[r].after?.();
  document.body.classList.toggle('has-dock', !!document.querySelector('#view .dock'));
}
bus.render = render;
initSwipe();

function run(name, el, e) {
  const fn = actions[name];
  if (!fn) return;
  try {
    const out = fn(el, e);
    if (out?.catch) out.catch(err => { console.error(err); toast('Something went wrong. Try again.'); });
  } catch (err) { console.error(err); toast('Something went wrong. Try again.'); }
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  e.preventDefault();
  run(el.dataset.act, el, e);
});
document.addEventListener('input', e => { const el = e.target.closest('[data-input]'); if (el) run(el.dataset.input, el, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el) run(el.dataset.change, el, e); });
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-submit]');
  if (!f) return;
  e.preventDefault();
  run(f.dataset.submit, f, e);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.sheet')) closeSheet(); });

window.addEventListener('hashchange', () => { closeSheet(); render(); window.scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else if (!document.querySelector('.sheet')) render(); });

// Tab bar icons
document.querySelectorAll('#tabs a').forEach(a => a.insertAdjacentHTML('afterbegin', ICONS[a.dataset.tab]));

(async () => {
  await load();
  applySkin(state.settings.skin || 'logbook');
  render();
  document.body.classList.add('ready');
})();

// ---- Updates ----
// When a new version has downloaded, show a bar with a Refresh button instead of
// waiting for the app to be closed and reopened.
function showUpdateBar() {
  const bar = document.getElementById('update');
  if (!bar || !bar.hidden) return;
  bar.innerHTML = `<span>Daybook has an update.</span>
    <button type="button" class="toast-act" id="update-go">Refresh</button>
    <button type="button" class="update-x" id="update-x" aria-label="Dismiss">×</button>`;
  bar.hidden = false;
  document.body.classList.add('has-update');
  document.getElementById('update-go').onclick = async () => { await flush(); location.reload(); };
  document.getElementById('update-x').onclick = () => { bar.hidden = true; document.body.classList.remove('has-update'); };
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadController = !!navigator.serviceWorker.controller;   // false on the very first install
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) showUpdateBar(); });
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      // Home-screen apps often resume instead of reloading, so check for a new version on every resume.
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    } catch { /* offline support is optional */ }
  });
}
