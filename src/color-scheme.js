import { ref, computed } from 'vue';

export const schemeKey = 'colorScheme';
export const colorSchemes = [['dark', 'Тёмная'], ['light', 'Светлая']];

let initialScheme = 'dark';
export function useInitialScheme(scheme) {
  initialScheme = scheme === 'light' ? 'light' : 'dark';
  current.value = read();
  applyColorScheme();
}

function read() {
  try {
    const value = localStorage.getItem(schemeKey);
    if (value === 'light' || value === 'dark') return value;
    if (value) {
      const parsed = JSON.parse(value);
      if (parsed === 'light' || parsed === 'dark') return parsed;
    }
  } catch { /* storage недоступен */ }
  return initialScheme;
}

const current = ref(read());
export const colorScheme = computed(() => current.value);

export function applyColorScheme(value = current.value) {
  document.documentElement.dataset.colorScheme = value === 'light' ? 'light' : 'dark';
}

export function setColorScheme(value) {
  const next = value === 'light' ? 'light' : 'dark';
  if (next === current.value) return;
  document.documentElement.classList.add('theme-animate');
  current.value = next;
  applyColorScheme(next);
  try { localStorage.setItem(schemeKey, JSON.stringify(next)); } catch { /* session only */ }
}

export function toggleColorScheme() {
  setColorScheme(current.value === 'light' ? 'dark' : 'light');
}

export function initializeColorScheme() {
  applyColorScheme(read());
  window.addEventListener('storage', (event) => {
    if (event.key !== schemeKey && event.key !== null) return;
    current.value = read();
    applyColorScheme();
  });
}
