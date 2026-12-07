// Lightweight PWA bootstrap: register the offline-navigation service worker and
// capture the deferred install prompt once, early, so any surface opened later
// (e.g. Settings) can still trigger the native install flow.
import { shallowRef } from 'vue';

// Deferred beforeinstallprompt event, captured during bootstrap (production).
export const installPrompt = shallowRef(null);
// Set once the app is installed in this browser tab, so every install surface
// can hide itself (a single tab can receive appinstalled before going standalone).
export const installed = shallowRef(false);

function captureInstallPrompt() {
  // Browsers fire beforeinstallprompt once the app is installable; keep the
  // event so a later "Install" action can call it instead of showing help.
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt.value = event;
  });
  window.addEventListener('appinstalled', () => {
    installPrompt.value = null;
    installed.value = true;
  });
}

export function registerPwa() {
  captureInstallPrompt();
  if (!('serviceWorker' in navigator)) return;
  if (import.meta.env?.DEV) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Service worker is a progressive enhancement; install/uninstall never blocks the app.
    });
  }, { once: true });
}
