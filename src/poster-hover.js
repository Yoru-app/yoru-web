import { gsap } from 'gsap';
import { hoverMode } from '../public/js/motion-prefs.js';
import { reducedMotion } from '../public/js/interface-motion.js';

const motions = new Map();
let active;
let pointerFrame = 0;
let pointerEvent;

function reset(motion) {
  motion.returnTween?.kill();
  for (const update of motion.axes) update.tween.kill();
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
  for (const update of motion.axes) update(0);
  motion.returnTween = gsap.delayedCall(.56, () => reset(motion));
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
  const marks = document.createElement('div');
  marks.className = 'poster-hover-marks';
  marks.append(...surface.querySelectorAll(':scope > :is(.badge, .prog, .wide-body, .wide-bar, .wide-play)'));
  layer.append(surface, marks);

  const axes = ['--poster-hover-x', '--poster-hover-y', '--poster-mark-x', '--poster-mark-y'];
  gsap.set(layer, Object.fromEntries(axes.map((axis) => [axis, 0])));
  const motion = {
    source, layer, bounds,
    axes: axes.map((axis, index) => gsap.quickTo(layer, axis, {
      duration: index < 2 ? .24 : .48,
      ease: index < 2 ? 'power3.out' : 'power2.inOut',
    })),
  };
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

function updatePointer(event) {
  if (event.pointerType !== 'mouse' || event.buttons || reducedMotion.matches) {
    leave();
    return;
  }
  const card = event.target.closest('a.card, a.wcard');
  const source = card?.matches('.wcard') ? card : card?.querySelector(':scope > .poster:not(.skel)');
  if (active?.source !== source) {
    leave();
    if (!source || hoverMode() !== 'cards' ||
        card.closest('[data-entrance-pending], [data-card-pending]') || Number(getComputedStyle(card).opacity) < .99) return;
    active = motions.get(source) || createMotion(source);
    if (active) {
      active.returnTween?.kill();
      if (active.layer.isConnected) active.layer.dataset.active = '';
    }
  }
  if (!active) return;

  const { left, top, width, height } = active.bounds;
  const x = gsap.utils.clamp(-1, 1, (event.clientX - left) / width * 2 - 1);
  const y = gsap.utils.clamp(-1, 1, (event.clientY - top) / height * 2 - 1);
  const [surfaceX, surfaceY, markX, markY] = active.axes;
  surfaceX(x);
  surfaceY(y);
  markX(x);
  markY(y);
}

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
window.addEventListener('scroll', clearLayers, { capture: true, passive: true });
window.addEventListener('resize', clearLayers);
window.addEventListener('hashchange', clearLayers);
reducedMotion.addEventListener('change', ({ matches }) => {
  if (matches) clearLayers();
});
