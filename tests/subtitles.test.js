const test = require('node:test');
const assert = require('node:assert/strict');
const { subtitles, toVtt } = require('../server/subtitles');

const ass = [
  '[Events]', 'Format: Layer, Start, End, Style, Text',
  'Dialogue: 0,0:00:00.00,0:00:02.30,Default,Привет',
  'Dialogue: 0,0:00:03.00,0:00:05.00,Signs,ВХОД',
].join('\n');

function request(mode) {
  const req = { method: 'GET', headers: { 'x-yoru': '1' }, user: { id: 1 } };
  const url = new URL('http://localhost/episode-subtitles?eid=42&mal=2&mode=' + mode);
  return subtitles(req, null, url, {
    site: 'https://example.test', agent: 'Yoru',
    send: (_, status, text) => ({ status, text }),
  });
}

test('forced tracks never fall back to normal dialogue', () => {
  assert.match(toVtt(ass), /Привет/);
  assert.doesNotMatch(toVtt(ass, true), /Привет/);
  assert.match(toVtt(ass, true), /ВХОД/);
  assert.equal(toVtt('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello', true), '');
});

test('another translation of the same episode can supply signs without a key', async t => {
  t.mock.method(global, 'fetch', async url => {
    if (url.pathname === '/api/episodes/42') return Response.json({ data: {
      id: 42, translations: [{ id: 1, typeLang: 'ru', typeKind: 'sub' }],
    } });
    if (url.pathname === '/api/translations/embed/1') return Response.json({ data: { subtitlesUrl: '/track.ass' } });
    if (url.pathname === '/track.ass') return new Response(ass);
    throw Error('unexpected URL');
  });
  assert.match((await request('full')).text, /Привет/);
  const forced = await request('forced');
  assert.match(forced.text, /ВХОД/);
  assert.doesNotMatch(forced.text, /Привет/);
});

test('missing tracks stop at Anime365', async t => {
  const fetch = t.mock.method(global, 'fetch', async () => Response.json({ data: { id: 42, translations: [] } }));
  assert.equal((await request('full')).status, 404);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(fetch.mock.calls[0].arguments[0].pathname, '/api/episodes/42');
});
