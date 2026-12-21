'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const { startServer, client, tempDir } = require('./helpers');
const connect = require('../server/storage');
const { open } = require('../server/database');
const { createCache, publicQuery } = require('../server/cache');
const { forward } = require('../server/media');
const { PassThrough } = require('node:stream');

function isolated(t) {
  const dir = tempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 4 }));
  return dir;
}
test('legacy import: preflight, interrupted transaction, corruption, repeat, vault and indexes', async (t) => {
  const dir = isolated(t);
  const write = (name, value) => fs.writeFileSync(path.join(dir, name), value);
  write('vault.key', 'synthetic');
  write('users.json', '{"1":{"id":"1","nickname":"before"}}');
  write('progress.json', '{');
  await assert.rejects(connect(dir), /Invalid JSON/);
  write('progress.json', '{"1":{"23":{"at":5,"aid":3,"t":15,"d":900}}}');
  let storage = await connect(dir);
  assert.equal(storage.read('users.json')['1'].nickname, 'before');
  assert.equal((await storage.history('1', 'get', null, '?eid=23')).items[0].t, 15);
  await storage.close();
  write('users.json', '{}');
  storage = await connect(dir);
  assert.equal(storage.read('users.json')['1'].nickname, 'before');
  await storage.close();
  assert.equal(fs.readFileSync(path.join(dir, 'vault.key'), 'utf8'), 'synthetic');
  const { db } = open(dir);
  try {
    assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode, 'wal');
    for (const filter of ['id=?', 'aid=? ORDER BY at DESC', 'at>? ORDER BY at DESC']) {
      const plan = db
        .prepare('EXPLAIN QUERY PLAN SELECT data FROM watch_progress WHERE owner=? AND ' + filter)
        .get('1', 3);
      assert.match(plan.detail, /SEARCH.*(INDEX|PRIMARY KEY)/);
    }
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  } finally {
    db.close();
  }
});
test('simultaneous writes, limits, stale device after deletion, restart', async (t) => {
  const dir = isolated(t);
  let db = await connect(dir);
  try {
    const stamp = Date.now() - 5000;
    const save = (arg) => db.history('1', 'save', arg);
    const cursor = (await db.history('1', 'view')).now;
    await Promise.all(
      Array.from({ length: 65 }, (_, i) => save([{ eid: i + 1, aid: i + 1, t: 18, d: 99, cat: stamp }])),
    );
    const a = await db.history('1', 'view', null, '?since=' + cursor);
    const b = await db.history('1', 'view', null, '?since=' + a.now);
    assert.equal(new Set([...a.history, ...b.history].map((h) => h.eid)).size, 65);
    const page = await db.history('1', 'get', null, '?since=' + cursor + '&limit=20');
    assert.equal(page.items.length, 20);
    const next = await db.history('1', 'get', null, '?since=' + page.now + '&limit=20');
    assert.equal(next.items.length, 20);
    assert.ok(next.items.every((x) => x.at > page.now));
    await db.history('1', 'forget', { aids: [2], all: false });
    await save([{ eid: 2, aid: 2, t: 1, d: 99, cat: stamp }]);
    await db.close();
    db = await connect(dir);
    assert.equal((await db.history('1', 'get', null, '?eid=2')).items.length, 0);
    assert.equal((await db.history('2', 'get')).items.length, 0);
  } finally {
    await db.close();
  }
});
test('guest cache coalesces twenty requests, persists after exit, admin diagnostics private', async (t) => {
  const dir = isolated(t);
  let s = await startServer({ DATA_DIR: dir });
  try {
    const c = client(s.base);
    const results = await Promise.all(Array.from({ length: 20 }, () => c.get('/shiki/animes/1')));
    assert.ok(results.every((r) => r.json.id === 1));
    assert.equal(s.upstream.state.requests.length, 1);
    assert.equal((await c.get('/admin/metrics')).status, 401);
    await c.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' } });
    assert.ok((await c.get('/admin/metrics')).json.cache.shared > 0);
    const response = await c.get('/sw.js');
    assert.equal(response.status, 200);
    assert.equal(
      (await c.get('/sw.js', { headers: { 'If-None-Match': response.headers.get('etag') } })).status,
      304,
    );
  } finally {
    await s.stop();
  }
  assert.equal(s.child.exitCode, 0);
  const db = open(dir);
  try {
    assert.equal(db.sql('SELECT count(*) n FROM cache.entries').get().n, 1);
  } finally {
    db.db.close();
  }
});
test('only allowlisted single GraphQL selections can be shared', () => {
  assert.ok(publicQuery({ query: '{ animes(ids:"1",limit:1){id poster{mainUrl}} }' }));
  for (const query of [
    '{animes{id userRate{score}}}',
    '{animes{id} currentUser{id}}',
    '{animes{x:userRate{id}}}',
    'mutation { animes{id} }',
    '{animes{...X}} fragment X on Anime {userRate{id}}',
  ]) {
    assert.equal(publicQuery({ query }), false);
  }
});
test('stale cache survives refresh outage and requests can retry after errors', async (t) => {
  const db = await connect(isolated(t));
  try {
    const c = createCache(db);
    const value = await c.load('one', 1, () => Response.json({ id: 1 }));
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal((await c.load('one', 1, () => Response.error())).text, value.text);
    await Promise.allSettled([...c.tasks()]);
    await assert.rejects(
      c.load('two', 100, () => {
        throw Error('offline');
      }),
    );
    assert.equal((await c.load('two', 100, () => Response.json([2]))).status, 200);
  } finally {
    await db.close();
  }
});
async function listen(t, handler) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return 'http://127.0.0.1:' + server.address().port;
}
test('media: 206 byte range, streaming and cancellation on client disconnect', async (t) => {
  let onAbort;
  const aborted = new Promise((resolve) => {
    onAbort = resolve;
  });
  const base = await listen(t, (req, res) => {
    if (req.url === '/long') {
      res.on('close', onAbort);
      res.write('start');
      return;
    }
    assert.equal(req.headers.range, 'bytes=2-4');
    res.writeHead(206, { 'Content-Range': 'bytes 2-4/10' });
    res.end('234');
  });
  const proxy = await listen(t, (req, res) => {
    forward(new URL(req.url, base), { Range: 'bytes=2-4' }, res, fetch, null, new PassThrough()).catch(() =>
      res.destroy(),
    );
  });
  const r = await fetch(proxy);
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('content-range'), 'bytes 2-4/10');
  assert.equal(await r.text(), '234');
  const stream = await fetch(proxy + '/long');
  await stream.body.cancel();
  await Promise.race([
    aborted,
    new Promise((_, reject) => setTimeout(() => reject(Error('not aborted')), 2000).unref()),
  ]);
});
test('Shikimori transient status retries reads but not writes', async (t) => {
  let calls = 0;
  const base = await listen(t, (req, res) => {
    calls++;
    res.writeHead(calls === 1 ? 429 : calls === 2 ? 503 : 200, {
      'Retry-After': '0',
      'Content-Type': 'application/json',
    });
    res.end('{"id":1}');
  });
  const s = await startServer({ SHIKIMORI_ORIGIN: base });
  try {
    assert.equal((await client(s.base).get('/shiki/animes/1')).status, 200);
    assert.equal(calls, 3);
  } finally {
    await s.stop();
  }
});
test('OAuth refresh is shared and persists, non-idempotent 429 is returned once', async (t) => {
  const dir = isolated(t);
  const users = {
    1: { id: '1', token: { access_token: 'expired', refresh_token: 'synthetic', created_at: 1, expires_in: 1 } },
  };
  const sessions = { fake: { uid: '1', at: Date.now(), seen: Date.now() } };
  for (const [name, value] of Object.entries({ users, sessions }))
    fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(value));
  let refresh = 0,
    writes = 0;
  const base = await listen(t, (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/oauth/token') {
      refresh++;
      res.end(
        JSON.stringify({
          access_token: 'fresh',
          created_at: Date.now() / 1000,
          expires_in: 3600,
          refresh_token: 'synthetic',
        }),
      );
      return;
    }
    if (req.method === 'POST') {
      writes++;
      res.writeHead(429);
      res.end('{}');
      return;
    }
    res.end(JSON.stringify({ ok: req.headers.authorization === 'Bearer fresh' }));
  });
  const s = await startServer({ DATA_DIR: dir, SHIKIMORI_ORIGIN: base });
  try {
    const c = client(s.base);
    c.jar.set('yoru_v3_s', 'fake');
    const responses = await Promise.all([c.get('/shiki/users/whoami'), c.get('/shiki/users/whoami')]);
    assert.ok(responses.every((x) => x.json.ok));
    assert.equal(refresh, 1);
    assert.equal((await c.post('/shiki/user_rates', {})).status, 429);
    assert.equal(writes, 1);
  } finally {
    await s.stop();
  }
  const storage = await connect(dir);
  try {
    assert.equal(storage.read('users.json')['1'].token.access_token, 'fresh');
  } finally {
    await storage.close();
  }
});
test('migration and shutdown preserve counters and admin sessions', async (t) => {
  const dir = isolated(t);
  fs.writeFileSync(path.join(dir, 'users.json'), '{"1":{"id":"1","traffic":{"total":3}}}');
  fs.writeFileSync(path.join(dir, 'admin.json'), '{"sessions":{"sample":{"at":5}}}');
  let storage = await connect(dir);
  storage.read('users.json')['1'].traffic.total += 40;
  storage.traffic.add('1');
  await storage.close();
  storage = await connect(dir);
  try {
    assert.equal(storage.read('users.json')['1'].traffic.total, 43);
    assert.equal(storage.read('admin.json').sessions.sample.at, 5);
  } finally {
    await storage.close();
  }
});
test('provider timeout aborts local delayed response', async (t) => {
  const base = await listen(t, (_req, res) => setTimeout(() => res.end('late'), 400).unref());
  const m = require('../server/monitor').monitor();
  await assert.rejects(m.provider('mock')(base, { signal: AbortSignal.timeout(35) }), { name: 'TimeoutError' });
  assert.equal(m.snapshot().providers.mock.timeouts, 1);
});
