// Sounds and vibration for saves, PRs, send-offs and timers. Off when "Sounds and vibration" is off.
// Note: iPhone browsers ignore vibration, so on iPhone this is sound only.
import { state } from './store.js';

let ctx = null;
function audio() {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch { ctx = null; }
  return ctx;
}
// [frequency Hz, start s, length s]
const TONES = {
  tick: [[700, 0, 0.04]],
  rep: [[760, 0, 0.06]],
  done: [[523, 0, 0.07], [784, 0.08, 0.1]],
  pr: [[659, 0, 0.1], [880, 0.11, 0.1], [1175, 0.22, 0.2]],
  go: [[880, 0, 0.16], [880, 0.26, 0.16]],
  end: [[440, 0, 0.3], [330, 0.32, 0.35]],
};
const BUZZ = { tick: 8, rep: 15, done: 25, pr: [40, 60, 40, 60, 90], go: [220, 110, 220], end: [350] };

export function unlockAudio() { if (!state.settings?.quiet) audio(); }

export function feedback(kind) {
  if (state.settings?.quiet) return;
  try { navigator.vibrate?.(BUZZ[kind] || 20); } catch { /* not supported */ }
  const c = audio();
  if (!c) return;
  (TONES[kind] || TONES.tick).forEach(([f, d, len]) => {
    const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + d;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g).connect(c.destination);
    o.start(t0); o.stop(t0 + len + 0.02);
  });
}
