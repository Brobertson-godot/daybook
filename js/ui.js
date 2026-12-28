// Shared UI pieces: bottom sheets, toasts, rings, bars and charts.
import { esc, addDays, daysBetween, startOfWeek, parseYmd } from './util.js';

export const bus = { render: () => {} };

const sheetRoot = () => document.getElementById('sheet-root');
let onCloseCb = null;

export function openSheet(html, { onClose } = {}) {
  const prev = onCloseCb; onCloseCb = null; prev?.();
  sheetRoot().innerHTML = `<div class="sheet-wrap"><div class="backdrop" data-act="close-sheet"></div>
    <div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`;
  onCloseCb = onClose || null;
  document.body.classList.add('sheet-open');
  return sheetEl();
}
export function closeSheet() {
  sheetRoot().innerHTML = '';
  document.body.classList.remove('sheet-open');
  const cb = onCloseCb; onCloseCb = null; cb?.();
}
export const sheetEl = () => sheetRoot().querySelector('.sheet');
export function setSheet(html) { const s = sheetEl(); if (s) s.innerHTML = '<div class="grab"></div>' + html; }

let toastTimer;
export function toast(msg, action) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button" class="toast-act">${esc(action.label)}</button>` : ''}`;
  el.classList.add('show');
  if (action) el.querySelector('.toast-act').onclick = () => { el.classList.remove('show'); action.fn(); };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 5000 : 2600);
}

export function ring(pct, big, small, size = 116, w = 6) {
  const r = (size - w) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, pct || 0)), m = size / 2;
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(big)} ${esc(small)}">
    <circle cx="${m}" cy="${m}" r="${r}" class="ring-track" stroke-width="${w}" fill="none"/>
    <circle cx="${m}" cy="${m}" r="${r}" class="ring-fill" stroke-width="${w}" fill="none"
      stroke-dasharray="${(c * p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 ${m} ${m})"/>
    <text x="50%" y="49%" class="ring-big" text-anchor="middle">${esc(big)}</text>
    <text x="50%" y="64%" class="ring-small" text-anchor="middle">${esc(small)}</text></svg>`;
}

export const macroBar = (label, v, goal, cls) =>
  `<div class="mb"><span>${label}</span><em>${Math.round(v)}/${goal} g</em>
   <div class="bar"><i class="${cls}" style="width:${Math.min(100, goal ? (v / goal) * 100 : 0).toFixed(1)}%"></i></div></div>`;

// Simple line chart. pts: [{x, ...}] with numeric x. dotKey = raw points, lineKey = smoothed line.
export function lineChart(pts, { h = 170, dotKey, lineKey, fmtY = v => String(Math.round(v)), xFmt } = {}) {
  if (!pts.length) return '';
  const W = 340, H = h, L = 40, R = 10, T = 10, B = 22;
  const xs = pts.map(p => p.x);
  const ys = pts.flatMap(p => [dotKey ? p[dotKey] : null, lineKey ? p[lineKey] : null]).filter(v => v != null && !isNaN(v));
  const xr0 = Math.min(...xs), xr1 = Math.max(...xs);
  let x0 = xr0, x1 = xr1; if (x0 === x1) { x0 -= 1; x1 += 1; }
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.12 || Math.max(1, Math.abs(y1) * 0.02); y0 -= pad; y1 += pad;
  const sx = x => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const sy = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img">`;
  [0.15, 0.5, 0.85].map(f => y0 + (y1 - y0) * f).forEach(v => {
    s += `<line class="gl" x1="${L}" x2="${W - R}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}"/><text x="${L - 6}" y="${(sy(v) + 3).toFixed(1)}" text-anchor="end">${esc(fmtY(v))}</text>`;
  });
  if (xFmt) s += `<text x="${L}" y="${H - 5}">${esc(xFmt(xr0))}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">${esc(xFmt(xr1))}</text>`;
  if (dotKey) pts.forEach(p => { if (p[dotKey] != null) s += `<circle class="dot" cx="${sx(p.x).toFixed(1)}" cy="${sy(p[dotKey]).toFixed(1)}" r="2.4"/>`; });
  if (lineKey) {
    const lp = pts.filter(p => p[lineKey] != null);
    s += `<path class="line" d="${lp.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)} ${sy(p[lineKey]).toFixed(1)}`).join('')}"/>`;
    const e = lp.at(-1);
    if (e) s += `<circle class="end" cx="${sx(e.x).toFixed(1)}" cy="${sy(e[lineKey]).toFixed(1)}" r="3.5"/>`;
  }
  return s + '</svg>';
}

// One year of days, Monday at the top of each column.
export function heatmap(levels, end) {
  const start = startOfWeek(addDays(end, -7 * 52));
  const weeks = Math.ceil((daysBetween(start, end) + 1) / 7);
  const C = 11, G = 2, top = 16;
  const W = weeks * (C + G), H = top + 7 * (C + G);
  let s = `<svg class="heat" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Activity over the last year">`;
  let lastMonth = -1;
  for (let w = 0; w < weeks; w++) {
    const wd = addDays(start, w * 7);
    const m = parseYmd(wd).getMonth();
    if (m !== lastMonth) {
      if (w < weeks - 2) s += `<text x="${w * (C + G)}" y="10">${parseYmd(wd).toLocaleDateString(undefined, { month: 'short' })}</text>`;
      lastMonth = m;
    }
    for (let d = 0; d < 7; d++) {
      const date = addDays(wd, d);
      if (date > end) break;
      s += `<rect x="${w * (C + G)}" y="${top + d * (C + G)}" width="${C}" height="${C}" rx="1.5" class="l${levels.get(date) || 0}"><title>${date}</title></rect>`;
    }
  }
  return s + '</svg>';
}

const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
export const ICONS = {
  today: svg('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/><path d="M9 8h6"/>'),
  train: svg('<path d="M3 10v4M6.5 7v10M17.5 7v10M21 10v4M6.5 12h11"/>'),
  eat: svg('<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 21V3c-2.2 1.6-3.2 4.2-3.2 7.5H17"/>'),
  progress: svg('<path d="M4 20V4M4 20h16M7.5 15l4-4 3 3 5-6"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
};
