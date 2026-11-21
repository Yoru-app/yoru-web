import { store } from './core.js';
import { reducedMotion } from './interface-motion.js';

export const animationMode = () => store.get('animationMode', 'full');
export const fullMotion = () => animationMode() === 'full' && !reducedMotion.matches;
export const hoverMode = () => store.get('hoverMode', store.get('posterHover', true) ? 'cards' : 'classic') === 'classic' ? 'classic' : 'cards';
export function applyHoverMode() {
  document.body.dataset.hoverMode = hoverMode();
}
