// Rest timer that floats above the tab bar. Vibrates and beeps when rest is over.
import { mmss } from './util.js';

let end = 0, total = 0, iv = null, hideT = null, ctx = null;
const el = () => document.getElementById('timer');

export function startRest(sec) {
  total = sec; end = Date.now() + sec * 1000;
  ensureAudio();
  clearTimeout(hideT); clearInterval(iv);
  const t = el();
  t.hidden = false; t.classList.remove('done');
  t.innerHTML = `<div class="timer-bar"></div><span class="t-lbl">Rest</span><b class="mono" id="t-left"></b>
    <button type="button" class="btn sm" data-act="rest-add">+15s</button>
    <button type="button" class="btn sm" data-act="rest-skip">Skip</button>`;
  iv = setInterval(tick, 250); tick();
}

function tick() {
  const t = el(), ms = end - Date.now();
  const lab = document.getElementById('t-left');
  if (lab) lab.textContent = mmss(Math.ceil(ms / 1000));
  t.style.setProperty('--p', String(Math.min(1, Math.max(0, 1 - ms / (total * 1000)))));
  if (ms <= 0) {
    clearInterval(iv); iv = null; buzz();
    t.classList.add('done');
    t.innerHTML = `<div class="timer-bar"></div><span class="t-lbl">Rest over</span><b class="serif-i">Next set</b>
      <button type="button" class="btn sm" data-act="rest-skip">OK</button>`;
    hideT = setTimeout(stopRest, 8000);
  }
}

export function stopRest() {
  clearInterval(iv); iv = null; clearTimeout(hideT);
  const t = el(); if (t) { t.hidden = true; t.innerHTML = ''; }
}

function ensureAudio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
}
function buzz() {
  try { navigator.vibrate?.([250, 120, 250]); } catch { /* not supported */ }
  if (!ctx) return;
  [0, 0.28].forEach(d => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + d;
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
    o.connect(g).connect(ctx.destination);
    o.start(t0); o.stop(t0 + 0.22);
  });
}

export const actions = {
  'rest-add': () => { end += 15000; total += 15; tick(); },
  'rest-skip': stopRest,
};
