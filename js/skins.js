// Themes ("skins"): Logbook (default), Field Manual and Deep Water. Chosen in Settings.
// Each skin is a set of CSS tokens in app.css; its fonts load only when it is picked.

export const SKINS = [
  { id: 'logbook', name: 'Logbook', desc: 'Ink on graph paper. Follows light or dark mode.', swatch: 'linear-gradient(#FBFBF8,#FBFBF8) padding-box, repeating-linear-gradient(#E6ECF4 0 1px, transparent 1px 8px)', bar: '#1F3A5F', bg: '#FBFBF8', fonts: null },
  { id: 'field', name: 'Field Manual', desc: 'Sand, black stencil and maroon. Darker at night.', swatch: '#E6DFCB', bar: '#6B1F2A', bg: '#E6DFCB',
    fonts: 'family=Big+Shoulders+Stencil+Display:wght@800&family=Barlow+Semi+Condensed:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500' },
  { id: 'deep', name: 'Deep Water', desc: 'Dark pool blue with lane-rope colors. Always dark.', swatch: '#071A2B', bar: '#49D3D6', bg: '#071A2B',
    fonts: 'family=Big+Shoulders+Display:wght@800;900&family=Public+Sans:wght@400;500;600&family=DM+Mono:wght@400;500' },
];

export function applySkin(id) {
  const s = SKINS.find(x => x.id === id) || SKINS[0];
  document.documentElement.dataset.skin = s.id;
  if (s.fonts && !document.querySelector(`link[data-skin-fonts="${s.id}"]`)) {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.dataset.skinFonts = s.id;
    l.href = `https://fonts.googleapis.com/css2?${s.fonts}&display=swap`;
    document.head.appendChild(l);
  }
  // Status bar color on phones.
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
    if (!m.dataset.orig) m.dataset.orig = m.content;
    m.content = s.id === 'logbook' ? m.dataset.orig : getComputedStyle(document.documentElement).getPropertyValue('--paper').trim() || s.bg;
  });
  try { localStorage.setItem('daybook-skin', s.id); } catch { /* optional */ }
}
