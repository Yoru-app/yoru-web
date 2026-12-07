import { initializeColorScheme } from './color-scheme.js';

const key = 'yoru-interface';

export function initializeInterface() {
  try {
    if (localStorage.getItem(key) === 'studio') localStorage.setItem(key, 'classic');
  } catch { /* session only */ }
  document.documentElement.dataset.interface = 'classic';
  initializeColorScheme();
}
