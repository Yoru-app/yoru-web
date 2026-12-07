'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const account = require('../server/account');
const { startServer, client } = require('./helpers');

const random = () => crypto.randomBytes(32).toString('base64url');
const challengeOf = (v) => crypto.createHash('sha256').update(v, 'ascii').digest('base64url');
const cbPath = (port) => `http://127.0.0.1:${port}/yoru/oauth/callback`;

// Separate grant store with the same strict one-time + expiry + PKCE semantics as Mobile.
test('desktop grant store is separate, single-use, PKCE-bound and bounded', () => {
  let now = 1000;
  const codes = new account.DesktopOAuthCodes({ now: () => now, max: 2 });
  const mobile = new account.MobileOAuthCodes({ now: () => now });
  const verifier = random(), state = random(), challenge = challengeOf(verifier);
  const code = codes.issue('4242', challenge, state);
  // A Desktop code is not redeemable by the Mobile store (different stores) and vice versa.
  assert.equal(mobile.consume(code, verifier, state), null);
  assert.equal(codes.consume(code, random(), state), null);
  assert.equal(codes.consume(code, verifier, random()), null);
  assert.equal(codes.consume(code, verifier, state), '4242');
  assert.equal(codes.consume(code, verifier, state), null);
  const mcode = mobile.issue('4242', challenge, state);
  assert.equal(codes.consume(mcode, verifier, state), null);
  assert.equal(mobile.consume(mcode, verifier, state), '4242');
  const expired = codes.issue('4242', challenge, state); now += 60000;
  assert.equal(codes.consume(expired, verifier, state), null);
  assert.equal(codes.issue('4242', challenge + '=', state), null);
  assert.equal(codes.issue('4242', challenge, state + '='), null);
  codes.issue('4242', challenge, state); codes.issue('5555', challenge, state);
  assert.equal(codes.issue('4242', challenge, state), null);
});

let s, admin;
before(async () => {
  s = await startServer({ PUBLIC_URL: 'https://yoru.example' });
  admin = client(s.base);
  await admin.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' }, origin: 'https://yoru.example' });
  assert.equal((await admin.post('/admin/settings', { access: 'open' }, { origin: 'https://yoru.example' })).status, 200);
});
after(async () => s.stop());

// Full Web login cookie via the fixed provider callback (synthetic upstream).
async function webLogin(c) {
  const start = await c.get('/auth/shikimori/login');
  assert.equal(start.status, 302);
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const cb = await c.get('/oauth/shikimori?code=good&state=' + state);
  assert.equal(cb.status, 303);
  return c;
}

function assertLoopback(r, port) {
  assert.equal(r.status, 303);
  const u = new URL(r.headers.get('location'));
  assert.equal(u.origin, `http://127.0.0.1:${port}`);
  assert.equal(u.pathname, '/yoru/oauth/callback');
  assert.deepEqual([...u.searchParams.keys()].sort(), ['code', 'state']);
  assert.equal(u.searchParams.getAll('code').length, 1);
  assert.equal(u.searchParams.getAll('state').length, 1);
  assert.ok(!u.hash);
  return { code: u.searchParams.get('code'), state: u.searchParams.get('state') };
}

test('already logged-in browser hands off without contacting the provider', async () => {
  const c = await webLogin(client(s.base));
  // Confirm the Web cookie is a live session before measuring provider traffic.
  assert.equal((await c.get('/config.json')).json.me.id, '4242');
  const before = s.upstream.state.requests.length;
  const verifier = random(), dstate = random(), port = 5366;
  const r = await c.get(`/auth/desktop/shikimori?challenge=${challengeOf(verifier)}&desktop_state=${dstate}&port=${port}`);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(s.upstream.state.requests.length, before, 'provider must not be contacted');
  const { code, state } = assertLoopback(r, port);
  assert.equal(state, dstate);

  const app = client(s.base);
  const ex = await app.post('/api/desktop/oauth/exchange', { code, state, verifier });
  assert.equal(s.upstream.state.requests.length, before, 'exchange must not contact provider');
  assert.equal(ex.status, 200);
  assert.equal(ex.headers.get('cache-control'), 'no-store');
  assert.match(ex.json.sessionToken, /^[0-9a-f]{64}$/);
  // Both the Web cookie and the Desktop session resolve to the same account, independently.
  assert.equal((await c.get('/config.json')).json.me.id, '4242');
  const desktop = client(s.base);
  assert.equal((await desktop.get('/config.json', { headers: { Cookie: 'yoru_v3_s=' + ex.json.sessionToken } })).json.me.id, '4242');
});

test('cold browser follows Shikimori, sets Web cookie and both sessions verify same account', async () => {
  const c = client(s.base);
  const verifier = random(), dstate = random(), port = 62001;
  const r = await c.get(`/auth/desktop/shikimori?challenge=${challengeOf(verifier)}&desktop_state=${dstate}&port=${port}`);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.match(r.headers.get('set-cookie'), /yoru_v3_oauth=.*HttpOnly/);
  const auth = new URL(r.headers.get('location'));
  assert.equal(auth.origin + auth.pathname, 'https://shikimori.io/oauth/authorize'.replace('https://shikimori.io', new URL(s.upstream.base).origin));
  assert.equal(auth.searchParams.get('redirect_uri'), 'https://yoru.example/oauth/shikimori');
  const oauthState = auth.searchParams.get('state');

  const cb = await c.get('/oauth/shikimori?code=good&state=' + oauthState);
  const { code, state } = assertLoopback(cb, port);
  assert.equal(state, dstate);
  assert.match(cb.headers.get('set-cookie'), /yoru_v3_s=[0-9a-f]+;.*HttpOnly/);
  // The Web browser is now signed in and its session is independent of the Desktop grant.
  assert.equal((await client(s.base).get('/config.json', { headers: { Cookie: c.jar.get('yoru_v3_s') && ('yoru_v3_s=' + c.jar.get('yoru_v3_s')) } })).json.me.id, '4242');

  const ex = await client(s.base).post('/api/desktop/oauth/exchange', { code, state, verifier });
  assert.equal(ex.status, 200);
  assert.match(ex.json.sessionToken, /^[0-9a-f]{64}$/);
  const desktop = await client(s.base).get('/config.json', { headers: { Cookie: 'yoru_v3_s=' + ex.json.sessionToken } });
  assert.equal(desktop.json.me.id, '4242');
  assert.equal(desktop.json.me.id, (await c.get('/config.json')).json.me.id);
});

test('wrong verifier, state, replay, unknown code and cancel are blocked', async () => {
  const c = await webLogin(client(s.base));
  const verifier = random(), dstate = random(), port = 50000;
  const r = await c.get(`/auth/desktop/shikimori?challenge=${challengeOf(verifier)}&desktop_state=${dstate}&port=${port}`);
  const { code, state } = assertLoopback(r, port);
  const app = client(s.base);
  assert.equal((await app.post('/api/desktop/oauth/exchange', { code, state, verifier: random() })).status, 400);
  assert.equal((await app.post('/api/desktop/oauth/exchange', { code, state: random(), verifier })).status, 400);
  // Correct proof consumes once.
  assert.equal((await app.post('/api/desktop/oauth/exchange', { code, state, verifier })).status, 200);
  assert.equal((await app.post('/api/desktop/oauth/exchange', { code, state, verifier })).status, 400);
  // Concurrent redemption of a single code yields exactly one winner.
  const r2 = await c.get(`/auth/desktop/shikimori?challenge=${challengeOf(verifier)}&desktop_state=${dstate}&port=${port}`);
  const proof = assertLoopback(r2, port); proof.verifier = verifier;
  const race = await Promise.all([app.post('/api/desktop/oauth/exchange', proof), app.post('/api/desktop/oauth/exchange', proof)]);
  assert.equal(race.filter((x) => x.status === 200).length, 1);
  assert.equal((await app.post('/api/desktop/oauth/exchange', { code: random(), state, verifier })).status, 400);
});

test('start validates exact query, canonical port, host/path and method', async () => {
  const c = client(s.base);
  const ch = challengeOf(random()), ds = random();
  // Exact key set only; no extra query, no fragments, no arbitrary host/path.
  for (const q of [
    '',
    `?challenge=${ch}&desktop_state=${ds}`,
    `?challenge=${ch}&desktop_state=${ds}&port=5366&next=/x`,
    `?challenge=${ch}&desktop_state=${ds}&port=5366&redirect=http://evil.invalid`,
    `?challenge=${ch}&desktop_state=${ds}&port=5366&host=evil.invalid`,
  ]) assert.equal((await c.get('/auth/desktop/shikimori' + q)).status, 400, q);
  // Non-canonical challenge/state (padding, wrong length).
  for (const ch2 of [ch + '=', random().slice(0, 42), 'x'.repeat(43), '']) {
    assert.equal((await c.get(`/auth/desktop/shikimori?challenge=${encodeURIComponent(ch2)}&desktop_state=${ds}&port=5366`)).status, 400, ch2);
  }
  // Canonical integer port in 1024..65535 only.
  for (const port of ['01024', '80', '1023', '65536', '99999', '5.366', '-1', 'abc', '']) {
    assert.equal((await c.get(`/auth/desktop/shikimori?challenge=${ch}&desktop_state=${ds}&port=${encodeURIComponent(port)}`)).status, 400, port);
  }
  for (const port of ['1024', '65535']) {
    assert.equal((await c.get(`/auth/desktop/shikimori?challenge=${ch}&desktop_state=${ds}&port=${port}`)).status, 302, port);
  }
  assert.equal((await c.post('/auth/desktop/shikimori', {})).status, 405);
});

test('exchange is strict JSON, POST-only, no-store, no-referrer and rate limited', async () => {
  const c = client(s.base);
  assert.equal((await c.post('/auth/desktop/shikimori', {})).status, 405);
  const get = await c.get('/api/desktop/oauth/exchange');
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('cache-control'), 'no-store');
  assert.equal(get.headers.get('referrer-policy'), 'no-referrer');
  for (const body of [null, [], {}, '{', { code: random(), state: random(), verifier: random(), extra: 1 }]) {
    const r = await c.post('/api/desktop/oauth/exchange', body);
    assert.equal(r.status, 400);
    assert.equal(r.headers.get('cache-control'), 'no-store');
  }
  assert.equal((await c.req('POST', '/api/desktop/oauth/exchange', { form: { code: random(), state: random(), verifier: random() } })).status, 415);
  // Rate limit on the separate Desktop limiter.
  let limited = false;
  for (let i = 0; i < 70; i++) {
    const r = await c.post('/api/desktop/oauth/exchange', { code: random(), state: random(), verifier: random() });
    if (r.status === 429) { limited = true; assert.equal(r.headers.get('cache-control'), 'no-store'); break; }
  }
  assert.ok(limited, 'exchange must be rate limited');
});

test('desktop start and exchange require configured HTTPS, local Web login still works', async () => {
  const insecure = await startServer();
  try {
    const c = client(insecure.base);
    assert.equal((await c.get('/auth/desktop/shikimori?challenge=' + challengeOf(random()) + '&desktop_state=' + random() + '&port=5366')).status, 400);
    assert.equal((await c.post('/api/desktop/oauth/exchange', {})).status, 400);
    // Preserve the existing local Web login on plain HTTP.
    assert.equal((await c.get('/auth/shikimori/login')).status, 302);
  } finally { await insecure.stop(); }
});

test('blocked account after code issue cannot redeem; Desktop logout leaves Web usable', async () => {
  // Own server so this test starts from a clean exchange rate bucket.
  const x = await startServer({ PUBLIC_URL: 'https://yoru.example' });
  try {
    const a = client(x.base);
    await a.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' }, origin: 'https://yoru.example' });
    await a.post('/admin/settings', { access: 'open' }, { origin: 'https://yoru.example' });
    const c = await webLogin(client(x.base));
    // Block after the code is issued, before redemption.
    let verifier = random(), dstate = random(), port = 5366;
    let r = await c.get(`/auth/desktop/shikimori?challenge=${challengeOf(verifier)}&desktop_state=${dstate}&port=${port}`);
    const proof = { ...assertLoopback(r, port), verifier };
    await a.post('/admin/user', { id: '4242', blocked: true }, { origin: 'https://yoru.example' });
    assert.equal((await client(x.base).post('/api/desktop/oauth/exchange', proof)).status, 403);
    await a.post('/admin/user', { id: '4242', blocked: false }, { origin: 'https://yoru.example' });
    // The consumed-then-denied code cannot be reused.
    assert.equal((await client(x.base).post('/api/desktop/oauth/exchange', proof)).status, 400);

    // Fresh code; sign in Desktop, then log the Desktop session out and keep the Web cookie alive.
    // (Blocking above revoked the earlier Web session, so establish a fresh one.)
    const web = await webLogin(client(x.base));
    verifier = random(); dstate = random();
    r = await web.get(`/auth/desktop/shikimori?challenge=${challengeOf(verifier)}&desktop_state=${dstate}&port=${port}`);
    const pc = assertLoopback(r, port);
    const ex = await client(x.base).post('/api/desktop/oauth/exchange', { ...pc, verifier });
    assert.equal(ex.status, 200);
    const desktop = client(x.base);
    desktop.jar.set('yoru_v3_s', ex.json.sessionToken);
    assert.equal((await desktop.get('/config.json')).json.me.id, '4242');
    assert.equal((await desktop.post('/logout', {}, { origin: 'https://yoru.example' })).status, 303);
    assert.equal((await desktop.get('/config.json')).status, 401);
    // The Web browser session is untouched.
    assert.equal((await web.get('/config.json')).json.me.id, '4242');
  } finally { await x.stop(); }
});

test('secrets never reach the logs', async () => {
  assert.ok(!s.log().includes('shiki-access'));
  assert.ok(!s.log().includes('shiki-refresh'));
});

test('grant issued from a browser cookie fails exchange after that source session logs out', async () => {
  const x = await startServer({ PUBLIC_URL: 'https://yoru.example' });
  try {
    const a = client(x.base);
    await a.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' }, origin: 'https://yoru.example' });
    await a.post('/admin/settings', { access: 'open' }, { origin: 'https://yoru.example' });
    const c = await webLogin(client(x.base));
    const verifier = random(), dstate = random(), port = 5366;
    const r = await c.get(`/auth/desktop/shikimori?challenge=${challengeOf(verifier)}&desktop_state=${dstate}&port=${port}`);
    const { code, state } = assertLoopback(r, port);
    // Log out the originating Web browser session before the Desktop redeems the grant.
    assert.equal((await c.post('/logout', {}, { origin: 'https://yoru.example' })).status, 303);
    assert.equal((await c.get('/config.json')).status, 401);
    // PKCE proof is correct, but the source session is gone: exchange must fail closed.
    const ex = await client(x.base).post('/api/desktop/oauth/exchange', { code, state, verifier });
    assert.equal(ex.status, 400);
    assert.equal(ex.json.sessionToken, undefined);
    assert.equal(ex.headers.get('cache-control'), 'no-store');
    // The consumed grant cannot be replayed either.
    assert.equal((await client(x.base).post('/api/desktop/oauth/exchange', { code, state, verifier })).status, 400);
  } finally { await x.stop(); }
});

test('cold-browser grant binds to its new Web session; clearing nonce keeps the browser signed in', async () => {
  const x = await startServer({ PUBLIC_URL: 'https://yoru.example' });
  try {
    const a = client(x.base);
    await a.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' }, origin: 'https://yoru.example' });
    await a.post('/admin/settings', { access: 'open' }, { origin: 'https://yoru.example' });
    const c = client(x.base);
    const verifier = random(), dstate = random(), port = 62002;
    const r = await c.get(`/auth/desktop/shikimori?challenge=${challengeOf(verifier)}&desktop_state=${dstate}&port=${port}`);
    const oauthState = new URL(r.headers.get('location')).searchParams.get('state');
    const cb = await c.get('/oauth/shikimori?code=good&state=' + oauthState);
    const { code, state } = assertLoopback(cb, port);
    // Cold success issues the Web session and clears only the OAuth nonce cookie.
    const setCookie = cb.headers.getSetCookie ? cb.headers.getSetCookie() : [cb.headers.get('set-cookie')];
    const joined = setCookie.join('\n');
    assert.match(joined, /yoru_v3_s=[0-9a-f]+;.*HttpOnly/);
    assert.match(joined, /yoru_v3_oauth=;\s*Path=\/;\s*Max-Age=0/);
    assert.ok(!c.jar.get('yoru_v3_oauth'), 'nonce cookie is cleared');
    // The browser is signed in and stays so.
    assert.equal((await c.get('/config.json')).json.me.id, '4242');
    // Redeeming while the source session is live succeeds.
    const ex = await client(x.base).post('/api/desktop/oauth/exchange', { code, state, verifier });
    assert.equal(ex.status, 200);
    assert.match(ex.json.sessionToken, /^[0-9a-f]{64}$/);
    assert.equal((await c.get('/config.json')).json.me.id, '4242');
  } finally { await x.stop(); }
});

