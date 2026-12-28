// Poolside mode: one timed swim set full screen. Tap the box when you push off and when you touch the wall.
// With a send-off (e.g. @ 1:00) the next rep starts on the clock; without one, tap when you push off again.
// Underwater sets are never run in poolside mode.
import { state, save } from './store.js';
import { esc, mmss } from './util.js';
import { setLabel, fmtTime } from './swim.js';
import { feedback, unlockAudio } from './feedback.js';
import { toast, bus } from './ui.js';

const ov = () => document.getElementById('overlay');
const isUW = st => st.underwater || st.stroke === 'Underwater';
let ps = null, iv = null;

export function eligible(st) { return st && !st.done && +st.dist > 0 && !isUW(st); }

export function openPoolside(i) {
  const a = state.activeSwim; if (!a) return;
  if (i == null || !eligible(a.sets[i])) i = a.sets.findIndex(eligible);
  const st = a.sets[i];
  if (!st) return toast('No timed sets left. Poolside mode skips underwater sets and sets without a distance.');
  unlockAudio();
  ps = { i, times: [], phase: 'ready', repStart: 0, nextLeave: 0 };
  ov().hidden = false;
  document.body.classList.add('sheet-open');
  draw();
  clearInterval(iv); iv = setInterval(tick, 100);
}

function close(keep = true) {
  clearInterval(iv); iv = null;
  if (keep && ps?.times.length) {
    const st = state.activeSwim?.sets[ps.i];
    if (st && !st.done) { st.avg = ps.times.reduce((a, b) => a + b, 0) / ps.times.length; save(); }
  }
  ps = null;
  ov().hidden = true; ov().innerHTML = '';
  document.body.classList.remove('sheet-open');
  bus.render();
}

function set() { return state.activeSwim?.sets[ps.i]; }

function draw() {
  const st = set(); if (!st) return close(false);
  const reps = +st.reps || 1;
  const done = ps.phase === 'done';
  ov().innerHTML = `
    <div class="ov-top"><div><div class="ov-label" style="text-align:left">Poolside · set ${ps.i + 1}</div>
      <div class="ov-title">${esc(setLabel(st))}</div>
      <div class="ov-sub">${esc([...(st.gear || []), st.note].filter(Boolean).join(' · '))}</div></div>
      <button type="button" class="btn sm" id="ps-exit">${done ? 'Back' : 'Exit'}</button></div>
    <div class="steps-dots">${[...Array(reps)].map((_, k) => `<i class="${k < ps.times.length ? 'done' : k === ps.times.length && !done ? 'now' : ''}"></i>`).join('')}</div>
    <div class="ov-mid">
      <div class="ov-label" id="ps-phase"></div>
      <div class="ov-big" id="ps-big">0:00</div>
      <div class="ov-stats" id="ps-stats"></div>
    </div>
    ${done
      ? `<div class="ov-actions"><button type="button" class="btn primary" id="ps-next">Next set</button><button type="button" class="btn" id="ps-back">Back to swim</button></div>`
      : `<div class="tapzone" id="ps-tap"></div><div class="ov-actions"><button type="button" class="btn" id="ps-undo" ${ps.times.length ? '' : 'disabled'}>Undo last tap</button></div>`}`;
  document.getElementById('ps-exit').onclick = () => close(true);
  const tap = document.getElementById('ps-tap');
  if (tap) tap.addEventListener('pointerdown', e => { e.preventDefault(); onTap(); });
  const undo = document.getElementById('ps-undo');
  if (undo) undo.onclick = () => { ps.times.pop(); ps.phase = 'ready'; draw(); };
  const next = document.getElementById('ps-next');
  if (next) next.onclick = () => { const a = state.activeSwim; const j = a.sets.findIndex(eligible); if (j < 0) return close(false); ps = { i: j, times: [], phase: 'ready', repStart: 0, nextLeave: 0 }; draw(); };
  const back = document.getElementById('ps-back');
  if (back) back.onclick = () => close(false);
  tick();
}

function startRep(at) { ps.repStart = at; ps.phase = 'swim'; }

function onTap() {
  const now = Date.now(), st = set();
  if (ps.phase === 'ready' || ps.phase === 'rest-open') { startRep(now); feedback('tick'); return tick(); }
  if (ps.phase === 'rest') { startRep(now); feedback('tick'); return tick(); }   // leaving early
  if (ps.phase !== 'swim') return;
  ps.times.push((now - ps.repStart) / 1000);
  feedback('rep');
  const reps = +st.reps || 1;
  if (ps.times.length >= reps) {
    st.avg = ps.times.reduce((a, b) => a + b, 0) / ps.times.length;
    st.done = true; save();
    ps.phase = 'done'; feedback('done');
    return draw();
  }
  if (st.interval) {
    ps.nextLeave = ps.repStart + st.interval * 1000;
    if (ps.nextLeave <= now) { startRep(now); feedback('go'); } else ps.phase = 'rest';
  } else ps.phase = 'rest-open';
  draw();
}

function tick() {
  if (!ps) return;
  const st = set(); if (!st) return;
  const now = Date.now();
  const big = document.getElementById('ps-big'), lab = document.getElementById('ps-phase'), stats = document.getElementById('ps-stats'), tap = document.getElementById('ps-tap');
  if (!big) return;
  if (ps.phase === 'rest' && now >= ps.nextLeave) { startRep(ps.nextLeave); feedback('go'); }
  const reps = +st.reps || 1, n = ps.times.length;
  const last = ps.times.at(-1), avg = n ? ps.times.reduce((a, b) => a + b, 0) / n : null;
  stats.innerHTML = [last != null ? `last ${fmtTime(Math.round(last))}` : '', avg != null ? `avg ${fmtTime(Math.round(avg))}` : '', st.lastAvg ? `last time ${fmtTime(st.lastAvg)}` : ''].filter(Boolean).map(s => `<span>${s}</span>`).join('');
  if (ps.phase === 'ready') { lab.textContent = `Rep 1 of ${reps}`; big.textContent = '0:00'; tap.textContent = 'TAP WHEN YOU PUSH OFF'; tap.classList.add('go'); }
  else if (ps.phase === 'swim') { lab.textContent = `Rep ${n + 1} of ${reps} · swimming`; big.textContent = mmss((now - ps.repStart) / 1000); tap.textContent = 'TAP WHEN YOU TOUCH THE WALL'; tap.classList.remove('go'); }
  else if (ps.phase === 'rest') { lab.textContent = `Rep ${n + 1} of ${reps} · leave in`; big.textContent = mmss(Math.ceil((ps.nextLeave - now) / 1000)); tap.textContent = 'RESTING · TAP TO LEAVE EARLY'; tap.classList.remove('go'); }
  else if (ps.phase === 'rest-open') { lab.textContent = `Rep ${n + 1} of ${reps} · resting`; big.textContent = last != null ? fmtTime(Math.round(last)) : '0:00'; tap.textContent = 'TAP WHEN YOU PUSH OFF'; tap.classList.add('go'); }
  else if (ps.phase === 'done') { lab.textContent = 'Set done · average'; big.textContent = fmtTime(Math.round(st.avg)); }
}

export const actions = {
  'poolside-open': el => openPoolside(el.dataset.i != null ? +el.dataset.i : null),
};
