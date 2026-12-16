import { store } from '../public/js/core.js';

export const themes = [
  ['web', 'Yoru Web'],
  ['yoru-web-new', 'Yoru Web New'],
];

const defaultTheme = 'yoru-web-new';

export function savedTheme() {
  const id = store.get('theme', defaultTheme);
  if (!themes.some(([key]) => key === id)) store.set('theme', defaultTheme);
  return themes.some(([key]) => key === id) ? id : defaultTheme;
}

export function applyTheme(id = savedTheme()) {
  document.documentElement.dataset.theme = themes.some(([key]) => key === id) ? id : defaultTheme;
}

export function selectTheme(id) {
  document.documentElement.classList.add('theme-animate');
  if (!themes.some(([key]) => key === id)) id = defaultTheme;
  store.set('theme', id);
  applyTheme(id);
}
