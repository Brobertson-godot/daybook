// Eat tab: the food diary, the add-food sheet, barcode scanning, custom foods and saved meals.
import { state, save } from './store.js';
import { uid, today, addDays, esc, fmtDate, n0, n1, fmtQty, foodKey } from './util.js';
import { dayEntries, totals, recentFoods } from './calc.js';
import { MEALS, STARTER_FOODS } from './data.js';
import { openSheet, closeSheet, setSheet, toast, bus } from './ui.js';
import { lookupBarcode, searchOnline, createScanner, sameCode } from './food-api.js';

let viewDate = null;                       // null = today
const vd = () => viewDate || today();
const dateForAdd = () => (location.hash === '#eat' ? vd() : today());

export function mealForNow() {
  const h = new Date().getHours();
  return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'snack';
}
export const mealLabel = k => (MEALS.find(m => m[0] === k) || [k, k])[1];

export function logFood(f, qty, meal, date) {
  const e = {
    id: uid(), date, meal, at: Date.now(), qty: +qty || 1,
    name: f.name, brand: f.brand || '', serving: f.serving || '1 serving',
    kcal: +f.kcal || 0, p: +f.p || 0, c: +f.c || 0, f: +f.f || 0,
  };
  if (f.rough) e.rough = true;
  state.log.push(e);
  save();
  return e;
}
const removeEntries = ids => { state.log = state.log.filter(e => !ids.includes(e.id)); save(); bus.render(); };

// ---------- Diary ----------
export function render() {
  const d = vd(), isToday = d === today();
  const entries = dayEntries(d), tot = totals(entries), g = state.goals;
  return `
  <header class="hd daynav">
    <button class="icon-btn" data-act="eat-day" data-d="-1" aria-label="Previous day">‹</button>
    <div class="center"><div class="eyebrow">${isToday ? 'Today' : fmtDate(d, { weekday: 'long' })}</div><h1>${fmtDate(d, { month: 'short', day: 'numeric' })}</h1></div>
    <button class="icon-btn" data-act="eat-day" data-d="1" aria-label="Next day" ${isToday ? 'disabled' : ''}>›</button>
  </header>
  <section class="panel totals">
    <div class="tot-main"><b class="mono">${n0(tot.kcal)}</b><span class="muted">/ ${n0(g.kcal)} kcal</span></div>
    <div class="mono small muted">P ${n0(tot.p)}/${g.p} · C ${n0(tot.c)}/${g.c} · F ${n0(tot.f)}/${g.f}</div>
  </section>
  ${MEALS.map(([k, label]) => mealSection(k, label, entries.filter(e => e.meal === k))).join('')}
  <div class="row-actions"><button class="btn" data-act="copy-yesterday">Copy ${isToday ? 'yesterday' : 'the day before'}</button></div>`;
}

function mealSection(k, label, list) {
  const kc = totals(list).kcal;
  return `<section class="meal">
    <div class="meal-hd"><h2>${label}</h2><span class="mono muted small">${list.length ? n0(kc) + ' kcal' : ''}</span></div>
    ${list.map(e => `<button class="entry" data-act="edit-entry" data-id="${e.id}">
      <span class="e-name">${esc(e.name)}<small>${e.rough ? 'Rough estimate' : `${fmtQty(e.qty)} × ${esc(e.serving)}`}</small></span>
      <span class="mono">${n0(e.kcal * e.qty)}</span></button>`).join('')}
    <div class="meal-actions"><button class="link" data-act="add-food" data-meal="${k}">+ Add food</button>
    ${list.length > 1 ? `<button class="link" data-act="save-meal" data-meal="${k}">Save as meal</button>` : ''}</div>
  </section>`;
}

// ---------- Add food sheet ----------
let ctx = { meal: 'lunch', date: '', tab: 'recent', q: '', online: [], onlineState: '', list: [], picked: null };

export function openAddFood(meal, date) {
  ctx = { meal, date, tab: state.log.length ? 'recent' : 'all', q: '', online: [], onlineState: '', list: [], picked: null };
  openSheet(addHtml());
}
function addHtml() {
  return `<div class="sheet-hd"><h2>Add to ${mealLabel(ctx.meal)}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <input id="food-q" class="search" type="search" placeholder="Search foods" autocomplete="off" data-input="food-search" value="${esc(ctx.q)}">
  <div class="tool-row">
    <button class="btn sm" data-act="scan">Scan barcode</button>
    <button class="btn sm" data-act="custom-food">Custom food</button>
    <button class="btn sm" data-act="rough-estimate" data-meal="${ctx.meal}">Rough estimate</button>
  </div>
  <div class="seg" role="tablist">${[['recent', 'Recent'], ['fav', 'Favorites'], ['meals', 'Meals'], ['all', 'All']].map(([k, l]) =>
    `<button role="tab" type="button" aria-selected="${ctx.tab === k}" data-act="food-tab" data-tab="${k}">${l}</button>`).join('')}</div>
  <div id="food-results">${ctx.picked ? pickHtml() : resultsHtml()}</div>`;
}
const refresh = () => { const el = document.getElementById('food-results'); if (el) el.innerHTML = ctx.picked ? pickHtml() : resultsHtml(); };

function localPool() {
  const map = new Map();
  [...state.foods, ...recentFoods(300), ...STARTER_FOODS].forEach(f => { const k = foodKey(f); if (!map.has(k)) map.set(k, f); });
  return [...map.values()];
}
const isFav = f => state.foods.some(x => x.fav && foodKey(x) === foodKey(f));

function foodRow(f, i, src) {
  return `<button class="food" data-act="pick-food" data-i="${i}" data-src="${src}">
    <span class="e-name">${esc(f.name)}${isFav(f) ? ' <span class="star" aria-label="favorite">★</span>' : ''}<small>${f.brand ? esc(f.brand) + ' · ' : ''}${esc(f.serving)} · P ${n1(f.p)} C ${n1(f.c)} F ${n1(f.f)}</small></span>
    <span class="k">${n0(f.kcal)}</span></button>`;
}

function resultsHtml() {
  const q = ctx.q.trim().toLowerCase();
  let list, empty;
  if (q) {
    const words = q.split(/\s+/);
    list = localPool().filter(f => words.every(w => `${f.name} ${f.brand || ''}`.toLowerCase().includes(w))).slice(0, 40);
    empty = 'No matches on this device.';
  } else if (ctx.tab === 'recent') { list = recentFoods(30); empty = 'Foods you log show up here for one-tap re-logging.'; }
  else if (ctx.tab === 'fav') { list = state.foods.filter(f => f.fav); empty = 'Star a food to keep it here.'; }
  else if (ctx.tab === 'meals') return mealsHtml();
  else { list = localPool().sort((a, b) => a.name.localeCompare(b.name)); empty = ''; }
  ctx.list = list;
  let html = list.length ? list.map((f, i) => foodRow(f, i, 'local')).join('') : `<p class="empty">${empty}</p>`;
  if (q) {
    if (ctx.onlineState === 'loading') html += '<p class="empty">Searching Open Food Facts…</p>';
    else if (ctx.onlineState === 'error') html += '<p class="empty">Open Food Facts did not answer. Check your connection and try again.</p><button class="btn wide" data-act="search-online">Try again</button>';
    else if (ctx.onlineState === 'none') html += '<p class="empty">Nothing found online either. Add it as a custom food.</p>';
    else if (ctx.onlineState === 'done') html += `<div class="lbl group">Open Food Facts</div>${ctx.online.map((f, i) => foodRow(f, i, 'online')).join('')}`;
    else html += `<button class="btn wide" data-act="search-online">Search Open Food Facts for “${esc(ctx.q.trim())}”</button>`;
  }
  return html;
}

function mealsHtml() {
  if (!state.savedMeals.length) return '<p class="empty">Log two or more foods in a meal, then tap “Save as meal” to reuse the whole thing.</p>';
  return state.savedMeals.map(m => {
    const kc = m.items.reduce((a, i) => a + i.kcal * i.qty, 0);
    return `<div class="food saved"><button class="e-name plain" data-act="add-saved-meal" data-id="${m.id}">${esc(m.name)}<small>${esc(m.items.map(i => i.name).join(', '))}</small></button>
      <span class="k">${n0(kc)}</span><button class="icon-btn sm" data-act="delete-saved-meal" data-id="${m.id}" aria-label="Delete ${esc(m.name)}">×</button></div>`;
  }).join('');
}

function pickHtml() {
  const f = ctx.picked;
  return `<div class="pick">
    <button class="link" data-act="pick-back">‹ Back to results</button>
    <h3 class="serif">${esc(f.name)}</h3>${f.brand ? `<p class="muted small">${esc(f.brand)}</p>` : ''}
    ${f.alts && f.alts.length > 1 ? `<div class="seg">${f.alts.map((a, i) => `<button type="button" aria-selected="${a.serving === f.serving}" data-act="pick-basis" data-i="${i}">Per ${esc(a.serving)}</button>`).join('')}</div>` : ''}
    <p class="mono small">${esc(f.serving)} · ${n0(f.kcal)} kcal · P ${n1(f.p)} · C ${n1(f.c)} · F ${n1(f.f)}</p>
    <div class="field"><span>Servings</span>${stepper(f.qty || 1)}</div>
    <p class="mono big" id="pick-total">${n0(f.kcal * (f.qty || 1))} kcal</p>
    <div class="sheet-actions">
      <button class="btn" type="button" data-act="toggle-fav">${isFav(f) ? '★ Favorite' : '☆ Favorite'}</button>
      <button class="btn primary" type="button" data-act="pick-add">Add to ${mealLabel(ctx.meal)}</button>
    </div></div>`;
}
const stepper = q => `<div class="stepper">
  <button type="button" data-act="qty-step" data-d="-0.5" aria-label="Less">−</button>
  <input id="pick-qty" name="qty" class="input" type="number" inputmode="decimal" step="0.25" min="0.25" value="${fmtQty(q)}" data-input="qty-live" aria-label="Servings">
  <button type="button" data-act="qty-step" data-d="0.5" aria-label="More">+</button></div>`;

function openPick(food) { ctx.picked = { ...food, qty: food.qty || 1 }; refresh(); }

function upsertFood(f, patch) {
  let x = state.foods.find(y => foodKey(y) === foodKey(f));
  if (!x) { x = { id: uid(), name: f.name, brand: f.brand || '', serving: f.serving, kcal: f.kcal, p: f.p, c: f.c, f: f.f }; if (f.barcode) x.barcode = f.barcode; if (f.alts) x.alts = f.alts; state.foods.push(x); }
  Object.assign(x, patch);
  return x;
}

// ---------- Barcode ----------
let scanner = null, scanToken = 0, torchOn = false;
const scanStatus = msg => { const s = document.getElementById('scan-status'); if (s) s.innerHTML = msg; };
const SCAN_TIP = 'Line the barcode up in the box, about 6–8 inches away. <b>Tap the picture to refocus.</b>';

function openScanner() {
  const token = ++scanToken;
  torchOn = false;
  openSheet(`<div class="sheet-hd"><h2>Scan barcode</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
    <div class="scanner" data-act="scan-tap" aria-label="Camera. Tap to refocus.">
      <video id="scan-video" playsinline muted></video>
      <div class="scan-guide" aria-hidden="true"></div>
      <div class="focus-ring" id="focus-ring" aria-hidden="true" hidden></div>
    </div>
    <div class="scan-tools">
      <label class="zoom" id="zoom-wrap" hidden><span>Zoom</span><input type="range" id="scan-zoom" data-input="scan-zoom" aria-label="Zoom"></label>
      <button type="button" class="btn sm" id="torch-btn" data-act="scan-torch" hidden>Light</button>
      <button type="button" class="btn sm" id="lens-btn" data-act="scan-lens" hidden>Switch lens</button>
    </div>
    <p class="small muted" id="scan-status">Starting camera…</p>
    <form data-submit="scan-lookup" class="inline-form"><input class="input" id="bc" name="bc" inputmode="numeric" placeholder="Or type the barcode number" autocomplete="off"><button class="btn primary" type="submit">Look up</button></form>`,
    { onClose: () => { scanToken++; scanner?.stop(); scanner = null; } });
  const video = document.getElementById('scan-video');
  createScanner(video, code => lookup(code))
    .then(s => {
      if (token !== scanToken) { s.stop(); return; }
      scanner = s;
      setupScanTools();
      scanStatus(SCAN_TIP);
    })
    .catch(() => scanStatus('The camera is not available. Type the number printed under the barcode instead.'));
}

function setupScanTools() {
  const c = scanner.caps();
  if (c.zoom && c.zoom.max > c.zoom.min) {
    const z = document.getElementById('scan-zoom');
    z.min = c.zoom.min; z.max = Math.min(c.zoom.max, 6); z.step = c.zoom.step || 0.1;
    z.value = videoZoom() || c.zoom.min;
    document.getElementById('zoom-wrap').hidden = false;
  }
  if (c.torch) document.getElementById('torch-btn').hidden = false;
  if (scanner.lensCount() > 1) document.getElementById('lens-btn').hidden = false;
}
const videoZoom = () => { try { return document.getElementById('scan-video').srcObject?.getVideoTracks()[0].getSettings().zoom; } catch { return null; } };

async function lookup(raw) {
  const code = String(raw).replace(/\D/g, '');
  if (!code) return;
  scanner?.stop(); scanner = null;
  const cached = state.foods.find(f => f.barcode && sameCode(code, f.barcode));
  if (cached) return showFound(cached);
  scanStatus(`Looking up ${esc(code)}…`);
  try {
    const res = await lookupBarcode(code, { fdcKey: state.settings.fdcKey });
    if (res?.food) return showFound(res.food);
    const flat = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const p = res?.partial;
    const name = !p ? '' : (p.brand && !flat(p.name).includes(flat(p.brand))) ? `${p.brand} ${p.name}` : p.name;
    openCustom(code, name, res?.partial
      ? `Found <b>${esc(name)}</b>, but no database has its nutrition facts yet. Copy them from the label once and Daybook will remember this barcode.`
      : `No database has barcode ${esc(code)} yet. Copy the nutrition facts from the label once and Daybook will remember it.`);
  } catch {
    scanStatus('Could not reach the food databases. Check your connection and try again.');
  }
}
function showFound(f) {
  const meal = ctx.meal, date = ctx.date;
  closeSheet();
  openAddFood(meal, date);
  openPick(f);
}

// ---------- Custom food and rough estimate ----------
function openCustom(barcode = '', name = '', note = '') {
  openSheet(`<div class="sheet-hd"><h2>${barcode ? 'New product' : 'Custom food'}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  ${note ? `<p class="nudge">${note}</p>` : ''}
  <form data-submit="save-custom" class="form">
    <label class="field"><span>Name</span><input class="input" name="name" required autocomplete="off" value="${esc(name || ctx.q)}"></label>
    <label class="field"><span>Serving</span><input class="input" name="serving" placeholder="1 bowl, 100 g, 1 bar…" value="1 serving"></label>
    <div class="grid4">
      <label class="field"><span>kcal</span><input class="input" name="kcal" type="number" inputmode="decimal" step="any" required></label>
      <label class="field"><span>Protein</span><input class="input" name="p" type="number" inputmode="decimal" step="any" value="0"></label>
      <label class="field"><span>Carbs</span><input class="input" name="c" type="number" inputmode="decimal" step="any" value="0"></label>
      <label class="field"><span>Fat</span><input class="input" name="f" type="number" inputmode="decimal" step="any" value="0"></label>
    </div>
    <input type="hidden" name="barcode" value="${esc(barcode)}">
    <label class="check-row"><input type="checkbox" name="lognow" checked> Add 1 serving to ${mealLabel(ctx.meal)} now</label>
    <button class="btn primary wide" type="submit">Save food</button>
  </form>`);
}
function openRough(meal, date) {
  ctx.meal = meal; ctx.date = date;
  openSheet(`<div class="sheet-hd"><h2>Rough estimate</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <p class="small muted">Ate out or lost track? A guess keeps the day on the books, and that matters more than precision.</p>
  <form data-submit="save-rough" class="form">
    <label class="field"><span>What was it</span><input class="input" name="name" placeholder="Burrito at lunch" autocomplete="off"></label>
    <div class="grid2">
      <label class="field"><span>About how many kcal</span><input class="input" name="kcal" type="number" inputmode="numeric" required></label>
      <label class="field"><span>Protein g (optional)</span><input class="input" name="p" type="number" inputmode="numeric"></label>
    </div>
    <button class="btn primary wide" type="submit">Add to ${mealLabel(meal)}</button>
  </form>`);
}

function openEntry(id) {
  const e = state.log.find(x => x.id === id);
  if (!e) return;
  openSheet(`<div class="sheet-hd"><h2>${esc(e.name)}</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
  <p class="mono small">${esc(e.serving)} · ${n0(e.kcal)} kcal · P ${n1(e.p)} · C ${n1(e.c)} · F ${n1(e.f)}</p>
  <form data-submit="entry-save" data-id="${id}" class="form">
    <div class="field"><span>Servings</span>${stepper(e.qty)}</div>
    <label class="field"><span>Meal</span><select class="input" name="meal">${MEALS.map(([k, l]) => `<option value="${k}" ${k === e.meal ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <div class="sheet-actions"><button type="button" class="btn" data-act="entry-delete" data-id="${id}">Delete</button><button class="btn primary" type="submit">Save</button></div>
  </form>`);
}

// ---------- Actions ----------
export const actions = {
  'eat-day': el => { const d = addDays(vd(), +el.dataset.d); viewDate = d >= today() ? null : d; bus.render(); },
  'add-food': el => openAddFood(el.dataset.meal || mealForNow(), dateForAdd()),
  'food-search': el => { ctx.q = el.value; ctx.online = []; ctx.onlineState = ''; ctx.picked = null; refresh(); },
  'food-tab': el => { ctx.tab = el.dataset.tab; ctx.picked = null; setSheet(addHtml()); },
  'pick-food': el => openPick((el.dataset.src === 'online' ? ctx.online : ctx.list)[+el.dataset.i]),
  'pick-back': () => { ctx.picked = null; refresh(); },
  'pick-basis': el => { const a = ctx.picked.alts[+el.dataset.i]; Object.assign(ctx.picked, a); refresh(); },
  'qty-step': el => {
    const inp = document.getElementById('pick-qty');
    inp.value = fmtQty(Math.max(0.25, (+inp.value || 0) + +el.dataset.d));
    actions['qty-live'](inp);
  },
  'qty-live': el => {
    if (ctx.picked) ctx.picked.qty = +el.value || 0;
    const t = document.getElementById('pick-total');
    if (t && ctx.picked) t.textContent = `${n0(ctx.picked.kcal * (+el.value || 0))} kcal`;
  },
  'pick-add': () => {
    const f = ctx.picked, qty = +document.getElementById('pick-qty').value || 1;
    if (f.barcode || f.src === 'off') upsertFood(f, {});   // cache scanned products for offline re-use
    const e = logFood(f, qty, ctx.meal, ctx.date);
    closeSheet(); bus.render();
    toast(`Added ${f.name} to ${mealLabel(ctx.meal)}`, { label: 'Undo', fn: () => removeEntries([e.id]) });
  },
  'toggle-fav': () => { const f = ctx.picked; const fav = !isFav(f); upsertFood(f, { fav }); save(); refresh(); },
  'search-online': async () => {
    const q = ctx.q.trim(); if (!q) return;
    ctx.onlineState = 'loading'; refresh();
    try { ctx.online = await searchOnline(q); ctx.onlineState = ctx.online.length ? 'done' : 'none'; }
    catch { ctx.onlineState = 'error'; }
    if (ctx.q.trim() === q) refresh();
  },
  'scan': openScanner,
  'scan-lookup': form => lookup(form.bc.value),
  'scan-tap': async (el, e) => {
    if (!scanner) return;
    const r = el.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    const ring = document.getElementById('focus-ring');
    if (ring) { ring.hidden = false; ring.style.left = `${x * 100}%`; ring.style.top = `${y * 100}%`; ring.classList.remove('pulse'); void ring.offsetWidth; ring.classList.add('pulse'); }
    const how = await scanner.focusAt(x, y);
    scanStatus(how === 'focus' ? 'Focusing…' : 'Refocusing…');
    setTimeout(() => { if (scanner) scanStatus(SCAN_TIP); if (ring) ring.hidden = true; }, 1600);
  },
  'scan-zoom': el => scanner?.setZoom(+el.value),
  'scan-torch': async el => { if (!scanner) return; torchOn = !torchOn; const ok = await scanner.setTorch(torchOn); el.setAttribute('aria-pressed', String(ok && torchOn)); },
  'scan-lens': async () => {
    if (!scanner) return;
    scanStatus('Switching lens…');
    await scanner.switchLens();
    scanStatus(`${esc(scanner.lensName() || 'Camera switched')}. ${SCAN_TIP}`);
  },
  'custom-food': el => openCustom(el.dataset.barcode || ''),
  'save-custom': form => {
    const fd = new FormData(form);
    const food = { id: uid(), name: fd.get('name').trim(), serving: fd.get('serving').trim() || '1 serving', kcal: +fd.get('kcal') || 0, p: +fd.get('p') || 0, c: +fd.get('c') || 0, f: +fd.get('f') || 0, custom: true };
    if (fd.get('barcode')) food.barcode = fd.get('barcode');
    state.foods.push(food);
    if (fd.get('lognow')) logFood(food, 1, ctx.meal, ctx.date || dateForAdd());
    save(); closeSheet(); bus.render();
    toast(food.barcode ? `Saved ${food.name}. Scanning it next time fills this in.` : fd.get('lognow') ? `Saved and added ${food.name}` : `Saved ${food.name}`);
  },
  'rough-estimate': el => openRough(el.dataset.meal || mealForNow(), ctx.date && document.querySelector('.sheet') ? ctx.date : dateForAdd()),
  'save-rough': form => {
    const fd = new FormData(form);
    const e = logFood({ name: fd.get('name').trim() || 'Rough estimate', serving: 'estimate', kcal: +fd.get('kcal') || 0, p: +fd.get('p') || 0, c: 0, f: 0, rough: true }, 1, ctx.meal, ctx.date);
    closeSheet(); bus.render();
    toast(`Logged about ${n0(e.kcal)} kcal`, { label: 'Undo', fn: () => removeEntries([e.id]) });
  },
  'edit-entry': el => openEntry(el.dataset.id),
  'entry-save': form => {
    const e = state.log.find(x => x.id === form.dataset.id);
    if (e) { e.qty = Math.max(0.01, +form.qty.value || 1); e.meal = form.meal.value; save(); }
    closeSheet(); bus.render();
  },
  'entry-delete': el => {
    const e = state.log.find(x => x.id === el.dataset.id);
    state.log = state.log.filter(x => x.id !== el.dataset.id); save(); closeSheet(); bus.render();
    if (e) toast(`Deleted ${e.name}`, { label: 'Undo', fn: () => { state.log.push(e); save(); bus.render(); } });
  },
  'copy-yesterday': () => {
    const d = vd(), src = dayEntries(addDays(d, -1));
    if (!src.length) return toast('Nothing was logged that day.');
    const ids = src.map(e => { const n = { ...e, id: uid(), date: d, at: Date.now() }; state.log.push(n); return n.id; });
    save(); bus.render();
    toast(`Copied ${ids.length} item${ids.length > 1 ? 's' : ''}`, { label: 'Undo', fn: () => removeEntries(ids) });
  },
  'save-meal': el => {
    const meal = el.dataset.meal;
    openSheet(`<div class="sheet-hd"><h2>Save as meal</h2><button class="icon-btn" data-act="close-sheet" aria-label="Close">×</button></div>
      <form data-submit="save-meal-name" data-meal="${meal}" class="form">
        <label class="field"><span>Meal name</span><input class="input" name="name" required value="My ${mealLabel(meal).toLowerCase()}" autocomplete="off"></label>
        <button class="btn primary wide" type="submit">Save</button></form>`);
  },
  'save-meal-name': form => {
    const items = dayEntries(vd()).filter(e => e.meal === form.dataset.meal)
      .map(({ name, brand, serving, kcal, p, c, f, qty }) => ({ name, brand, serving, kcal, p, c, f, qty }));
    state.savedMeals.push({ id: uid(), name: form.name.value.trim(), items });
    save(); closeSheet(); toast('Meal saved. Find it under Meals when adding food.');
  },
  'add-saved-meal': el => {
    const m = state.savedMeals.find(x => x.id === el.dataset.id); if (!m) return;
    const ids = m.items.map(i => logFood(i, i.qty, ctx.meal, ctx.date).id);
    closeSheet(); bus.render();
    toast(`Added ${m.name}`, { label: 'Undo', fn: () => removeEntries(ids) });
  },
  'delete-saved-meal': el => { state.savedMeals = state.savedMeals.filter(m => m.id !== el.dataset.id); save(); refresh(); },
};
