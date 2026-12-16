'use strict';
// Серверная часть «Продолжить»: позиция хранится по своему eid; at — курсор since,
// cat — время просмотра. Поздняя доставка старой серии и запоздалый откат того же
// eid по cat не перекрывают более свежую позицию; история не откатывается назад.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { startServer, client } = require('./helpers');

let s;
const auth = { Authorization: 'Bearer good' };
before(async () => {
  s = await startServer();
  const admin = client(s.base);
  await admin.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' } });
  assert.equal((await admin.post('/admin/settings', { access: 'open' })).status, 200);
});
after(async () => s.stop());

let pt;
before(async () => {
  pt = await import('file://' + path.resolve(__dirname, '..', 'public', 'js', 'progress-target.js').replace(/\\/g, '/'));
});

// Клиентское слияние истории по тем же правилам, что api365.mergeRemote.
function mergeHistory(local, incoming) {
  return pt.historyEntryBeats(local, incoming) ? incoming : local;
}

test('две серии одного тайтла хранятся раздельно, каждая со своим номером', async () => {
  const c = client(s.base);
  assert.equal((await c.post('/me/progress', { items: [{ eid: 9001, t: 1400, d: 1400, aid: 7, n: 1, ep: 'Серия 1', cat: 1000 }] }, { headers: auth })).status, 200);
  assert.equal((await c.post('/me/progress', { items: [{ eid: 9002, t: 300, d: 1400, aid: 7, n: 2, ep: 'Серия 2', cat: 2000 }] }, { headers: auth })).status, 200);
  const items = (await c.get('/me/progress?aid=7', { headers: auth })).json.items;
  const one = items.find((x) => x.eid === 9001), two = items.find((x) => x.eid === 9002);
  assert.equal(one.n, 1); assert.equal(one.ep, 'Серия 1'); assert.equal(one.cat, 1000);
  assert.equal(two.n, 2); assert.equal(two.ep, 'Серия 2'); assert.equal(two.t, 300); assert.equal(two.cat, 2000);
});

test('поздняя доставка A-серии (меньший cat) не перекрывает позицию B-серии', async () => {
  const c = client(s.base);
  // B: свежая серия 2 частичная (просмотр позже)
  await c.post('/me/progress', { items: [{ eid: 9002, t: 300, d: 1400, aid: 7, n: 2, ep: 'Серия 2', cat: 5000 }] }, { headers: auth });
  // A: запись серии 1 пришла на сервер позже, но просмотр был раньше (cat меньше)
  await new Promise((r) => setTimeout(r, 10));
  await c.post('/me/progress', { items: [{ eid: 9001, t: 1400, d: 1400, aid: 7, n: 1, ep: 'Серия 1', cat: 4000 }] }, { headers: auth });
  const items = (await c.get('/me/progress?aid=7', { headers: auth })).json.items;
  const two = items.find((x) => x.eid === 9002);
  // позиция серии 2 не тронута
  assert.equal(two.t, 300);
  // История «Продолжить» остаётся на серии 2 (cat 5000 > 4000)
  const history = items.reduce((acc, x) => mergeHistory(acc, { eid: x.eid, n: x.n, cat: x.cat, at: x.cat }), null);
  assert.equal(history.eid, 9002);
  assert.equal(history.n, 2);
});

test('запоздалый откат того же eid (меньший cat) не откатывает позицию', async () => {
  const c = client(s.base);
  // свежая позиция серии 3
  await c.post('/me/progress', { items: [{ eid: 9003, t: 800, d: 1400, aid: 7, n: 3, ep: 'Серия 3', cat: 9000 }] }, { headers: auth });
  // запоздалый откат той же серии 3 к началу с меньшим cat
  await c.post('/me/progress', { items: [{ eid: 9003, t: 20, d: 1400, aid: 7, n: 3, ep: 'Серия 3', cat: 8000 }] }, { headers: auth });
  const three = (await c.get('/me/progress?eid=9003', { headers: auth })).json.items[0];
  assert.equal(three.t, 800);
  assert.equal(three.cat, 9000);
});

test('осознанный свежий возврат на более раннюю серию (больший cat) побеждает', async () => {
  const c = client(s.base);
  // смотрели серию 1 заново только что — cat больше, чем у серии 2
  await c.post('/me/progress', { items: [{ eid: 9001, t: 600, d: 1400, aid: 7, n: 1, ep: 'Серия 1', cat: 12000 }] }, { headers: auth });
  const items = (await c.get('/me/progress?aid=7', { headers: auth })).json.items;
  const history = items.reduce((acc, x) => mergeHistory(acc, { eid: x.eid, n: x.n, cat: x.cat, at: x.cat }), null);
  assert.equal(history.eid, 9001);
});

test('поздняя запись старой серии не меняет метаданные своего eid на чужой', async () => {
  const c = client(s.base);
  const one = (await c.get('/me/progress?eid=9001', { headers: auth })).json.items[0];
  assert.equal(one.n, 1);
  assert.equal(one.aid, 7);
});
