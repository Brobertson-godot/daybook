// Swipe a set row to the right to check it off (same as tapping its ✓ button).
// Rows opt in with class="swipeable"; the button to press carries data-swipe-target.
let drag = null;
const THRESHOLD = 70;

export function initSwipe() {
  document.addEventListener('pointerdown', e => {
    const row = e.target.closest('.swipeable');
    if (!row || row.classList.contains('done') || e.target.closest('input, button, select, textarea, a, label')) return;
    drag = { row, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, axis: null };
  });
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (drag.axis !== 'x') return;
    drag.dx = Math.max(0, Math.min(140, dx));
    drag.row.classList.add('dragging');
    drag.row.style.transform = `translateX(${drag.dx}px)`;
    drag.row.classList.toggle('armed', drag.dx > THRESHOLD);
  });
  const end = () => {
    if (!drag) return;
    const { row, dx, axis } = drag;
    drag = null;
    row.classList.remove('dragging', 'armed');
    row.style.transform = '';
    if (axis === 'x' && dx > THRESHOLD) row.querySelector('[data-swipe-target]')?.click();
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
}
