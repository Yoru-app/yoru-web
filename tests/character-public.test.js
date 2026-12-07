'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, client } = require('./helpers');
let s;
before(async () => { s = await startServer(); });
after(async () => s.stop());

test('guest character detail keeps the public shape (identity, portrait, linked animes/mangas) and drops private data', async () => {
  const c = client(s.base);
  const r = await c.get('/shiki/characters/1');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, {
    id: 1, name: 'Character', russian: 'Персонаж', altname: 'Alt Name', japanese: 'キャラ',
    description: '<b>desc</b>', description_html: '<b>desc</b>',
    image: { original: '/system/characters/original/1.jpg', preview: '/system/characters/preview/1.jpg' },
    animes: [{
      id: 1, name: 'Anime', russian: 'Аниме', kind: 'tv', status: 'released', score: '8.5',
      aired_on: '2020-01-01', description: 'desc', image: { original: '/system/animes/original/1.jpg' },
      role: 'Main', episodes: 12,
    }],
    mangas: [{ id: 5, name: 'Manga', russian: 'Манга', kind: 'manga', image: { original: '/system/mangas/original/5.jpg' } }],
  });
  // Freeze the public shape: no voice actors, threads or fav flags leak.
  for (const k of ['seyu', 'favoured', 'thread_id', 'topic_id']) assert.equal(r.json[k], undefined, k);
  assert.equal(r.json.animes[0].roles, undefined, 'per-anime role detail is trimmed to role');
  assert.ok(s.upstream.state.requests.some((x) => x.path === '/api/characters/1'));
});

test('guest character roles keep the nested character card and portrait while dropping people data', async () => {
  const c = client(s.base);
  const r = await c.get('/shiki/animes/1/roles');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, [
    {
      id: 10, roles: ['Main'], roles_en: ['Main'], roles_russian: ['Главный герой'],
      character: { id: 51, name: 'Char A', russian: 'Персонаж А', poster: { mainUrl: '/system/characters/original/51.jpg' }, image: { original: '/system/characters/original/51.jpg' } },
    },
    {
      id: 11, roles: ['Supporting'], roles_russian: ['Второстепенный'],
      character: { id: 52, name: 'Char B', russian: 'Персонаж Б', poster: { mainUrl: '/system/characters/original/52.jpg' }, image: { original: '/system/characters/original/52.jpg' } },
    },
  ]);
  // Nested character payload must be nontrivial (identity + portrait), and seyu must not leak.
  assert.equal(r.json[0].character.id, 51);
  assert.equal(r.json[0].character.poster.mainUrl, '/system/characters/original/51.jpg');
  assert.equal(r.json[0].character.seyu, undefined, 'voice actors are not public');
});

test('missing character and private or malformed lookups stay closed for guests', async () => {
  const c = client(s.base);
  assert.equal((await c.get('/shiki/characters/999')).status, 200);
  assert.equal((await c.get('/shiki/characters/999')).json, null);
  for (const p of ['/shiki/characters/0', '/shiki/characters/abc', '/shiki/characters/1/seyu', '/shiki/characters/1?access_token=synthetic']) {
    const r = await c.get(p);
    assert.ok([400, 401, 403].includes(r.status), p);
  }
});
