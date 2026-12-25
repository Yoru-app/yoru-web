'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { initial, transition } = require('../server/stackflow');
const filters = { size: 25, min: 0, max: 10, from: 1990, to: 2030, genres: [], kind: [], status: [] };
const act = (s, action, data = {}) => transition(s, { rev: s.rev, action, ...data }, 100);
const start = (s, deck) => act(s, 'start', { filters, deck });
const pick = (s, choice) => act(s, 'pick', { choice });

test('Only a fully reviewed stack can be committed, and stale browser actions are rejected', () => {
  const s = start(initial(), [1, 2]);
  assert.equal(act(s, 'apply'), null);
  assert.equal(pick(s, 'unknown'), null);
  const a = pick(s, 'completed');
  assert.equal(act(a, 'pick', { rev: s.rev, choice: 'skip' }), null);
  assert.equal(act(a, 'apply'), null);
  const review = pick(a, 'planned');
  assert.deepEqual(review.picks, ['completed', 'planned']);
  assert.deepEqual(act(review, 'undo').picks, ['completed']);
  const sending = act(review, 'apply');
  assert.equal(act(sending, 'undo'), null);
  assert.equal(act(sending, 'resume'), null);
  assert.equal(act(sending, 'apply'), null);
  assert.ok(transition(sending, { rev: sending.rev, action: 'resume' }, 60100));
});

test('Interrupted sync resumes at checkpoint and excludes previous cards, including skips', () => {
  const s = pick(pick(start(initial(), [10, 11]), 'watching'), 'skip');
  const paused = act(act(act(s, 'apply'), 'advance'), 'pause');
  assert.equal(paused.cursor, 1);
  assert.equal(act(paused, 'advance'), null);
  const done = act(act(paused, 'resume'), 'advance');
  assert.equal(done.batches, 1);
  assert.equal(start(done, [10]), null);
  assert.equal(start(done, [11]), null);
  const reset = act(done, 'reset');
  assert.equal(start(reset, [10]), null);
  assert.deepEqual(start(reset, [11]).deck, [11]);
});

test('Invalid decks cannot replace a saved stack', () => {
  for (const deck of [[], [0], [1,1], ['2'], Array.from({length:26}, (_,i) => i+1)])
    assert.equal(start(initial(), deck), null);
  assert.equal(start(start(initial(), [1]), [2]), null);
});

test('The same user resumes after restart, other users have isolated decks', async () => {
  const { startServer, client, tempDir } = require('./helpers');
  const DATA_DIR = tempDir();
  let server = await startServer({ DATA_DIR });
  const path = '/me/stackflow';
  async function login(code) {
    const c = client(server.base);
    const start = await c.get('/auth/shikimori/login');
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    assert.equal((await c.get('/oauth/shikimori?code=' + code + '&state=' + state)).status, 303);
    return c;
  }
  try {
    const a = await login('good');
    assert.equal((await a.post(path, { action: 'start', rev: 0, filters, deck: [11,12] })).status, 200);
    const b = await login('good');
    assert.deepEqual((await b.get(path)).json.deck, [11,12]);
    const decision = { action: 'pick', rev: 1, choice: 'favorite' };
    assert.equal((await a.post(path, decision)).status, 200);
    assert.equal((await b.post(path, decision)).status, 409);
    await server.stop();
    server = await startServer({ DATA_DIR });
    assert.deepEqual((await (await login('good')).get(path)).json.picks, ['favorite']);
    assert.deepEqual((await (await login('good2')).get(path)).json.deck, []);
  } finally { await server.stop(); }
});
