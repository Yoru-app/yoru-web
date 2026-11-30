import { computed, ref } from 'vue';

const key = 'yoru-interface';
const mode = ref('classic');
export const changingInterface = ref(false);
let loadStudio;
let studioReady;
let requestId = 0;

function apply(value) {
  mode.value = value === 'studio' ? 'studio' : 'classic';
  document.documentElement.dataset.interface = mode.value;
}

function read() {
  try { return localStorage.getItem(key); } catch { return null; }
}

export const studio = computed(() => mode.value === 'studio');
async function switchInterface(value) {
  const request = ++requestId;
  changingInterface.value = true;
  try {
    if (value === 'studio') {
      studioReady ||= loadStudio().catch((error) => {
        studioReady = undefined;
        throw error;
      });
      await studioReady;
    }
    if (request !== requestId) return false;
    apply(value);
    return true;
  } finally {
    if (request === requestId) changingInterface.value = false;
  }
}

export async function setInterface(value) {
  if (!await switchInterface(value)) return;
  try { localStorage.setItem(key, mode.value); } catch { /* session only */ }
}

export function initializeInterface(app) {
  loadStudio = () => import('./studio/prime.js').then(({ installPrime }) => installPrime(app));
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) switchInterface(read()).catch(console.error);
  });
  return switchInterface(read());
}
