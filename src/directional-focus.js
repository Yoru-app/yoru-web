const controls = 'a[href], button, input, select, textarea, [tabindex="0"]';

// Сравниваем края по направлению движения и центры по поперечной оси.
// Так высокая карточка не перехватывает переход к соседней кнопке.
export function moveFocus(from, key, scope) {
  const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
  const forward = key === 'ArrowRight' || key === 'ArrowDown';
  const origin = from.matches(controls) ? from.getBoundingClientRect() : null;
  const row = horizontal && from.closest('.row, .chrono');
  let best = Infinity;
  let next;
  for (const el of scope.querySelectorAll(controls)) {
    if (el.tabIndex < 0 || el.matches(':disabled') || el.contains(from) || (origin && from.contains(el))) continue;
    if (el.closest('[inert], [hidden], [aria-hidden="true"]')) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    // Карточки за экраном проявляются при первом фокусе или прокрутке.
    const card = el.matches('.card, .wcard, .lcard');
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: !card, visibilityProperty: true })) continue;
    let distance;
    if (!origin) {
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      distance = Math.max(0, r.top) * innerWidth + r.left;
      if (key === 'ArrowDown' && !el.closest('#view')) distance += innerWidth * innerHeight;
    } else {
      const gap = horizontal
        ? (forward ? r.left - origin.right : origin.left - r.right)
        : (forward ? r.top - origin.bottom : origin.top - r.bottom);
      if (gap < -2) continue;
      const dx = Math.abs(r.left + r.width / 2 - origin.left - origin.width / 2);
      const dy = Math.abs(r.top + r.height / 2 - origin.top - origin.height / 2);
      if (horizontal && dy >= (r.height + origin.height) / 2) continue;
      if (!horizontal && (r.right <= 0 || r.left >= innerWidth)) continue;
      distance = gap + (horizontal ? dy : dx) * 1.5;
      if (row && !row.contains(el)) distance += innerWidth;
    }
    if (distance < best) {
      best = distance;
      next = el;
    }
  }
  if (!next) return false;
  next.focus({ preventScroll: true });
  if (!next.closest('.topbar, .rail')) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
  }
  return true;
}
