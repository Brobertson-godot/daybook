// Open Food Facts lookups (free, no account) and the barcode camera.
import { round1 } from './util.js';

const OFF = 'https://world.openfoodfacts.org';
const FIELDS = 'code,product_name,brands,serving_size,serving_quantity,nutriments';
const ZXING_URL = 'https://unpkg.com/@zxing/library@0.21.3/umd/index.min.js';

function toFood(p) {
  const n = p.nutriments || {};
  const kcal100 = n['energy-kcal_100g'] ?? (n.energy_100g != null ? n.energy_100g / 4.184 : null);
  const sq = +p.serving_quantity || 0;
  const per = (key) => {
    if (n[`${key}_serving`] != null) return n[`${key}_serving`];
    return sq && n[`${key}_100g`] != null ? n[`${key}_100g`] * sq / 100 : 0;
  };
  const options = [];
  const kServ = n['energy-kcal_serving'] ?? (sq && kcal100 != null ? kcal100 * sq / 100 : null);
  if (kServ != null) {
    options.push({ serving: p.serving_size || `${sq} g`, kcal: round1(kServ), p: round1(per('proteins')), c: round1(per('carbohydrates')), f: round1(per('fat')) });
  }
  if (kcal100 != null) {
    options.push({ serving: '100 g', kcal: round1(kcal100), p: round1(n.proteins_100g), c: round1(n.carbohydrates_100g), f: round1(n.fat_100g) });
  }
  if (!options.length) return null;
  const name = (p.product_name || '').trim() || 'Unnamed product';
  // brands is "A, B" from the product API and ["xx:a", ...] from the search API
  const rawBrand = Array.isArray(p.brands) ? (p.brands[0] || '') : (p.brands || '').split(',')[0];
  const brand = rawBrand.replace(/^[a-z]{2}:/, '').replace(/-/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase());
  return { name, brand, barcode: p.code, ...options[0], alts: options, src: 'off' };
}

export async function lookupBarcode(code) {
  const r = await fetch(`${OFF}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Open Food Facts returned ${r.status}`);
  const j = await r.json();
  if (j.status !== 1 || !j.product) return null;
  return toFood(j.product);
}

// Uses the newer Open Food Facts search service, falling back to the older endpoint if it is down.
export async function searchOnline(q) {
  try {
    const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=24&fields=${FIELDS}`);
    if (r.ok) {
      const j = await r.json();
      return (j.hits || []).map(toFood).filter(Boolean);
    }
  } catch { /* try the older endpoint */ }
  const r = await fetch(`${OFF}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=20&fields=${FIELDS}`);
  if (!r.ok) throw new Error(`Open Food Facts returned ${r.status}`);
  const j = await r.json();
  return (j.products || []).map(toFood).filter(Boolean);
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error('Could not load the barcode reader'));
    document.head.appendChild(s);
  });
}

// Starts the camera and calls onCode(barcode) once. Returns a stop() function.
export async function startScanner(video, onCode) {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  video.srcObject = stream;
  video.setAttribute('playsinline', '');
  video.muted = true;
  await video.play();
  let stopped = false;
  const stop = () => { stopped = true; stream.getTracks().forEach(t => t.stop()); };
  const found = code => { if (stopped) return; stop(); onCode(code); };

  if ('BarcodeDetector' in window) {
    const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    const loop = async () => {
      if (stopped) return;
      try { const codes = await det.detect(video); if (codes.length) return found(codes[0].rawValue); } catch { /* keep trying */ }
      setTimeout(loop, 200);
    };
    loop();
    return stop;
  }

  // Fallback for browsers without BarcodeDetector (for example iPhone Safari).
  await loadScript(ZXING_URL);
  const Z = window.ZXing;
  const reader = new Z.MultiFormatReader();
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E]);
  hints.set(Z.DecodeHintType.TRY_HARDER, true);
  reader.setHints(hints);
  const canvas = document.createElement('canvas');
  const ctx2d = canvas.getContext('2d', { willReadFrequently: true });
  const loop = () => {
    if (stopped) return;
    if (video.videoWidth) {
      canvas.width = video.videoWidth; canvas.height = video.videoHeight;
      ctx2d.drawImage(video, 0, 0);
      try {
        const lum = new Z.HTMLCanvasElementLuminanceSource(canvas);
        const res = reader.decode(new Z.BinaryBitmap(new Z.HybridBinarizer(lum)));
        if (res) return found(res.getText());
      } catch { /* nothing found in this frame */ }
    }
    setTimeout(loop, 250);
  };
  loop();
  return stop;
}
