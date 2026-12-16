'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { startServer, client, ROOT } = require('./helpers');

let s, admin;
before(async () => {
  s = await startServer();
  admin = client(s.base);
  await admin.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' } });
  assert.equal((await admin.post('/admin/settings', { access: 'open' })).status, 200);
});
after(async () => s.stop());

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

test('manifest is reachable signed out with installable identity and icons', async () => {
  const c = client(s.base);
  const r = await c.get('/manifest.webmanifest');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type') || '', /application\/manifest\+json/);
  const m = r.json;
  assert.equal(m.name, 'Yoru');
  assert.equal(m.short_name, 'Yoru');
  assert.ok(m.start_url && m.scope, 'start_url and scope present');
  assert.ok(['standalone', 'fullscreen', 'minimal-ui'].includes(m.display));
  assert.equal(m.start_url, '/');
  assert.deepEqual(m.display_override, ['standalone', 'minimal-ui']);
  const anyIcon = m.icons.some((i) => i.purpose !== 'maskable' && ['192x192', '512x512'].includes(i.sizes));
  const maskable = m.icons.some((i) => String(i.purpose || '').split(/\s+/).includes('maskable'));
  assert.ok(anyIcon, 'has a 192/512 "any" icon');
  assert.ok(maskable, 'has a maskable icon');
});

test('every manifest icon and the apple-touch-icon load for guests as PNG', async () => {
  const c = client(s.base);
  const m = (await c.get('/manifest.webmanifest')).json;
  for (const icon of m.icons) {
    const r = await c.get(icon.src);
    assert.equal(r.status, 200, icon.src);
    assert.equal(r.headers.get('content-type'), 'image/png', icon.src);
    assert.ok(r.headers.get('x-content-type-options') === 'nosniff');
  }
  const apple = await c.get('/brand/apple-touch-icon-180.png');
  assert.equal(apple.status, 200);
  assert.equal(apple.headers.get('content-type'), 'image/png');
});

test('guest homepage build assets and SVG sprites load while account/config stay closed', async () => {
  const c = client(s.base);
  // The built SPA references hashed images, root SVG sprites and the brand art from
  // the guest homepage; a guest must not get 401 on them (broken posters/icons).
  for (const [p, type] of [
    ['/yoru-icons.svg', /image\/svg\+xml/],
    ['/title-info-icons.svg', /image\/svg\+xml/],
    ['/list-status-icons.svg', /image\/svg\+xml/],
    ['/logo.svg', /image\/svg\+xml/],
    ['/brand/cover-placeholder.png', /image\/png/],
  ]) {
    const r = await c.get(p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get('content-type') || '', type, p);
  }
  // Hashed build images from dist/assets are public, but config/account are not.
  const manifestLike = (await c.get('/public.json')).json;
  assert.equal(manifestLike.guest, true);
  assert.equal((await c.get('/config.json')).status, 401);
  assert.equal((await c.get('/me')).status, 401);
});

test('default launch is served to guests; index template carries iOS standalone metadata', async () => {
  const c = client(s.base);
  // "/" is served to signed-out visitors (guest bootstrap) so installation is discoverable.
  const r = await c.get('/');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'text/html; charset=utf-8');
  // The live root is the built bundle; the source template (Vite input) must carry the
  // iOS standalone metadata that the build copies into dist/index.html.
  const tpl = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const needle of [
    'rel="manifest" href="/manifest.webmanifest"',
    'rel="apple-touch-icon" href="/brand/apple-touch-icon-180.png"',
    'name="apple-mobile-web-app-capable" content="yes"',
    'name="mobile-web-app-capable" content="yes"',
    'name="apple-mobile-web-app-title" content="Yoru"',
  ]) assert.ok(tpl.includes(needle), needle);
  // Server-rendered login page (reachable signed out) also advertises the same PWA metadata.
  const login = await c.get('/login');
  assert.equal(login.status, 200);
  for (const needle of ['rel="manifest" href="/manifest.webmanifest"', 'href="/brand/apple-touch-icon-180.png"', 'apple-mobile-web-app-capable']) {
    assert.ok(login.text.includes(needle), needle);
  }
});

test('service worker and offline page are public and only GET/HEAD reach them', async () => {
  const c = client(s.base);
  const sw = await c.get('/sw.js');
  assert.equal(sw.status, 200);
  assert.match(sw.headers.get('content-type') || '', /javascript/);
  assert.equal(sw.headers.get('x-content-type-options'), 'nosniff');
  const off = await c.get('/offline.html');
  assert.equal(off.status, 200);
  assert.match(off.headers.get('content-type') || '', /text\/html/);
  for (const p of ['/sw.js', '/offline.html']) {
    assert.ok((await c.post(p, {})).status >= 400, p + ' rejects POST');
  }
});

test('account routes and signed-in HTML stay online only (never cached by the worker)', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  // The worker must not cache any response and must gate on mode + method + path.
  assert.ok(!/cache\.put/.test(src), 'no runtime caching of responses');
  assert.match(src, /request\.mode !== 'navigate'/, 'only navigations are intercepted');
  assert.match(src, /request\.method !== 'GET'/, 'non-GET requests are ignored');
  assert.match(src, /APP_PATHS\.has\(url\.pathname\)/, 'app-shell pathnames are allow-listed');
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.ok(!/\/api\/|\/me\/|\/fwd|\/oauth|shiki-gql|\/admin/.test(code), 'no API/account/admin routes referenced');
  assert.ok(src.includes("'/offline.html'"), 'offline fallback referenced');
});

test('service worker only intercepts "/" and "/index.html" navigations and bypasses protected paths', async () => {
  // Evaluate the worker in a minimal sandbox to exercise the fetch handler.
  const src = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  const ORIGIN = 'https://yoru.example';
  let fetched = [];
  let matched = [];
  const handlers = {};
  const sandbox = {
    self: {
      location: { origin: ORIGIN },
      addEventListener: (type, fn) => { handlers[type] = fn; },
      skipWaiting: () => Promise.resolve(),
      clients: { claim: () => Promise.resolve() },
    },
    caches: {
      open: () => Promise.resolve({ addAll: () => Promise.resolve() }),
      keys: () => Promise.resolve([]),
      match: (url) => { matched.push(String(url)); return Promise.resolve({ ok: true, url }); },
    },
    fetch: (req) => { fetched.push(req); return Promise.reject(new Error('offline')); },
    Response: { error: () => ({ error: true }) },
    Request: function Request(url) { return { url }; },
    URL,
    Promise,
  };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'sw.js' });

  const nav = (path, extra = {}) => ({ mode: 'navigate', method: 'GET', url: ORIGIN + path, ...extra });
  const run = async (request) => {
    let responded;
    handlers.fetch({ request, respondWith: (p) => { responded = p; } });
    return responded === undefined ? null : await responded;
  };

  // Never intercepted: APIs, non-GET, protected account/admin/OAuth routes,
  // nested app routes, and cross-origin navigations.
  const bypass = [
    nav('/api/series/1'),
    nav('/me/account'),
    nav('/admin_panel'),
    nav('/oauth/shikimori?code=x'),
    nav('/auth/shikimori/login'),
    nav('/watch/1'),
    nav('/library'),
    { mode: 'navigate', method: 'POST', url: ORIGIN + '/' },
    { mode: 'no-cors', method: 'GET', url: ORIGIN + '/' },
    nav('/', { cross: true, url: 'https://other.example/' }),
  ];
  for (const req of bypass) {
    assert.equal(await run(req), null, 'bypasses ' + req.method + ' ' + req.url);
  }
  assert.deepEqual(fetched, [], 'no network/fallback for bypassed requests');

  // Intercepted: bare app-shell navigations network-first, then offline fallback.
  for (const path of ['/', '/index.html']) {
    fetched = []; matched = [];
    const res = await run(nav(path));
    assert.equal(fetched.length, 1, 'app-shell navigation hits the network first: ' + path);
    assert.deepEqual(matched, ['/offline.html'], 'falls back to the offline page: ' + path);
    assert.ok(res && res.ok, 'returns cached offline page: ' + path);
  }
});

test('install affordance shares an early-captured prompt and is hidden in standalone', () => {
  const bootstrap = fs.readFileSync(path.join(ROOT, 'src/pwa.js'), 'utf8');
  const install = fs.readFileSync(path.join(ROOT, 'src/pwa-install.js'), 'utf8');
  // beforeinstallprompt is captured once during bootstrap and shared, so a
  // surface mounted later (Settings) still has the native prompt.
  assert.match(bootstrap, /beforeinstallprompt/, 'bootstrap captures beforeinstallprompt');
  assert.match(bootstrap, /export const installPrompt/, 'shared prompt ref is exported');
  assert.match(bootstrap, /export const installed/, 'shared installed ref is exported');
  assert.match(bootstrap, /appinstalled[\s\S]*installPrompt\.value = null[\s\S]*installed\.value = true/, 'appinstalled clears prompt and marks installed');
  assert.match(install, /from '\.\/pwa\.js'/, 'install action reads the shared prompt');
  assert.match(install, /display-mode: standalone/, 'checks display-mode standalone');
  assert.match(install, /navigator\.standalone/, 'checks iOS navigator.standalone');
  assert.match(install, /const visible = computed\(\(\) => !installed\.value && !standaloneMode\.value\)/, 'visibility derived from installed and standalone');
  assert.match(install, /event\.prompt\(\)/, 'invokes the native prompt');
  assert.ok(install.includes('\u041e\u0442\u043a\u0440\u044b\u0442\u044c \u043a\u0430\u043a \u0432\u0435\u0431-\u043f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u0438\u0435'), 'iOS manual hint mentions Open as Web App toggle');
  assert.ok(!/iOS 17/i.test(install), 'no version guess in iOS copy');
  // Embedded in-app browsers (Telegram/VK/Instagram, iOS webviews) cannot run the OS
  // install flow, so guidance must tell the user to reopen in real Safari/Chrome first
  // and must never promise a system dialog from an unsupported context.
  assert.match(install, /function detectEmbedded|detectEmbedded\s*=/, 'detects embedded webviews');
  assert.ok(install.includes('\u041e\u0442\u043a\u0440\u044b\u0442\u044c \u0432 Safari'), 'embedded iOS hint tells user to open in Safari');
  assert.ok(install.includes('\u041e\u0442\u043a\u0440\u044b\u0442\u044c \u0432 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0435'), 'embedded Android hint tells user to open in browser');
  assert.ok(!/появится (систем|окно)|системное окно/i.test(install), 'never promises an OS dialog from unsupported contexts');
  // Embedded + non-embedded branches both exist per platform.
  assert.match(install, /embedded && platform\.value === 'ios'/, 'embedded iOS branch');
  assert.match(install, /embedded && platform\.value === 'android'/, 'embedded Android branch');
  // Android: after the in-app prompt Chrome may still show a launcher confirmation to
  // add the icon; guidance must tell the user to confirm it, or the icon never appears.
  const androidHints = install.split('\n').filter((l) => /platform\.value === 'android'/.test(l));
  assert.equal(androidHints.length, 2, 'both Android hints present');
  for (const line of androidHints) {
    assert.ok(/подтвержд|\u0434\u043e\u0431\u0430\u0432/i.test(line), 'Android hint mentions confirming the launcher prompt: ' + line.trim().slice(0, 60));
  }
  // Settings row is rendered for signed-in users (including Studio, shared SettingsPanel).
  const panel = fs.readFileSync(path.join(ROOT, 'src/SettingsPanel.vue'), 'utf8');
  assert.match(panel, /PwaInstall[^>]*variant="row"/, 'settings panel renders the install row');
  const comp = fs.readFileSync(path.join(ROOT, 'src/PwaInstall.vue'), 'utf8');
  assert.match(comp, /data-install="row"/, 'row variant markup exists');
  assert.match(comp, /useInstall\(\)/, 'shares install logic');
  assert.ok(!/horizontal/.test(comp), 'unused horizontal prop is gone');
  // Guest navigation entry remains.
  const nav = fs.readFileSync(path.join(ROOT, 'src/AppNavigation.vue'), 'utf8');
  assert.match(nav, /<PwaInstall v-if="guest"/, 'guest navigation still shows the install entry');
});
