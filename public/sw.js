/* Yoru service worker: offline navigation fallback only.
 * The hash-routed SPA lives on "/" (and "/index.html"); only those top-level
 * same-origin navigations are intercepted. Player, API, OAuth, admin, account
 * routes and every other navigation go straight to the network, uncached. */
'use strict';

const VERSION = 'yoru-v2';
const CACHE = 'yoru-static-' + VERSION;
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL, '/manifest.webmanifest'];
const APP_PATHS = new Set(['/', '/index.html']);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((path) => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('yoru-static-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Only bare app-shell navigations qualify: GET, navigation mode, same-origin,
// pathname exactly "/" or "/index.html". Everything else is left to the network.
function isAppShellNavigation(request) {
  if (request.method !== 'GET' || request.mode !== 'navigate') return false;
  let url;
  try { url = new URL(request.url); } catch { return false; }
  if (url.origin !== self.location.origin) return false;
  return APP_PATHS.has(url.pathname);
}

self.addEventListener('fetch', (event) => {
  if (!isAppShellNavigation(event.request)) return;
  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(OFFLINE_URL, { cacheName: CACHE }).then((cached) => cached || Response.error()),
    ),
  );
});
