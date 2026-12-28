// Barcode and food lookups, plus the barcode camera.
// Sources: Open Food Facts (free, crowd-sourced, worldwide) and the USDA FoodData Central
// branded-foods database (free, strong for US products).
import { round1 } from './util.js';

const OFF = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,brands,serving_size,serving_quantity,nutriments';
const FDC = 'https://api.nal.usda.gov/fdc/v1/foods/search';
const ZXING_URL = 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js';

const titleCase = s => String(s || '').toLowerCase().replace(/\b([a-z])/g, c => c.toUpperCase()).trim();
const strip0 = s => String(s || '').replace(/^0+/, '');

// ---------- Barcode formats ----------
// UPC-E (8 digits, small packages) expands to a 12-digit UPC-A.
function upcEtoA(e) {
  if (!/^[01]\d{7}$/.test(e)) return null;
  const [ns, d1, d2, d3, d4, d5, d6, ck] = e.split('');
  let body;
  if ('012'.includes(d6)) body = `${d1}${d2}${d6}0000${d3}${d4}${d5}`;
  else if (d6 === '3') body = `${d1}${d2}${d3}00000${d4}${d5}`;
  else if (d6 === '4') body = `${d1}${d2}${d3}${d4}00000${d5}`;
  else body = `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  return ns + body + ck;
}
// Every spelling of the same code that a database might have stored.
export function codeVariants(raw) {
  const c = String(raw).replace(/\D/g, '');
  const out = new Set([c]);
  if (c.length === 8) { const a = upcEtoA(c); if (a) { out.add(a); out.add('0' + a); } }
  if (c.length === 12) out.add('0' + c);
  if (c.length === 13 && c.startsWith('0')) out.add(c.slice(1));
  if (c.length === 14) { out.add(c.slice(1)); if (c.startsWith('00')) out.add(c.slice(2)); }
  return [...out];
}
export const sameCode = (a, b) => codeVariants(a).some(v => strip0(v) === strip0(b));

// ---------- Open Food Facts ----------
function offBrand(p) {
  const raw = Array.isArray(p.brands) ? (p.brands[0] || '') : (p.brands || '').split(',')[0];
  return raw.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase());
}
function offToFood(p) {
  const n = p.nutriments || {};
  const kcal100 = n['energy-kcal_100g'] ?? (n.energy_100g != null ? n.energy_100g / 4.184 : null);
  const sq = +p.serving_quantity || 0;
  const per = key => {
    if (n[`${key}_serving`] != null) return n[`${key}_serving`];
    return sq && n[`${key}_100g`] != null ? (n[`${key}_100g`] * sq) / 100 : 0;
  };
  const options = [];
  const kServ = n['energy-kcal_serving'] ?? (sq && kcal100 != null ? (kcal100 * sq) / 100 : null);
  if (kServ != null) options.push({ serving: p.serving_size || `${sq} g`, kcal: round1(kServ), p: round1(per('proteins')), c: round1(per('carbohydrates')), f: round1(per('fat')) });
  if (kcal100 != null) options.push({ serving: '100 g', kcal: round1(kcal100), p: round1(n.proteins_100g), c: round1(n.carbohydrates_100g), f: round1(n.fat_100g) });
  if (!options.length) return null;
  return { name: (p.product_name || '').trim() || 'Unnamed product', brand: offBrand(p), barcode: p.code, ...options[0], alts: options, src: 'off' };
}

// ---------- USDA FoodData Central ----------
function fdcToFood(f, code) {
  const ids = { kcal: [1008, '208'], p: [1003, '203'], c: [1005, '205'], f: [1004, '204'] };
  const nut = ([id, num]) => { const x = (f.foodNutrients || []).find(n => n.nutrientId === id || n.nutrientNumber === num); return x ? +x.value : null; };
  let kcal = nut(ids.kcal);
  if (kcal == null) { const kj = (f.foodNutrients || []).find(n => n.nutrientId === 1062); if (kj) kcal = kj.value / 4.184; }
  if (kcal == null) return null;
  const per100 = { kcal, p: nut(ids.p) || 0, c: nut(ids.c) || 0, f: nut(ids.f) || 0 };   // branded values are per 100 g or ml
  const unit = String(f.servingSizeUnit || '').toLowerCase();
  const liquid = /^(ml|mlt)$/.test(unit);
  const ss = +f.servingSize;
  const options = [];
  if (ss && (liquid || /^(g|grm)$/.test(unit))) {
    const k = ss / 100, u = liquid ? 'ml' : 'g';
    const hh = String(f.householdServingFullText || '').toLowerCase().replace(/\s*per serving\s*/, '').trim();
    const house = !hh ? `${round1(ss)} ${u}` : /\d\s*(ml|g)\b/.test(hh) ? hh : `${hh} (${round1(ss)} ${u})`;
    options.push({ serving: house, kcal: round1(per100.kcal * k), p: round1(per100.p * k), c: round1(per100.c * k), f: round1(per100.f * k) });
  }
  options.push({ serving: liquid ? '100 ml' : '100 g', kcal: round1(per100.kcal), p: round1(per100.p), c: round1(per100.c), f: round1(per100.f) });
  return { name: titleCase(f.description), brand: titleCase(f.brandName || f.brandOwner), barcode: code, ...options[0], alts: options, src: 'usda' };
}
async function lookupFdc(variants, key) {
  for (const v of variants.filter(x => x.length >= 12)) {
    const r = await fetch(`${FDC}?api_key=${encodeURIComponent(key || 'DEMO_KEY')}&dataType=Branded&pageSize=5&query=${v}`);
    if (r.status === 429 || r.status === 403) throw new Error('usda-limit');
    if (!r.ok) continue;
    const j = await r.json();
    const hit = (j.foods || []).find(f => strip0(f.gtinUpc) === strip0(v));
    if (hit) { const food = fdcToFood(hit, variants[0]); if (food) return food; }
  }
  return null;
}

// Returns { food } when nutrition was found, { partial: {name, brand} } when a product is known
// but has no nutrition facts, or null. Throws only if every source was unreachable.
export async function lookupBarcode(code, { fdcKey } = {}) {
  const variants = codeVariants(code);
  let partial = null, offFood = null, reached = 0;
  try {
    const r = await fetch(`${OFF}/api/v2/product/${variants[0]}.json?fields=${FIELDS}`);
    reached++;
    if (r.ok) {
      const j = await r.json();
      if (j.status === 1 && j.product) {
        const f = offToFood(j.product);
        if (f) offFood = { ...f, barcode: variants[0] };
        else if (j.product.product_name) partial = { name: j.product.product_name.trim(), brand: offBrand(j.product) };
      }
    }
  } catch { /* try the next source */ }
  // A complete Open Food Facts entry (with a serving size) is good enough on its own.
  if (offFood && offFood.alts.length > 1) return { food: offFood };
  try {
    const f = await lookupFdc(variants, fdcKey);
    reached++;
    if (f && (f.alts.length > 1 || !offFood)) return { food: f };   // prefer the one that knows the serving
  } catch (e) { if (e.message === 'usda-limit') reached++; }
  if (offFood) return { food: offFood };
  if (!reached) throw new Error('offline');
  return partial ? { partial } : null;
}

// Text search: Open Food Facts search service, falling back to the older endpoint.
export async function searchOnline(q) {
  try {
    const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=24&fields=${FIELDS}`);
    if (r.ok) { const j = await r.json(); return (j.hits || []).map(offToFood).filter(Boolean); }
  } catch { /* try the older endpoint */ }
  const r = await fetch(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=${FIELDS}`);
  if (!r.ok) throw new Error(`Open Food Facts returned ${r.status}`);
  const j = await r.json();
  return (j.products || []).map(offToFood).filter(Boolean);
}

// ---------- Camera ----------
function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.ZXing) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Could not load the barcode reader'));
    document.head.appendChild(s);
  });
}

async function makeDecoder() {
  if ('BarcodeDetector' in window) {
    try {
      const supported = await window.BarcodeDetector.getSupportedFormats();
      const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(f => supported.includes(f));
      if (formats.length) {
        const det = new window.BarcodeDetector({ formats });
        return async v => (await det.detect(v))[0]?.rawValue || null;
      }
    } catch { /* fall through to ZXing */ }
  }
  // iPhone Safari has no BarcodeDetector, so decode frames with ZXing.
  await loadScript(ZXING_URL);
  const Z = window.ZXing;
  const reader = new Z.MultiFormatReader();
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]);
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  reader.setHints(hints);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let n = 0;
  return async v => {
    const vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) return null;
    // Mostly read the middle band (where the guide box is); every 4th frame read the whole picture.
    const full = ++n % 4 === 0;
    const sh = full ? vh : Math.round(vh * 0.45), sy = full ? 0 : Math.round((vh - sh) / 2);
    const scale = Math.min(1, 1280 / vw);
    canvas.width = Math.round(vw * scale); canvas.height = Math.round(sh * scale);
    ctx.drawImage(v, 0, sy, vw, sh, 0, 0, canvas.width, canvas.height);
    try {
      const bmp = new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(canvas)));
      return reader.decodeWithState(bmp)?.getText() || null;   // decodeWithState keeps the TRY_HARDER hints
    } catch { return null; }
  };
}

// Opens the back camera and calls onCode(barcode) once. Returns controls for focus, zoom, light and lens.
export async function createScanner(video, onCode) {
  let stream = null, track = null, stopped = false, timer = null, devices = [], idx = -1;
  const decode = await makeDecoder();

  async function open(deviceId) {
    stream?.getTracks().forEach(t => t.stop());
    const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: deviceId ? { ...size, deviceId: { exact: deviceId } } : { ...size, facingMode: { ideal: 'environment' } },
    });
    track = stream.getVideoTracks()[0];
    video.srcObject = stream;
    video.setAttribute('playsinline', '');
    video.muted = true;
    await video.play();
    try { if (caps().focusMode?.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch { /* optional */ }
  }
  function caps() { try { return track?.getCapabilities?.() || {}; } catch { return {}; } }

  await open();
  // On iPhone Pro models the multi-lens "virtual" camera can switch to macro for close-up barcodes.
  try {
    const all = await navigator.mediaDevices.enumerateDevices();
    devices = all.filter(d => d.kind === 'videoinput' && !/front|facetime|user/i.test(d.label));
    idx = devices.findIndex(d => d.deviceId === track.getSettings().deviceId);
    const pref = devices.findIndex(d => /triple|dual wide/i.test(d.label));
    if (pref >= 0 && pref !== idx) { await open(devices[pref].deviceId); idx = pref; }
  } catch { /* keep the default camera */ }

  const loop = async () => {
    if (stopped) return;
    try {
      const code = await decode(video);
      if (code && !stopped) { stop(); onCode(code); return; }
    } catch { /* keep scanning */ }
    timer = setTimeout(loop, 100);
  };
  loop();

  function stop() { stopped = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); }

  return {
    stop,
    caps,
    lensCount: () => devices.length,
    lensName: () => devices[idx]?.label || '',
    async switchLens() {
      if (devices.length < 2) return;
      idx = (idx + 1) % devices.length;
      await open(devices[idx].deviceId);
    },
    async setZoom(z) { try { await track.applyConstraints({ advanced: [{ zoom: z }] }); } catch { /* unsupported */ } },
    async setTorch(on) { try { await track.applyConstraints({ advanced: [{ torch: on }] }); return true; } catch { return false; } },
    // x, y are 0–1 across the picture. Uses real tap-to-focus where the browser allows it
    // (Android Chrome); otherwise restarts the camera, which makes it run autofocus again (iPhone).
    async focusAt(x, y) {
      const modes = caps().focusMode || [];
      if (modes.includes('single-shot') || modes.includes('continuous')) {
        try {
          await track.applyConstraints({ advanced: [{ pointsOfInterest: [{ x, y }], focusMode: modes.includes('single-shot') ? 'single-shot' : 'continuous' }] });
          if (modes.includes('continuous')) setTimeout(() => track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}), 3000);
          return 'focus';
        } catch { /* fall back to a restart */ }
      }
      const zoom = track.getSettings?.().zoom;
      await open(devices[idx]?.deviceId);
      if (zoom) await this.setZoom(zoom);
      return 'restart';
    },
  };
}
