// Mock IFT: a guided test day. Events in order with rest between, stopwatches for the swim and run,
// a timer and tap counter for calisthenics, and the results saved to the IFT tracker.
// Order and rest times follow common prep guides; the user should confirm the real ones with a recruiter.
import { state, save } from './store.js';
import { uid, today, esc, mmss } from './util.js';
import { fmtTime, parseTime } from './swim.js';
import { feedback, unlockAudio } from './feedback.js';
import { toast, bus } from './ui.js';

const ov = () => document.getElementById('overlay');
let m = null, iv = null;

function buildSteps(calSec) {
  return [
    { key: 'uw', kind: 'pass', title: '2 × 25 m underwater' },
    { kind: 'rest', sec: 300, title: 'Rest' },
    { key: 'swim', kind: 'clock', title: '500 m surface swim' },
    { kind: 'rest', sec: 600, title: 'Rest before the run' },
    { key: 'run', kind: 'clock', title: '1.5-mile run' },
    { kind: 'rest', sec: 180, title: 'Rest' },
    { key: 'pullups', kind: 'reps', sec: calSec, title: 'Pull-ups' },
    { kind: 'rest', sec: 180, title: 'Rest' },
    { key: 'situps', kind: 'reps', sec: calSec, title: 'Sit-ups' },
    { kind: 'rest', sec: 180, title: 'Rest' },
    { key: 'pushups', kind: 'reps', sec: calSec, title: 'Push-ups' },
  ];
}

export function openMock() {
  unlockAudio();
  m = { phase: 'setup', calSec: state.ift.calSec || 120, steps: [], idx: 0, results: {}, t0: 0, count: 0, running: false, supervised: false };
  ov().hidden = false; document.body.classList.add('sheet-open');
  draw();
  clearInterval(iv); iv = setInterval(tick, 200);
}
function close() {
  clearInterval(iv); iv = null; m = null;
  ov().hidden = true; ov().innerHTML = '';
  document.body.classList.remove('sheet-open');
  bus.render();
}
const step = () => m.steps[m.idx];
function next() {
  m.idx++; m.running = false; m.t0 = 0; m.count = 0; m.supervised = false;
  // Skip a rest that would come after the last event.
  if (m.idx >= m.steps.length) { m.phase = 'summary'; }
  draw();
}
const dots = () => `<div class="steps-dots">${m.steps.map((s, i) => `<i class="${i < m.idx ? 'done' : i === m.idx ? 'now' : ''}"></i>`).join('')}</div>`;
const top = (label, title) => `<div class="ov-top"><div><div class="ov-label" style="text-align:left">${label}</div><div class="ov-title">${esc(title)}</div></div>
  <button type="button" class="btn sm" id="mk-exit">Exit</button></div>`;

function draw() {
  let h = '';
  if (m.phase === 'setup') {
    h = `${top('Mock IFT', 'Test day')}
      <div class="ov-mid" style="justify-content:flex-start">
        <p>Six events in order with rest between: underwater, 500 m swim, 1.5-mile run, pull-ups, sit-ups, push-ups. Skip anything you're not testing today.</p>
        <p class="ov-sub">The order and rest times follow common prep guides. Confirm the real ones with your recruiter.</p>
        <div class="field"><span>Calisthenics time limit</span>
          <div class="seg">${[[60, '1 minute'], [120, '2 minutes']].map(([v, l]) => `<button type="button" data-cal="${v}" aria-pressed="${m.calSec === v}">${l}</button>`).join('')}</div></div>
      </div>
      <div class="ov-actions"><button type="button" class="btn primary" id="mk-go">Start the test</button></div>`;
  } else if (m.phase === 'summary') {
    const r = m.results;
    const rows = [['uw', '2 × 25 m underwater', v => (v === 'pass' ? 'Pass' : 'Fail')], ['swim', '500 m swim', fmtTime], ['run', '1.5-mile run', fmtTime], ['pullups', 'Pull-ups', String], ['situps', 'Sit-ups', String], ['pushups', 'Push-ups', String]];
    h = `${top('Mock IFT', 'Results')}
      <div class="ov-mid" style="justify-content:flex-start">
        ${rows.map(([k, l, f]) => `<div class="entry static"><span class="e-name">${l}</span><span class="mono">${r[k] != null ? f(r[k]) : 'skipped'}</span></div>`).join('')}
        <label class="field"><span>Note</span><input class="input" id="mk-note" placeholder="How it went, conditions, rest you took" autocomplete="off"></label>
      </div>
      <div class="ov-actions"><button type="button" class="btn" id="mk-discard">Discard</button><button type="button" class="btn primary" id="mk-save">Save to tracker</button></div>`;
  } else {
    const s = step();
    if (s.kind === 'pass') {
      h = `${top(`Event ${eventNo()} of 6`, s.title)}${dots()}
        <div class="ov-mid" style="justify-content:flex-start">
          <div class="safety-box"><p><b>Underwater safety.</b> Only with a lifeguard or coach watching. Never hyperventilate first, and come up as soon as you feel the urge to breathe. Passing is not worth a blackout.</p>
          <label class="check-row"><input type="checkbox" id="mk-sup" ${m.supervised ? 'checked' : ''}> A lifeguard or coach is watching me</label></div>
        </div>
        <div class="ov-actions"><button type="button" class="btn" id="mk-skip">Skip</button>
          <button type="button" class="btn" id="mk-fail" ${m.supervised ? '' : 'disabled'}>Fail</button>
          <button type="button" class="btn primary" id="mk-pass" ${m.supervised ? '' : 'disabled'}>Pass</button></div>`;
    } else if (s.kind === 'rest') {
      h = `${top('Rest', s.title)}${dots()}
        <div class="ov-mid"><div class="ov-label">Next: ${esc(m.steps[m.idx + 1]?.title || 'results')}</div><div class="ov-big" id="mk-big">${mmss(s.sec)}</div></div>
        <div class="ov-actions"><button type="button" class="btn" id="mk-plus">+1 min</button><button type="button" class="btn primary" id="mk-skip">I'm ready</button></div>`;
    } else if (s.kind === 'clock') {
      h = `${top(`Event ${eventNo()} of 6`, s.title)}${dots()}
        <div class="ov-mid"><div class="ov-label">${m.running ? 'Running' : m.t0 ? 'Stopped' : 'Tap start at the go'}</div><div class="ov-big" id="mk-big">0:00</div>
          <label class="field" style="max-width:220px;align-self:center"><span>Or type your time</span><input class="input" id="mk-manual" inputmode="decimal" placeholder="9:48" autocomplete="off"></label></div>
        <div class="tapzone${m.running ? '' : ' go'}" id="mk-clock">${m.running ? 'TAP TO STOP' : 'TAP TO START'}</div>
        <div class="ov-actions"><button type="button" class="btn" id="mk-skip">Skip</button><button type="button" class="btn primary" id="mk-done">Save and next</button></div>`;
    } else {
      h = `${top(`Event ${eventNo()} of 6`, s.title)}${dots()}
        <div class="ov-mid"><div class="ov-label" id="mk-left">${m.running ? '' : m.t0 ? 'Time' : `${mmss(s.sec)} on the clock`}</div><div class="counter" id="mk-count">${m.count}</div></div>
        <div class="tapzone${m.running ? '' : ' go'}" id="mk-tap">${m.running ? 'TAP FOR EACH REP' : m.t0 ? 'TIME' : `TAP TO START ${mmss(s.sec)}`}</div>
        <div class="ov-actions"><button type="button" class="btn" id="mk-minus">−1</button><button type="button" class="btn" id="mk-skip">Skip</button><button type="button" class="btn primary" id="mk-done">Save and next</button></div>`;
    }
  }
  ov().innerHTML = h;
  bind();
  tick();
}
function eventNo() { return m.steps.slice(0, m.idx + 1).filter(s => s.kind !== 'rest').length; }

function bind() {
  const $ = id => document.getElementById(id);
  $('mk-exit')?.addEventListener('click', () => { if (m.phase === 'summary' || m.phase === 'setup' || !Object.keys(m.results).length) close(); else { m.phase = 'summary'; draw(); } });
  ov().querySelectorAll('[data-cal]').forEach(b => b.addEventListener('click', () => { m.calSec = +b.dataset.cal; draw(); }));
  $('mk-go')?.addEventListener('click', () => { state.ift.calSec = m.calSec; save(); m.steps = buildSteps(m.calSec); m.idx = 0; m.phase = 'run'; m.t0 = 0; draw(); });
  $('mk-skip')?.addEventListener('click', () => {
    const s = step();
    next();
    // Skipping an event also skips the rest after it.
    if (s?.kind !== 'rest' && step()?.kind === 'rest') next();
  });
  $('mk-sup')?.addEventListener('change', e => { m.supervised = e.target.checked; draw(); });
  $('mk-pass')?.addEventListener('click', () => { m.results.uw = 'pass'; feedback('done'); next(); });
  $('mk-fail')?.addEventListener('click', () => { m.results.uw = 'fail'; next(); });
  $('mk-plus')?.addEventListener('click', () => { m.t0 += 60000; tick(); });
  $('mk-clock')?.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!m.running) { m.t0 = Date.now(); m.running = true; feedback('go'); }
    else { m.running = false; m.stop = Date.now(); feedback('done'); }
    draw();
  });
  $('mk-tap')?.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (!m.running && !m.t0) { m.t0 = Date.now(); m.running = true; feedback('go'); return draw(); }
    if (!m.running) return;
    m.count++; feedback('tick');
    const c = $('mk-count'); if (c) c.textContent = m.count;
  });
  $('mk-minus')?.addEventListener('click', () => { m.count = Math.max(0, m.count - 1); const c = $('mk-count'); if (c) c.textContent = m.count; });
  $('mk-done')?.addEventListener('click', () => {
    const s = step();
    if (s.kind === 'clock') {
      const manual = parseTime($('mk-manual')?.value);
      const sec = manual || (m.t0 ? Math.round(((m.running ? Date.now() : m.stop) - m.t0) / 1000) : null);
      if (!sec) return toast('Start the clock or type your time first.');
      m.results[s.key] = sec;
    } else {
      m.results[s.key] = m.count;
    }
    m.running = false; next();
  });
  $('mk-discard')?.addEventListener('click', close);
  $('mk-save')?.addEventListener('click', () => {
    const r = m.results;
    if (!Object.keys(r).length) return close();
    state.ift.tests.push({ id: uid(), date: today(), uw: r.uw ?? null, swim: r.swim ?? null, run: r.run ?? null, pullups: r.pullups ?? null, pushups: r.pushups ?? null, situps: r.situps ?? null,
      note: ($('mk-note')?.value || '').trim() || 'Mock test day' });
    save(); toast('Mock test saved to the tracker'); close();
  });
}

function tick() {
  if (!m || m.phase !== 'run') return;
  const s = step(); if (!s) return;
  const now = Date.now();
  if (s.kind === 'rest') {
    if (!m.t0) m.t0 = now;
    const left = Math.ceil((m.t0 + s.sec * 1000 - now) / 1000);
    const big = document.getElementById('mk-big'); if (big) big.textContent = mmss(Math.max(0, left));
    if (left <= 0 && !m.restDone) { m.restDone = true; feedback('go'); }
    if (left > 0) m.restDone = false;
  } else if (s.kind === 'clock') {
    const big = document.getElementById('mk-big');
    if (big && m.t0) big.textContent = mmss(((m.running ? now : m.stop) - m.t0) / 1000);
  } else if (s.kind === 'reps' && m.running) {
    const left = Math.ceil((m.t0 + s.sec * 1000 - now) / 1000);
    const lab = document.getElementById('mk-left'); if (lab) lab.textContent = `${mmss(Math.max(0, left))} left`;
    if (left <= 0) { m.running = false; feedback('end'); draw(); }
  }
}

export const actions = { 'mock-open': openMock };
