import { gsap } from 'gsap';
import { fullMotion } from '../public/js/motion-prefs.js';
import { reducedMotion } from '../public/js/interface-motion.js';

const grids = new WeakMap();

export const vCardEntrance = {
  mounted(grid, { value: style }) {
    if (!fullMotion()) return;
    grid.dataset.cardEntrance = '';
    const seen = new WeakSet();
    const pending = new Set();
    const running = new Map();
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.intersectionRatio > 0);
      visible.forEach(({ target }, index) => {
        if (!pending.delete(target)) return;
        observer.unobserve(target);
        delete target.dataset.cardPending;
        if (!fullMotion() || target.contains(document.activeElement)) return;
        const schedule = style === 'schedule';
        const tween = gsap.fromTo(target,
          { opacity: 0, '--card-enter-x': schedule ? '-10px' : '0px', '--card-enter-y': schedule ? '6px' : '12px' },
          { opacity: 1, '--card-enter-x': '0px', '--card-enter-y': '0px', duration: .34,
            delay: Math.min(index * .022, .11), ease: 'power2.out',
            clearProps: 'opacity,--card-enter-x,--card-enter-y', onComplete: () => running.delete(target) });
        running.set(target, tween);
      });
    }, { threshold: [0, .01] });
    function clearPending(card) {
      observer.unobserve(card);
      delete card.dataset.cardPending;
      pending.delete(card);
    }
    function observeCards() {
      for (const card of pending) if (!grid.contains(card)) clearPending(card);
      for (const card of running.keys()) {
        if (!grid.contains(card)) { running.get(card).revert(); running.delete(card); }
      }
      for (const card of grid.querySelectorAll(':scope > :is(.card, .lcard), :scope > .history-card > .wcard')) {
        if (seen.has(card)) continue;
        seen.add(card);
        if (!fullMotion()) continue;
        pending.add(card);
        card.dataset.cardPending = '';
        observer.observe(card);
      }
    }
    function onPreference({ matches }) {
      if (!matches) return;
      for (const card of pending) clearPending(card);
      for (const tween of running.values()) tween.progress(1);
    }
    const updates = new MutationObserver(observeCards);
    updates.observe(grid, { childList: true, subtree: style === 'history' });
    reducedMotion.addEventListener('change', onPreference);
    grids.set(grid, () => {
      observer.disconnect();
      updates.disconnect();
      reducedMotion.removeEventListener('change', onPreference);
      for (const card of pending) delete card.dataset.cardPending;
      for (const tween of running.values()) tween.revert();
    });
    observeCards();
  },
  beforeUnmount(grid) {
    grids.get(grid)?.();
    grids.delete(grid);
  },
};
