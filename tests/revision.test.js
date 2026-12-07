'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, client } = require('./helpers');
let s, admin;
before(async () => {
  s = await startServer(); admin = client(s.base);
  await admin.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' } });
  await admin.post('/admin/settings', { registration: 'open', access: 'open' });
});
after(async () => s.stop());
async function user(name) {
  const c = client(s.base);
  const start = await c.get('/auth/shikimori/login');
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const code = /other/.test(name) ? 'good2' : 'good';
  assert.equal((await c.get('/oauth/shikimori?code=' + code + '&state=' + state)).status, 303);
  return c;
}
async function pair(c) {
  const tv = client(s.base), p = (await tv.post('/api/tv/pair/start', { name: 'Synthetic TV' })).json;
  assert.equal((await c.post('/api/tv/pair/confirm', { code: p.userCode })).status, 200);
  const r = await tv.post('/api/tv/pair/status', { deviceSecret: p.deviceSecret });
  assert.equal(r.status, 200); return { tv, p, token: r.json.deviceToken };
}
test('guest metadata projects public fields and rejects unlisted paths and parameters', async () => {
  const c = client(s.base);
  const r = await c.get('/api/episodes/100');
  assert.deepEqual(r.json, { data: { id: 100, episodeFull: '1 серия' } });
  assert.equal((await c.get('/api/series/10')).json.data.title, 'S');
  assert.equal((await c.get('/shiki/animes/1')).json.name, 'Anime');
  for (const p of ['/api/series/10/private', '/api/episodes/100?access_token=synthetic', '/shiki/animes/1/private']) {
    assert.ok([400, 401, 403].includes((await c.get(p)).status), p);
  }
  assert.ok(s.upstream.state.requests.filter(x => x.path === '/api/episodes/100').every(x => !x.query.access_token && !x.authorization));
});
test('GET logout is read only; POST requires the full browser origin', async () => {
  const c = await user('logoutcase');
  await c.get('/logout'); assert.equal((await c.get('/me/account')).status, 200);
  assert.equal((await c.post('/logout', {}, { origin: 'https://other.invalid' })).status, 403);
  assert.equal((await c.post('/logout', {}, { origin: s.base.replace('http:', 'https:') })).status, 403);
  assert.equal((await c.post('/logout', {})).status, 303);
  assert.equal((await c.get('/me/account')).status, 401);
});
test('login and reset interpolate parameters without script termination', async () => {
  const c = client(s.base), value = encodeURIComponent('</script><custom-element>');
  for (const p of ['/login?next=' + value, '/reset?token=' + value]) assert.ok(!(await c.get(p)).text.includes('</script><custom-element>'));
});
test('TV peek is minimal and new secrets cannot be polled by GET', async () => {
  const tv = client(s.base), p = (await tv.post('/api/tv/pair/start', {})).json;
  const r = await tv.get('/api/tv/pair/peek?code=' + p.userCode);
  assert.equal(r.status, 200); assert.deepEqual(Object.keys(r.json.pair).sort(), ['expiresIn', 'status']);
  assert.equal((await tv.get('/api/tv/pair/status?deviceSecret=' + p.deviceSecret)).status, 405);
});
test('device token cannot approve or revoke another TV', async () => {
  const c = await user('deviceauth'), { tv, token } = await pair(c);
  const p = (await tv.post('/api/tv/pair/start', {})).json;
  for (const action of ['confirm', 'deny', 'revoke']) assert.equal((await tv.post('/api/tv/pair/' + action, { code: p.userCode }, { headers: { Authorization: 'YoruDevice ' + token } })).status, 403);
});
test('media grant belongs to the account and follows manifest segments', async () => {
  const c = await user('mediacase'), other = await user('mediaother');
  await admin.post('/admin/settings', { defaultVideo: 'proxy' });
  const embed = await c.get('/api/translations/embed/100');
  const url = embed.json.data.stream[0].urls[0], route = '/fwd?u=' + encodeURIComponent(url);
  assert.equal((await other.get(route)).status, 403);
  const manifest = await c.get(route); assert.equal(manifest.status, 200);
  const segment = manifest.text.split('\n').find(line => line.startsWith('/fwd?'));
  assert.equal((await c.get(segment)).status, 200);
  assert.equal((await other.get(segment)).status, 403);
});
test('TV expiry, denial, owner checks and repeat redemption use synthetic time', () => {
  const { TvPairings, TV_TTL } = require('../server/account');
  let now = 1000000; const t = new TvPairings({ now: () => now });
  let p = t.start(); t.claimByActivation(p.deviceSecret, 'alice');
  assert.equal(t.approveByCode(p.userCode, 'bob').error, 'not_owner');
  assert.equal(t.denyByCode(p.userCode, 'bob').error, 'not_owner');
  assert.equal(t.revokeByUserCode(p.userCode, 'bob'), false);
  assert.equal(t.poll(p.deviceSecret).status, 'pending');
  now += TV_TTL; assert.equal(t.poll(p.deviceSecret).status, 'expired');
  assert.equal(t.approveByCode(p.userCode, 'alice').error, 'expired');
  p = t.start(); t.denyByCode(p.userCode, 'alice'); assert.equal(t.poll(p.deviceSecret).status, 'denied');
  p = t.start(); t.approveByCode(p.userCode, 'alice'); assert.equal(t.poll(p.deviceSecret).status, 'approved');
  assert.equal(t.poll(p.deviceSecret).status, 'consumed');
  assert.equal(t.revokeByUserCode(p.userCode, 'alice'), false);
});
test('manual Web page requires login and only exposes TV code entry', async () => {
  assert.equal((await client(s.base).get('/tv/pair')).status, 303);
  const c = await user('manualweb'); const page = await c.get('/tv/pair');
  assert.equal(page.status, 200); assert.ok(!page.text.includes('/api/tv/activation/start'));
  assert.ok(page.text.includes('name="code"')); assert.equal((await c.get('/api/tv/activation/status')).status, 200);
});
test('expired device is rejected and explicit revocation survives restart', async () => {
  const { tempDir } = require('./helpers'), fs = require('fs'), path = require('path'), crypto = require('crypto');
  const dataDir = tempDir(), hash = v => crypto.createHash('sha256').update(v).digest('hex');
  fs.writeFileSync(path.join(dataDir, 'settings.json'), JSON.stringify({ access: 'open' }));
  fs.writeFileSync(path.join(dataDir, 'users.json'), JSON.stringify({ '777': { id: '777', nickname: 'Synthetic' } }));
  fs.writeFileSync(path.join(dataDir, 'devices.json'), JSON.stringify({ [hash('expired')]: { uid: '777', created: Date.now(), expires: Date.now() - 1 }, [hash('valid')]: { uid: '777', created: Date.now() } }));
  let x = await startServer({ DATA_DIR: dataDir });
  try {
    const c = client(x.base);
    assert.equal((await c.get('/api/sync', { headers: { Authorization: 'YoruDevice expired' } })).status, 401);
    assert.equal((await c.post('/api/tv/device/revoke', {}, { headers: { Authorization: 'YoruDevice valid' } })).status, 200);
    await x.stop(); x = await startServer({ DATA_DIR: dataDir });
    assert.equal((await client(x.base).get('/api/sync', { headers: { Authorization: 'YoruDevice valid' } })).status, 401);
  } finally { await x.stop(); }
});
test('OAuth state expires without a cleanup request', async () => {
  const fs = require('fs'), path = require('path'), { tempDir } = require('./helpers');
  const dir = tempDir(), clock = path.join(dir, 'clock.txt'); fs.writeFileSync(clock, '0');
  const x = await startServer({ YORU_TEST_CLOCK_FILE: clock, NODE_OPTIONS: '--require=' + path.join(__dirname, 'clock-fixture.cjs') });
  try {
    const a = client(x.base); await a.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' } });
    const legacy = client(x.base), start = await legacy.get('/auth/shikimori/login');
    fs.writeFileSync(clock, String(16 * 60000));
    assert.match((await legacy.get('/oauth/shikimori?code=good&state=' + new URL(start.headers.get('location')).searchParams.get('state'))).headers.get('location'), /stale/);
    assert.equal(x.upstream.state.requests.filter(r => r.path === '/oauth/token').length, 0);
  } finally { await x.stop(); }
});
test('guest requests never attach the shared provider token and QR uses configured HTTPS origin', async () => {
  const x = await startServer({ ANIME365_TOKEN: 'synthetic-shared', PUBLIC_URL: 'https://yoru.example:8443' });
  try {
    const c = client(x.base);
    assert.equal((await c.get('/api/series?myAnimeListId=1&fields=id,myAnimeListId,title,numberOfEpisodes')).status, 200);
    assert.equal((await c.get('/api/translations?feed=recent&limit=80')).status, 200);
    assert.ok(x.upstream.state.requests.every(r => !r.query.access_token && !r.authorization));
    const p = await c.post('/api/tv/pair/start', {}, { headers: { Host: 'untrusted.invalid' } });
    assert.equal(new URL(p.json.verificationUriComplete).origin, 'https://yoru.example:8443');
  } finally { await x.stop(); }
});