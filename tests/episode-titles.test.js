const { test } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, client } = require('./helpers');

test('Russian episode names follow MAL premiere dates, split seasons and continuous numbering', async (t) => {
  const s = await startServer({ TMDB_API_KEY: 'synthetic-tmdb-key' });
  t.after(() => s.stop());
  const c = client(s.base);
  await c.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' } });
  await c.post('/admin/settings', { access: 'open' });
  const login = await c.get('/auth/shikimori/login');
  const state = new URL(login.headers.get('location')).searchParams.get('state');
  assert.equal((await c.get('/oauth/shikimori?code=good-code&state=' + state)).status, 303);
  const get = async (date, count) => {
    const r = await c.get('/episode-titles?mal=1&aired=' + date + '&count=' + count);
    assert.equal(r.status, 200);
    return r.json;
  };
  assert.deepEqual(await get('2025-01-02', 3), { 1: 'Возвращение', 3: 'Новый путь' });
  assert.deepEqual(await get('2025-04-01', 1), { 1: 'Новый путь' });
  assert.deepEqual(await get('2024-01-01', 2), { 1: 'Начало', 2: 'Возвращение' });
  assert.deepEqual(await get('2026-04-01', 1), {});
  const still = async (date, n) => (await c.get('/episode-still?mal=1&aired=' + date + '&episode=' + n)).json;
  assert.deepEqual(await still('2025-01-01', 1), {});
  assert.deepEqual(await still('2025-01-01', 2), { still: s.upstream.base + '/original/second.jpg' });
  assert.deepEqual(await still('2024-01-01', 3), { still: s.upstream.base + '/original/second.jpg' });
  assert.deepEqual(await still('2025-04-01', 1), { still: s.upstream.base + '/original/third.jpg' });
  const cards = await c.get('/episode-cards?mal=1&aired=2025-01-01&from=2&count=3');
  assert.deepEqual(cards.json, {
    2: { title: null, still: s.upstream.base + '/original/second.jpg' },
    3: { title: 'Новый путь', still: s.upstream.base + '/original/third.jpg' },
  });
});
