import { gsap } from 'gsap';
import { hoverMode } from '../public/js/motion-prefs.js';
import { reducedMotion } from '../public/js/interface-motion.js';

const motions = new Map();
let active;
let pointerFrame = 0;
let pointerEvent;

function reset(motion) {
  motion.returnTween?.kill();
  motion.source.classList.remove('poster-hover-source');
  motion.layer.remove();
  motions.delete(motion.source);
  if (active === motion) active = undefined;
}

function leave() {
  if (!active) return;
  const motion = active;
  active = undefined;
  if (!motion.layer.isConnected) {
    reset(motion);
    return;
  }
  delete motion.layer.dataset.active;
  motion.returnTween = gsap.delayedCall(.24, () => reset(motion));
}

function horizontalClip(source, bounds) {
  let left = -Infinity;
  let right = Infinity;
  for (let container = source.parentElement; container && container !== document.body; container = container.parentElement) {
    if (getComputedStyle(container).overflowX === 'visible') continue;
    const edge = container.getBoundingClientRect().left + container.clientLeft;
    left = Math.max(left, edge);
    right = Math.min(right, edge + container.clientWidth);
  }
  if (left === -Infinity) return '';
  return `inset(-100vmax ${bounds.right - right}px -100vmax ${left - bounds.left}px)`;
}

function createMotion(source) {
  const bounds = source.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;

  // The copy is purely visual. Keep the real link in the row for focus, clicks and drag scrolling.
  const layer = document.createElement('div');
  layer.className = 'poster-hover-layer';
  layer.inert = true;
  layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, {
    left: `${bounds.left}px`, top: `${bounds.top}px`,
    width: `${bounds.width}px`, height: `${bounds.height}px`,
    clipPath: horizontalClip(source, bounds),
  });
  const surface = source.cloneNode(true);
  surface.classList.add('poster-hover-surface');
  if (surface instanceof HTMLAnchorElement) surface.removeAttribute('href');
  const originalImage = source.querySelector('img');
  const image = surface.querySelector('img');
  if (image) {
    // Let the in-place placeholder finish loading before replacing it with a hover layer.
    if (!originalImage.complete || !originalImage.naturalWidth) return;
    image.loading = 'eager';
    if (originalImage?.currentSrc) image.src = originalImage.currentSrc;
  }
  layer.append(surface);
  const motion = { source, layer };
  motions.set(source, motion);
  function mountLayer() {
    if (active !== motion || !source.isConnected) return;
    document.body.append(layer);
    source.classList.add('poster-hover-source');
    // Commit the neutral pose before enabling the scale transition.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (active === motion) layer.dataset.active = '';
    }));
  }
  if (image) {
    image.decode().then(mountLayer, () => { if (active === motion) reset(motion); });
  } else {
    queueMicrotask(mountLayer);
  }
  return motion;
}

function activateCard(card) {
  const source = card?.matches('.wcard') ? card : card?.querySelector(':scope > .poster:not(.skel)');
  if (active?.source !== source) {
    leave();
    if (!source || source.hasAttribute('data-poster-quick-open') || hoverMode() !== 'cards' ||
        card.closest('[data-entrance-pending], [data-card-pending]') || Number(getComputedStyle(card).opacity) < .99) return;
    active = motions.get(source) || createMotion(source);
    if (active) {
      active.returnTween?.kill();
      if (active.layer.isConnected) active.layer.dataset.active = '';
    }
  }
}

function updatePointer(event) {
  if (event.pointerType !== 'mouse' || event.buttons || reducedMotion.matches) {
    leave();
    return;
  }
  activateCard(event.target.closest('a.card, a.wcard'));
}

document.addEventListener('focusin', (event) => {
  if (reducedMotion.matches || !event.target.matches?.(':focus-visible')) return;
  cancelPointerFrame();
  scheduleFocusedCard();
});
document.addEventListener('focusout', (event) => {
  if (event.target.closest?.('a.card, a.wcard')) leave();
});

document.addEventListener('pointermove', (event) => {
  pointerEvent = event;
  if (pointerFrame) return;
  pointerFrame = requestAnimationFrame(() => {
    pointerFrame = 0;
    updatePointer(pointerEvent);
  });
}, { passive: true });

function cancelPointerFrame() {
  cancelAnimationFrame(pointerFrame);
  pointerFrame = 0;
}

document.addEventListener('pointerout', (event) => {
  if (event.pointerType === 'mouse' && !event.relatedTarget) {
    cancelPointerFrame();
    leave();
  }
});
function endHover() {
  cancelPointerFrame();
  leave();
}
document.addEventListener('pointerdown', endHover, { passive: true });
document.addEventListener('pointercancel', endHover);
window.addEventListener('blur', endHover);

function clearLayers() {
  cancelPointerFrame();
  for (const motion of motions.values()) reset(motion);
}
window.addEventListener('yoru:poster-quick', clearLayers);
let focusFrame;
function scheduleFocusedCard() {
  cancelAnimationFrame(focusFrame);
  focusFrame = requestAnimationFrame(() => {
    const focused = document.activeElement;
    if (!reducedMotion.matches && focused?.matches(':focus-visible')) {
      activateCard(focused.closest('a.card, a.wcard'));
    }
  });
}
document.addEventListener('load', ({ target }) => {
  if (target instanceof HTMLImageElement && target.closest('a.card:focus-visible, a.wcard:focus-visible')) scheduleFocusedCard();
}, true);
window.addEventListener('scroll', () => {
  const focused = document.activeElement;
  if (active && focused?.matches('a.card:focus-visible, a.wcard:focus-visible') && focused.contains(active.source)) {
    // Keep the enlarged poster attached to the moving row without restarting its transition.
    cancelPointerFrame();
    for (const motion of motions.values()) if (motion !== active) reset(motion);
    const { source, layer } = active;
    const bounds = source.getBoundingClientRect();
    layer.style.left = `${bounds.left}px`;
    layer.style.top = `${bounds.top}px`;
    layer.style.clipPath = horizontalClip(source, bounds);
    return;
  }
  clearLayers();
  scheduleFocusedCard();
}, { capture: true, passive: true });
window.addEventListener('resize', clearLayers);
window.addEventListener('hashchange', clearLayers);
reducedMotion.addEventListener('change', ({ matches }) => {
  if (matches) clearLayers();
});
