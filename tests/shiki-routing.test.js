const test = require('node:test');
const assert = require('node:assert/strict');
const { createRouting } = require('../server/shiki-routing');
const main = 'https://shikimori.io';
const mirror = 'https://shiki-mori.com';

test('route reads around an outage and retry primary after one minute', async () => {
  let time = 0;
  const calls = [];
  const route = createRouting(main, true, async url => {
    calls.push(url);
    return new Response('{}', { status: calls.length === 1 ? 503 : 200 });
  }, () => time);
  const path = '/api/animes?limit=1';
  await route.upstream(main + path);
  await route.upstream(main + path);
  time += 60001;
  await route.upstream(main + path);
  assert.deepEqual(calls, [main, mirror, mirror, main].map(base => base + path));
});

test('send OAuth code only once when primary is blocked', async () => {
  const posts = [];
  const route = createRouting(main, true, async (url, opts) => {
    if (opts.method === 'POST') posts.push(url);
    if (url.startsWith(main)) throw new Error('offline');
    return new Response('{}');
  });
  await route.upstream(main + '/oauth/token', { method: 'POST', headers: {}, body: '{}' });
  assert.deepEqual(posts, [mirror + '/oauth/token']);
});

test('do not replay writes or switch domains on auth and rate errors', async () => {
  for (const status of [401,403,429,502]) {
    let count = 0;
    const route = createRouting(main, true, async () => {
      count++;
      return new Response('{}', { status });
    });
    await route.upstream(main + '/api/user_rates', { method: status === 502 ? 'POST' : 'GET' });
    assert.equal(count, 1);
  }
  assert.equal(createRouting(main, false).mirror, null);
  assert.equal(createRouting('https://custom.example', true).mirror, null);
});
