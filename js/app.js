// Entry point: loads data, routes between tabs and dispatches every tap and input.
import { load, flush } from './store.js';
import { bus, closeSheet, toast, ICONS } from './ui.js';
import * as Today from './today.js';
import * as Train from './train.js';
import * as Eat from './eat.js';
import * as Progress from './progress.js';
import * as Settings from './settings.js';
import * as Timer from './timer.js';

const views = { today: Today, train: Train, eat: Eat, progress: Progress, settings: Settings };
const actions = Object.assign(
  { 'close-sheet': () => closeSheet() },
  Today.actions, Train.actions, Eat.actions, Progress.actions, Settings.actions, Timer.actions,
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
}
bus.render = render;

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
  render();
  document.body.classList.add('ready');
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
