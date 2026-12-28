// Small helpers shared by every screen.

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Dates are stored as local "YYYY-MM-DD" strings so a day never shifts with time zones.
export const ymd = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => ymd();
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 86400000);
export const startOfWeek = s => { const d = parseYmd(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return ymd(d); }; // Monday
export const fmtDate = (s, opts = { weekday: 'short', month: 'short', day: 'numeric' }) => parseYmd(s).toLocaleDateString(undefined, opts);

export const n0 = x => Math.round(+x || 0).toLocaleString();
export const n1 = x => (Math.round((+x || 0) * 10) / 10).toString();
export const round1 = x => Math.round((+x || 0) * 10) / 10;
export const fmtQty = q => String(Math.round((+q || 0) * 100) / 100);
export const fmtW = w => (w === '' || w == null) ? '' : String(Math.round(+w * 10) / 10);

export const mmss = sec => { sec = Math.max(0, Math.round(sec)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
export const fmtDur = sec => {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};

// Estimated one-rep max (Epley formula).
export const e1rm = (w, r) => (r <= 0 || w <= 0) ? 0 : r === 1 ? w : w * (1 + r / 30);

export const foodKey = f => `${f.name}|${f.serving || ''}`.toLowerCase();
