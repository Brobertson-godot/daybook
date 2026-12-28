// Video workouts: a library of YouTube links you save, an in-app player, effort logging,
// and (with your own free API key) YouTube search inside the app.
import { state, save } from './store.js';
import { uid, today, esc, fmtDate } from './util.js';
import { VIDEO_TAGS, VIDEO_SEARCHES } from './data.js';
import { openSheet, closeSheet, setSheet, toast, bus } from './ui.js';
import { openEffort } from './effort.js';

export function ytId(s) {
  s = String(s || '').trim();
  const m = s.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/);
  if (m) return m[1];
  return /^[\w-]{11}$/.test(s) ? s : null;
}
const thumb = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const watchUrl = id => `https://www.youtube.com/watch?v=${id}`;
const isoMinutes = iso => { const m = String(iso || '').match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/); return m ? Math.max(1, Math.round((+m[1] || 0) * 60 + (+m[2] || 0) + (+m[3] || 0) / 60)) : null; };

async function oembed(id) {
  const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl(id))}&format=json`);
  if (!r.ok) throw new Error('not found');
  const j = await r.json();
  return { title: j.title, channel: j.author_name };
}

const logsFor = id => state.videoLogs.filter(l => l.ytId === id);
function statsFor(v) {
  const logs = logsFor(v.ytId), rated = logs.filter(l => l.effort);
  return { count: logs.length, last: logs.map(l => l.date).sort().at(-1) || null, avg: rated.length ? rated.reduce((a, l) => a + l.effort, 0) / rated.length : null };
}

// For the weekly plan: a video with this tag, least recently done first; lighter = prefer easier ones.
export function pickVideo(tag, lighter = false) {
  let list = state.videos.filter(v => !tag || v.tags.includes(tag));
  if (!list.length && lighter) list = state.videos.filter(v => v.tags.some(t => ['Mobility', 'Recovery'].includes(t)));
  if (!list.length) return null;
  return list.map(v => ({ v, s: statsFor(v) })).sort((a, b) => {
    if (lighter && (a.s.avg ?? 5) !== (b.s.avg ?? 5)) return (a.s.avg ?? 5) - (b.s.avg ?? 5);
    return (a.s.last || '') < (b.s.last || '') ? -1 : 1;
  })[0].v;
}

// ---------- Videos tab (in Train) ----------
let results = [], searchState = '', lastQ = '';
export function landingHtml() {
  const hasKey = !!state.settings.ytKey;
  return `<div class="row-actions"><button class="btn primary" data-act="video-add">Add a video</button></div>
  ${hasKey ? `<section class="block"><div class="lbl">Search YouTube</div>
    <form class="inline-form" data-submit="video-search"><input class="input" type="search" name="q" id="yt-q" placeholder="Swimmer dryland core 20 min" value="${esc(lastQ)}" autocomplete="off"><button class="btn primary" type="submit">Search</button></form>
    <div class="chips">${VIDEO_SEARCHES.map(q => `<button class="chip" data-act="video-search-chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <div id="yt-results">${resultsHtml()}</div></section>`
    : `<p class="nudge">To search YouTube inside Daybook, add your free YouTube API key in Settings. You can still paste any YouTube link with Add a video.</p>`}
  <section class="block"><div class="lbl">Your library</div>
    ${state.videos.length ? state.videos.map(v => { const s = statsFor(v); return `<button class="vid-row" data-act="video-play" data-id="${v.id}">
      <img src="${thumb(v.ytId)}" alt="" loading="lazy" width="96" height="54">
      <span class="e-name">${esc(v.title)}<small>${esc(v.tags.join(' · ') || 'No tags')}${v.minutes ? ` · ${v.minutes} min` : ''}</small>
      <small>${s.count ? `Done ${s.count}× · last ${fmtDate(s.last, { month: 'short', day: 'numeric' })}${s.avg ? ` · avg effort ${s.avg.toFixed(1)}` : ''}` : 'Not done yet'}</small></span></button>`; }).join('')
      : '<p class="empty">Save dryland, mobility and core videos here. The weekly plan picks from them on video days.</p>'}
  </section>`;
}
function resultsHtml() {
  if (searchState === 'loading') return '<p class="empty">Searching…</p>';
  if (searchState === 'error') return '<p class="empty">YouTube did not answer. Check your API key in Settings and your connection.</p>';
  if (searchState === 'quota') return '<p class="empty">The daily YouTube search limit is used up. It resets at midnight Pacific time.</p>';
  if (searchState === 'none') return '<p class="empty">No videos found.</p>';
  return results.map((r, i) => `<button class="vid-row" data-act="video-result" data-i="${i}"><img src="${thumb(r.ytId)}" alt="" loading="lazy" width="96" height="54">
    <span class="e-name">${esc(r.title)}<small>${esc(r.channel)}${r.minutes ? ` · ${r.minutes} min` : ''}</small></span></button>`).join('');
}

async function search(q) {
  q = q.trim(); if (!q) return;
  lastQ = q; searchState = 'loading'; results = []; redrawResults();
  try {
    const key = encodeURIComponent(state.settings.ytKey);
    const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=12&safeSearch=moderate&q=${encodeURIComponent(q)}&key=${key}`);
    if (r.status === 403) { const j = await r.json().catch(() => ({})); searchState = /quota/i.test(JSON.stringify(j)) ? 'quota' : 'error'; return redrawResults(); }
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    results = (j.items || []).filter(it => it.id?.videoId).map(it => ({ ytId: it.id.videoId, title: decode(it.snippet.title), channel: decode(it.snippet.channelTitle), minutes: null }));
    if (results.length) {
      const d = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${results.map(x => x.ytId).join(',')}&key=${key}`);
      if (d.ok) { const dj = await d.json(); (dj.items || []).forEach(it => { const x = results.find(y => y.ytId === it.id); if (x) x.minutes = isoMinutes(it.contentDetails?.duration); }); }
    }
    searchState = results.length ? '' : 'none';
  } catch { searchState = 'error'; }
  redrawResults();
}
const decode = s => { const t = document.createElement('textarea'); t.innerHTML = s || ''; return t.value; };
const redrawResults = () => { const el = document.getElementById('yt-results'); if (el) el.innerHTML = resultsHtml(); };

// ---------- Add / player ----------
let draft = null;
function addHtml() {
  const d = draft;
  return `<div class="sheet-hd"><h2>Add a video</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <label class="field"><span>YouTube link</span><input class="input" id="vid-link" type="url" inputmode="url" placeholder="Paste a youtube.com or youtu.be link" value="${esc(d.link)}" data-input="video-link" autocomplete="off"></label>
  <div id="vid-preview">${previewHtml()}</div>
  <fieldset class="field"><span>Tags</span><div class="chips">${VIDEO_TAGS.map(t => `<button type="button" class="chip${d.tags.includes(t) ? ' plus' : ''}" data-act="video-tag" data-t="${t}" aria-pressed="${d.tags.includes(t)}">${t}</button>`).join('')}</div></fieldset>
  <label class="field"><span>Length (minutes)</span><input class="input" id="vid-min" type="number" inputmode="numeric" min="1" value="${d.minutes || ''}" data-input="video-min"></label>
  <button class="btn primary wide" data-act="video-save" ${d.ytId ? '' : 'disabled'}>Save to library</button>`;
}
function previewHtml() {
  const d = draft;
  if (!d.ytId) return d.link ? '<p class="small muted">That doesn\'t look like a YouTube link yet.</p>' : '';
  return `<div class="vid-row static"><img src="${thumb(d.ytId)}" alt="" width="96" height="54"><span class="e-name">${esc(d.title || 'Loading title…')}<small>${esc(d.channel || '')}</small></span></div>`;
}
export function openAdd(prefill = {}) {
  draft = { link: '', ytId: null, title: '', channel: '', tags: prefill.tag ? [prefill.tag] : [], minutes: null, ...prefill };
  openSheet(addHtml());
}

function openPlayer(v, saved) {
  openSheet(`<div class="sheet-hd"><h2 class="clamp2">${esc(v.title)}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
    <div class="player"><iframe src="https://www.youtube-nocookie.com/embed/${v.ytId}?playsinline=1&rel=0&modestbranding=1" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
    <p class="small muted">${esc(v.channel || '')}${v.minutes ? ` · ${v.minutes} min` : ''} · <a href="${watchUrl(v.ytId)}" target="_blank" rel="noopener">Open in YouTube</a></p>
    <div class="sheet-actions">
      ${saved ? `<button class="btn" data-act="video-remove" data-id="${v.id}">Remove</button>` : `<button class="btn" data-act="video-save-result">Save to library</button>`}
      <button class="btn primary" data-act="video-done">Done, log it</button>
    </div>`);
  playing = { v, saved };
}
let playing = null;

export function playById(id) { const v = state.videos.find(x => x.id === id); if (v) openPlayer(v, true); }

export const actions = {
  'video-add': el => openAdd(el.dataset.tag ? { tag: el.dataset.tag } : {}),
  'video-link': async el => {
    draft.link = el.value;
    const id = ytId(el.value);
    if (id === draft.ytId) return;
    draft.ytId = id; draft.title = ''; draft.channel = '';
    const p = document.getElementById('vid-preview'); if (p) p.innerHTML = previewHtml();
    const btn = document.querySelector('[data-act="video-save"]'); if (btn) btn.disabled = !id;
    if (!id) return;
    try { Object.assign(draft, await oembed(id)); } catch { draft.title = 'YouTube video'; }
    if (draft.ytId === id) { const p2 = document.getElementById('vid-preview'); if (p2) p2.innerHTML = previewHtml(); }
  },
  'video-tag': el => { const t = el.dataset.t; draft.tags = draft.tags.includes(t) ? draft.tags.filter(x => x !== t) : [...draft.tags, t]; setSheet(addHtml()); },
  'video-min': el => { draft.minutes = +el.value || null; },
  'video-save': () => {
    if (!draft.ytId) return;
    if (state.videos.some(v => v.ytId === draft.ytId)) { closeSheet(); return toast('That video is already in your library.'); }
    state.videos.unshift({ id: uid(), ytId: draft.ytId, title: draft.title || 'YouTube video', channel: draft.channel || '', tags: draft.tags, minutes: draft.minutes, addedAt: Date.now() });
    save(); closeSheet(); bus.render(); toast('Saved to your library');
  },
  'video-search': form => search(form.q.value),
  'video-search-chip': el => { const q = document.getElementById('yt-q'); if (q) q.value = el.dataset.q; search(el.dataset.q); },
  'video-result': el => { const r = results[+el.dataset.i]; if (r) openPlayer(r, false); },
  'video-play': el => playById(el.dataset.id),
  'video-save-result': () => {
    const v = playing?.v; if (!v) return;
    closeSheet();
    openAdd({ link: watchUrl(v.ytId), ytId: v.ytId, title: v.title, channel: v.channel, minutes: v.minutes });
  },
  'video-remove': el => {
    if (!el.dataset.armed) { el.dataset.armed = '1'; el.textContent = 'Tap again to remove'; return; }
    state.videos = state.videos.filter(v => v.id !== el.dataset.id); save(); closeSheet(); bus.render();
  },
  'video-done': () => {
    const v = playing?.v; if (!v) return;
    const minutes = v.minutes || 20;
    openEffort({ title: v.title, minutes, onSave: ({ effort }) => {
      state.videoLogs.push({ id: uid(), ytId: v.ytId, title: v.title, date: today(), at: Date.now(), minutes, effort, load: effort ? effort * minutes : null });
      save(); bus.render(); toast(effort ? `Logged · effort ${effort}/10` : 'Video workout logged');
    } });
  },
};
