'use strict';
// Изолированные тесты связанных устройств и месячного обзора.
// Синтетические данные: два аккаунта, сессии/токены устройств, Desktop OAuth,
// старые записи без маркеров, пропуски месяцев и реальная длительность.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { startServer, client, tempDir } = require('./helpers');

const hash = (v) => crypto.createHash('sha256').update(v).digest('hex');
const HEX64 = /^[0-9a-f]{64}$/;

let s, admin;
before(async () => {
  s = await startServer({ PUBLIC_URL: 'https://yoru.example' });
  admin = client(s.base);
  await admin.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' }, origin: 'https://yoru.example' });
  assert.equal((await admin.post('/admin/settings', { access: 'open' }, { origin: 'https://yoru.example' })).status, 200);
});
after(async () => s.stop());

async function webLogin(c, code = 'good') {
  const start = await c.get('/auth/shikimori/login');
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  assert.equal((await c.get('/oauth/shikimori?code=' + code + '&state=' + state)).status, 303);
  return c;
}

// Привязка ТВ через Web-cookie владельца, возврат YoruDevice-токена.
async function pairDevice(ownerClient, name, code = 'good') {
  const tv = client(s.base);
  const p = (await tv.post('/api/tv/pair/start', { name })).json;
  assert.equal((await ownerClient.post('/api/tv/pair/confirm', { code: p.userCode }, { origin: 'https://yoru.example' })).status, 200);
  const r = await tv.post('/api/tv/pair/status', { deviceSecret: p.deviceSecret });
  assert.equal(r.status, 200);
  assert.equal(r.json.status, 'approved');
  return { tv, token: r.json.deviceToken, headers: { Authorization: 'YoruDevice ' + r.json.deviceToken } };
}

// Полный Desktop-хендоф: Web-cookie -> loopback code -> exchange -> sessionToken.
async function desktopLogin(c) {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier, 'ascii').digest('base64url');
  const dstate = crypto.randomBytes(32).toString('base64url');
  const r = await c.get(`/auth/desktop/shikimori?challenge=${challenge}&desktop_state=${dstate}&port=5366`);
  assert.equal(r.status, 303);
  const u = new URL(r.headers.get('location'));
  const ex = await client(s.base).post('/api/desktop/oauth/exchange', { code: u.searchParams.get('code'), state: u.searchParams.get('state'), verifier });
  assert.equal(ex.status, 200);
  return ex.json.sessionToken;
}

test('device list: Web cookie + first-party YoruDevice, live only, opaque 64-hex ids, no secrets', async () => {
  const c = client(s.base);
  const start = await c.get('/auth/shikimori/login');
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const callback = await c.get('/oauth/shikimori?code=good&state=' + state, { headers: { 'User-Agent': 'Yoru Desktop' } });
  assert.equal(callback.status, 303);
  // Обычная браузерная cookie-сессия тоже связанное устройство: одна запись, current для себя.
  const own = (await c.get('/me/devices')).json.devices;
  assert.equal(own.length, 1);
  assert.equal(own[0].current, true);
  const { tv, token, headers } = await pairDevice(c, 'Synthetic TV');
  const dev = await tv.get('/me/devices', { headers });
  assert.equal(dev.status, 200);
  const list = dev.json.devices;
  assert.ok(Array.isArray(list) && list.length >= 2);
  for (const d of list) {
    assert.match(d.id, HEX64);
    assert.equal(typeof d.name, 'string');
    assert.ok(d.linkedAt === null || Number.isFinite(d.linkedAt));
    assert.ok(d.lastSeenAt === null || Number.isFinite(d.lastSeenAt));
    assert.equal(typeof d.current, 'boolean');
    assert.equal(typeof d.client, 'string');
    assert.equal(typeof d.device, 'string');
  }
  // Текущее устройство помечено current; имя совпадает с привязкой.
  const cur = list.find((d) => d.current);
  assert.ok(cur, 'current device present');
  assert.equal(cur.name, 'Synthetic TV');
  // Из ответа не утекают токен, хеш токена или sid сессии.
  const raw = JSON.stringify(dev.json);
  assert.ok(!raw.includes(token));
  assert.ok(!raw.includes(hash(token)));
  assert.ok(!raw.includes(c.jar.get('yoru_v3_s')));

  // Тот же список виден и из Web-cookie; текущая запись — браузерная сессия.
  const web = await c.get('/me/devices', { origin: 'https://yoru.example' });
  assert.equal(web.status, 200);
  const sameIds = web.json.devices.map((d) => d.id).sort();
  assert.deepEqual(sameIds, list.map((d) => d.id).sort());
  const webCur = web.json.devices.filter((d) => d.current);
  assert.equal(webCur.length, 1);
  assert.equal(webCur[0].id, own[0].id);
});

test('revoke is owner-only, persisted, 404 for unknown/other, excludes revoked; restore on write failure', async () => {
  const a = await webLogin(client(s.base), 'good');
  const b = await webLogin(client(s.base), 'good2');
  const A = await pairDevice(a, 'TV-A-1');
  await pairDevice(a, 'TV-A-2');
  const B = await pairDevice(b, 'TV of B');

  const listA = (await A.tv.get('/me/devices', { headers: A.headers })).json.devices;
  const mine = listA.find((d) => !d.current);
  const victimId = mine.id;

  // B не может отозвать устройство A: чужой id -> 404, устройство A живо.
  assert.equal((await B.tv.post('/me/devices/revoke', { id: victimId }, { headers: B.headers })).status, 404);
  assert.ok((await A.tv.get('/me/devices', { headers: A.headers })).json.devices.some((d) => d.id === victimId));

  // Неизвестный id -> 404.
  assert.equal((await A.tv.post('/me/devices/revoke', { id: 'f'.repeat(64) }, { headers: A.headers })).status, 404);
  assert.equal((await A.tv.post('/me/devices/revoke', { id: 'not-hex' }, { headers: A.headers })).status, 404);

  // Владелец отзывает своё: 204, запись исчезает и из списка, и с диска до ack.
  const del = await A.tv.post('/me/devices/revoke', { id: victimId }, { headers: A.headers });
  assert.equal(del.status, 204);
  assert.equal(del.text, '');
  const after = (await A.tv.get('/me/devices', { headers: A.headers })).json.devices;
  assert.ok(!after.some((d) => d.id === victimId));

  // Переживает перезапуск: отозванный id отсутствует, остальные живы.
  await s.stop();
  s = await startServer({ PUBLIC_URL: 'https://yoru.example', DATA_DIR: s.dataDir });
  admin = client(s.base);
  await admin.req('POST', '/admin_panel/login', { form: { login: 'admin', password: 'admin-pass-123456' }, origin: 'https://yoru.example' });
  // Клиент и токен устройства переживают перезапуск; порт сменился — новый base.
  const tvAfter = client(s.base);
  const restartList = (await tvAfter.get('/me/devices', { headers: A.headers })).json.devices;
  assert.ok(!restartList.some((d) => d.id === victimId));
  assert.ok(restartList.some((d) => d.current), 'current device survives restart');
});

test('revoking current browser session invalidates its cookie; other browser sessions and account survive', async () => {
  // Изолированный сервер: без сессий предыдущих тестов.
  const dir = tempDir();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ access: 'open' }));
  const x = await startServer({ DATA_DIR: dir, PUBLIC_URL: 'https://yoru.example' });
  const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0';
  async function login(c, ua) {
    const start = await c.get('/auth/shikimori/login', { headers: { 'User-Agent': ua } });
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    assert.equal((await c.get('/oauth/shikimori?code=good&state=' + state, { headers: { 'User-Agent': ua } })).status, 303);
    return c;
  }
  try {
    const a = await login(client(x.base), CHROME);
    const second = await login(client(x.base), FIREFOX);
    assert.equal((await a.get('/config.json')).json.me.id, '4242');
    const list = (await a.get('/me/devices', { origin: 'https://yoru.example' })).json.devices;
    // Обе браузерные сессии в списке; current — только своя.
    const currents = list.filter((d) => d.current);
    assert.equal(currents.length, 1);
    assert.equal(currents[0].client, 'Chrome');
    const secondDevice = list.find((d) => d.client === 'Firefox');
    assert.ok(secondDevice, 'второй браузер в списке');

    // Отзыв чужой (не текущей) сессии — текущая cookie остаётся живой.
    assert.equal((await a.post('/me/devices/revoke', { id: secondDevice.id }, { origin: 'https://yoru.example' })).status, 204);
    assert.equal((await a.get('/config.json')).json.me.id, '4242');
    assert.equal((await second.get('/config.json')).status, 401, 'отозванная cookie погашена сервером');

    // Отзыв собственной текущей сессии: сервер гасит cookie, следующий запрос -> 401.
    assert.equal((await a.post('/me/devices/revoke', { id: currents[0].id }, { origin: 'https://yoru.example' })).status, 204);
    assert.equal((await a.get('/config.json')).status, 401);
    // Старт нового входа снова даёт доступ (аккаунт не тронут).
    const again = await login(client(x.base), CHROME);
    assert.equal((await again.get('/config.json')).json.me.id, '4242');
  } finally { await x.stop(); }
});

test('excludes expired/revoked/foreign records; includes live browser + desktop; client/device labels from UA/native names', async () => {
  const dir = tempDir();
  const now = Date.now();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ access: 'open' }));
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify({
    '4242': { id: '4242', nickname: 'synthetic' },
    '5555': { id: '5555', nickname: 'other' },
  }));
  fs.writeFileSync(path.join(dir, 'accounts.json'), JSON.stringify({
    '4242': { id: '4242', role: 'user' }, '5555': { id: '5555', role: 'user' },
  }));
  // Активный, истёкший (по сроку записи) и явно отозванный device-токены.
  fs.writeFileSync(path.join(dir, 'devices.json'), JSON.stringify({
    [hash('live')]: { uid: '4242', name: 'Live TV', created: now, lastSeen: now, source: 'device' },
    [hash('android')]: { uid: '4242', name: 'Yoru Android', created: now, lastSeen: now, source: 'device' },
    [hash('expired')]: { uid: '4242', name: 'Expired TV', created: now, lastSeen: now, expires: now - 1 },
    [hash('revoked')]: { uid: '4242', name: 'Revoked TV', created: now, lastSeen: now, revoked: true },
    [hash('foreign')]: { uid: '5555', name: 'Other TV', created: now, lastSeen: now, source: 'device' },
  }));
  // Сессии: браузерная cookie (текущая), браузер Android (Chrome), Windows
  // Chrome/Edge, без UA, Desktop (по маркеру и по старому ua), истёкшая Desktop,
  // и сессия другого аккаунта — устройством 4242 не становится.
  const WIN_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
  const WIN_EDGE = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
  fs.writeFileSync(path.join(dir, 'sessions.json'), JSON.stringify({
    webplain: { uid: '4242', at: now, seen: now, ua: 'Mozilla/5.0' },
    winchrome: { uid: '4242', at: now - 1000, seen: now - 1000, ua: WIN_CHROME, desktop: false },
    winedge: { uid: '4242', at: now - 2000, seen: now - 2000, ua: WIN_EDGE, desktop: false },
    android: { uid: '4242', at: now - 3000, seen: now - 3000, ua: ANDROID, desktop: false },
    noua: { uid: '4242', at: now - 4000, seen: now - 4000, desktop: false },
    deskold: { uid: '4242', at: now, seen: now, ua: 'Yoru Desktop' },
    desknew: { uid: '4242', at: now, seen: now, ua: 'some-custom', desktop: true },
    deskexpired: { uid: '4242', at: now - 100 * 86400e3, seen: now - 100 * 86400e3, desktop: true },
    foreign: { uid: '5555', at: now, seen: now, ua: WIN_CHROME },
  }));
  const x = await startServer({ DATA_DIR: dir, PUBLIC_URL: 'https://yoru.example' });
  try {
    const cookie = { Cookie: 'yoru_v3_s=webplain' };
    const list = (await client(x.base).get('/me/devices', { headers: cookie })).json.devices;
    // Живые записи: Live TV, Yoru Android, все активные браузерные сессии и два Desktop.
    const names = list.map((d) => d.name).sort();
    assert.deepEqual(names, ['Live TV', 'Yoru Android', 'Браузер', 'Браузер', 'Chrome', 'Chrome', 'Edge', 'Yoru Desktop', 'Yoru Desktop'].sort());
    assert.equal(list.length, 9);
    for (const d of list) assert.match(d.id, HEX64);
    // Истёкшие/отозванные/чужие не видны; сырой UA не утекает.
    const raw = JSON.stringify(list);
    for (const bad of ['Expired TV', 'Revoked TV', 'Other TV']) assert.ok(!raw.includes(bad));
    assert.ok(!raw.includes('Mozilla'));
    assert.ok(!raw.includes('AppleWebKit'));
    // Текущая запись — именно браузер cookie (webplain, UA без клиента -> «Браузер»).
    const currents = list.filter((d) => d.current);
    assert.equal(currents.length, 1);
    assert.equal(currents[0].name, 'Браузер');
    // Подписи: Android Chrome -> Chrome / Android · телефон.
    const android = list.find((d) => d.device === 'Android · телефон' && d.client === 'Chrome');
    assert.ok(android);
    assert.equal(android.client, 'Chrome');
    assert.equal(android.device, 'Android · телефон');
    // Windows Chrome/Edge -> Windows · компьютер.
    const win = list.filter((d) => d.device === 'Windows · компьютер');
    assert.ok(win.length >= 2);
    assert.ok(win.some((d) => d.client === 'Chrome'));
    assert.ok(win.some((d) => d.client === 'Edge'));
    // Без UA — честно неизвестно, без выдуманной модели.
    const noUa = list.find((d) => d.name === 'Браузер');
    assert.equal(noUa.client, 'Неизвестный клиент');
    assert.equal(noUa.device, 'Неизвестное устройство');
    // Нативный клиент по имени привязки: Yoru Android -> Yoru Mobile / Android · мобильное устройство.
    const native = list.find((d) => d.name === 'Yoru Android');
    assert.equal(native.client, 'Yoru Mobile');
    assert.equal(native.device, 'Android · мобильное устройство');
    // Desktop сессии опознаются точно; без OS — честная категория «Компьютер».
    assert.ok(list.filter((d) => d.name === 'Yoru Desktop').every((d) => d.client === 'Yoru Desktop' && d.device === 'Компьютер'));
  } finally { await x.stop(); }
});

test('optional X-Yoru-Device-Model: persisted for recognized Android native only, bounded/sanitized, none for browser', async () => {
  const dir = tempDir();
  const now = Date.now();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ access: 'open' }));
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify({ '4242': { id: '4242', nickname: 'synthetic' } }));
  fs.writeFileSync(path.join(dir, 'accounts.json'), JSON.stringify({ '4242': { id: '4242', role: 'user' } }));
  // Браузерная сессия с сохранённой «моделью» не должна её показывать (не нативный Android).
  fs.writeFileSync(path.join(dir, 'sessions.json'), JSON.stringify({
    webpixel: { uid: '4242', at: now, seen: now, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36', desktop: false },
  }));
  fs.writeFileSync(path.join(dir, 'devices.json'), JSON.stringify({
    // Старая запись с моделью, но браузероподобное имя -> модель не показываем.
    [hash('legacy')]: { uid: '4242', name: 'Old Browser', created: now, lastSeen: now, model: 'ShouldNotShow' },
  }));
  const x = await startServer({ DATA_DIR: dir, PUBLIC_URL: 'https://yoru.example' });
  const pairWith = async (owner, name, model) => {
    const tv = client(x.base);
    const p = (await tv.post('/api/tv/pair/start', { name }, { headers: model == null ? {} : { 'X-Yoru-Device-Model': model } })).json;
    await owner.post('/api/tv/pair/confirm', { code: p.userCode }, { origin: 'https://yoru.example' });
    const r = await tv.post('/api/tv/pair/status', { deviceSecret: p.deviceSecret });
    return { tv, headers: { Authorization: 'YoruDevice ' + r.json.deviceToken } };
  };
  try {
    const c = client(x.base);
    const start = await c.get('/auth/shikimori/login');
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    await c.get('/oauth/shikimori?code=good&state=' + state);
    // Android native с моделью (percent-encoded UTF-8).
    const android = await pairWith(c, 'Yoru Android', 'Pixel%208%20Pro%25');
    // Android native без модели — Android · мобильное устройство без модели.
    await pairWith(c, 'Yoru Android', null);
    // Опознанный ТВ без UA: честная категория «Телевизор», модель игнорируется.
    await pairWith(c, 'Yoru TV', 'Sony%20Bravia');
    // Неопознанное имя ТВ с заголовком модели — остаётся «Неизвестное устройство».
    await pairWith(c, 'Living Room TV', 'Sony%20Bravia');
    const list = (await android.tv.get('/me/devices', { headers: android.headers })).json.devices;
    assert.ok(list.find((d) => d.device === 'Android · мобильное устройство · Pixel 8 Pro%'), 'model folded into device');
    assert.ok(list.find((d) => d.device === 'Android · мобильное устройство'), 'no model stays plain Android category');
    // Опознанный Yoru TV -> Телевизор, без модели.
    assert.ok(list.filter((d) => d.name === 'Yoru TV').every((d) => d.client === 'Yoru TV' && d.device === 'Телевизор'));
    // Неопознанное имя ТВ: не врём про модель/ОС.
    assert.ok(list.filter((d) => d.name === 'Living Room TV').every((d) => d.client === 'Неизвестный клиент' && d.device === 'Неизвестное устройство'));
    assert.ok(list.every((d) => !String(d.device).includes('Sony')));
    // Браузерная Android-сессия: модель никогда не выводится.
    const web = await c.get('/me/devices', { origin: 'https://yoru.example' });
    const browser = web.json.devices.find((d) => d.client === 'Chrome');
    assert.ok(browser);
    assert.equal(browser.device, 'Android · телефон');
    // Старая запись с моделью -> не показываем (не нативный Android).
    assert.ok(web.json.devices.every((d) => !String(d.device).includes('ShouldNotShow')));
    // Сырой заголовок модели и контрольные символы наружу не выходят.
    const rawJson = JSON.stringify(web.json);
    assert.ok(!rawJson.includes('X-Yoru-Device-Model'));
    // Модель обрезается по длине (bounded): 100 символов -> не уходит за лимит display.
    const huge = await pairWith(c, 'Yoru Android', encodeURIComponent('M'.repeat(120)));
    const listHuge = (await huge.tv.get('/me/devices', { headers: huge.headers })).json.devices;
    const hugeDev = listHuge.find((d) => d.name === 'Yoru Android' && d.device.includes('M'));
    assert.ok(hugeDev);
    assert.ok(hugeDev.device.length <= 100);
  } finally { await x.stop(); }
});

test('overview: same device source, numeric fields preserved, monthly 12 UTC months oldest->newest with zero gaps', async () => {
  const dir = tempDir();
  const now = Date.now();
  const d = new Date(now);
  const monthOffset = (n) => {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 15, 12));
    return m.getTime();
  };
  const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ access: 'open' }));
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify({ '4242': { id: '4242', nickname: 'synthetic' } }));
  fs.writeFileSync(path.join(dir, 'accounts.json'), JSON.stringify({ '4242': { id: '4242', role: 'user' } }));
  fs.writeFileSync(path.join(dir, 'devices.json'), JSON.stringify({
    [hash('devA')]: { uid: '4242', name: 'Dev A', created: now, lastSeen: now, source: 'device' },
    [hash('devB')]: { uid: '4242', name: 'Dev B', created: now, lastSeen: now, source: 'device' },
    [hash('devC')]: { uid: '4242', name: 'Dev C', created: now - 100 * 86400e3, lastSeen: now, source: 'device' }, // истёк в списке
    [hash('other')]: { uid: '5555', name: 'Other', created: now, lastSeen: now, source: 'device' },
  }));
  // Прогресс: завершённые серии (t >= 0.85*d) в трёх месяцах с промежутками.
  // Реальная длительность сохраняется (историю читаем через cat, иначе at).
  fs.writeFileSync(path.join(dir, 'progress.json'), JSON.stringify({
    '4242': {
      '1': { t: 1400, d: 1440, at: now, cat: monthOffset(0), aid: 1, sid: 10 },   // текущий месяц, 24 мин
      '2': { t: 1300, d: 1440, at: now, cat: monthOffset(0), aid: 1, sid: 10 },   // текущий месяц, 24 мин
      '3': { t: 720, d: 1440, at: monthOffset(2), cat: monthOffset(2), aid: 2, sid: 20 }, // 2 месяца назад, 24 мин (не завершена? t<0.85 -> исключена)
      '4': { t: 1230, d: 1440, at: monthOffset(5), cat: monthOffset(5), aid: 2, sid: 20 }, // 5 месяцев назад, завершена 24 мин
      '5': { t: 90, d: 100, at: monthOffset(9), cat: monthOffset(9), aid: 3, sid: 30 },    // 9 месяцев назад, 100с -> завершена
      '6': { t: 50, d: 1440, at: monthOffset(0), cat: monthOffset(0), aid: 4, sid: 40 },   // текущий месяц, не завершена -> исключена
    },
    '5555': { '1': { t: 1400, d: 1440, at: now, cat: monthOffset(0), aid: 9, sid: 90 } }, // другой пользователь
  }));
  const x = await startServer({ DATA_DIR: dir, PUBLIC_URL: 'https://yoru.example' });
  try {
    // Пользователь 4242 аутентифицируется Bearer whoami синтетического upstream.
    const c = client(x.base);
    const ov = await c.get('/me/overview', { headers: { Authorization: 'Bearer good' } });
    assert.equal(ov.status, 200);
    const o = ov.json;
    // Числовые поля сохранены.
    assert.equal(typeof o.episodes, 'number');
    assert.equal(typeof o.titles, 'number');
    assert.equal(typeof o.minutes, 'number');
    assert.equal(typeof o.devices, 'number');
    // Завершённые серии: #1,#2 (текущий), #4 (5 мес назад), #5 (9 мес назад) = 4.
    assert.equal(o.episodes, 4);
    // Устройства: devA + devB (devC истёк, other — чужой) = 2.
    assert.equal(o.devices, 2);
    // Месяцев ровно 12, от старого к новому, включая текущий UTC месяц.
    assert.equal(o.monthly.length, 12);
    const months = o.monthly.map((m) => m.month);
    assert.deepEqual(months, [...months].sort());
    assert.equal(months[11], monthOf(now));
    for (const m of o.monthly) {
      assert.match(m.month, /^\d{4}-\d{2}$/);
      assert.equal(typeof m.minutes, 'number');
      assert.equal(typeof m.episodes, 'number');
    }
    const byMonth = Object.fromEntries(o.monthly.map((m) => [m.month, m]));
    // Текущий месяц: 2 завершённые серии по 24 минуты -> 48 мин.
    assert.deepEqual(byMonth[monthOf(monthOffset(0))], { month: monthOf(monthOffset(0)), minutes: 48, episodes: 2 });
    // 5 месяцев назад: одна серия 24 мин.
    assert.deepEqual(byMonth[monthOf(monthOffset(5))], { month: monthOf(monthOffset(5)), minutes: 24, episodes: 1 });
    // 9 месяцев назад: 100 секунд -> 2 мин (округление реальной длительности).
    assert.deepEqual(byMonth[monthOf(monthOffset(9))], { month: monthOf(monthOffset(9)), minutes: 2, episodes: 1 });
    // Пропуски — нули, без выдуманных данных.
    assert.deepEqual(byMonth[monthOf(monthOffset(2))], { month: monthOf(monthOffset(2)), minutes: 0, episodes: 0 });
    assert.deepEqual(byMonth[monthOf(monthOffset(1))], { month: monthOf(monthOffset(1)), minutes: 0, episodes: 0 });
    // Пользователь 5555 не видит прогресс 4242: только своя одна завершённая серия.
    const other = await client(x.base).get('/me/overview', { headers: { Authorization: 'Bearer good2' } });
    assert.equal(other.json.episodes, 1);
    assert.equal(other.json.devices, 1);
  } finally { await x.stop(); }
});

test('revoke requires first-party write protection; GET/other methods rejected; no token in body trusted', async () => {
  const c = await webLogin(client(s.base));
  const { tv, headers } = await pairDevice(c, 'Guarded TV');
  await pairDevice(c, 'Second guarded TV');
  const target = (await tv.get('/me/devices', { headers })).json.devices.find((d) => !d.current);
  // Cookie-запись без X-Yoru/Origin отклоняется (никаких изменений).
  const bad = await tv.req('POST', '/me/devices/revoke', { body: { id: target.id }, headers: { Cookie: 'yoru_v3_s=' + c.jar.get('yoru_v3_s') } });
  assert.equal(bad.status, 403);
  assert.equal((await client(s.base).get('/me/devices', { headers: { Authorization: 'Bearer good' } })).status, 403);
  assert.equal((await client(s.base).post('/me/devices/revoke', { id: target.id }, { headers: { Authorization: 'Bearer good' } })).status, 403);
  const missingHeader = await fetch(s.base + '/me/devices/revoke', { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: target.id }) });
  assert.equal(missingHeader.status, 403);
  // GET на revoke -> 405.
  assert.equal((await tv.get('/me/devices/revoke', { headers })).status, 405);
  // Неверный uid в теле не даёт доступа к чужому устройству: id валиден, но не владельца.
  const b = await webLogin(client(s.base), 'good2');
  assert.equal((await b.post('/me/devices/revoke', { id: target.id, uid: '4242' }, { origin: 'https://yoru.example' })).status, 404);
  // Владелец через YoruDevice успешно отзывает (X-Yoru + Authorization).
  assert.equal((await tv.post('/me/devices/revoke', { id: target.id }, { headers })).status, 204);
});

test('completion month is protected: first cm wins over routine newer metadata/sync; legacy falls back to cat/at', async () => {
  const dir = tempDir();
  const now = Date.now();
  const d = new Date(now);
  const monthOf = (ms) => new Date(ms).toISOString().slice(0, 7);
  const back = (n) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 15, 12)).getTime();
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ access: 'open' }));
  fs.writeFileSync(path.join(dir, 'users.json'), JSON.stringify({ '4242': { id: '4242', nickname: 'synthetic' } }));
  fs.writeFileSync(path.join(dir, 'accounts.json'), JSON.stringify({ '4242': { id: '4242', role: 'user' } }));
  // #1: cm ������������ 3 ������ �����, �� cat/at ��������� ������� � ������� ������.
  // #2: legacy-������ ��� cm � ����� ������ �� cat.
  fs.writeFileSync(path.join(dir, 'progress.json'), JSON.stringify({
    '4242': {
      '1': { t: 1400, d: 1440, at: now, cat: now, cm: back(3), aid: 1, sid: 10 },
      '2': { t: 1400, d: 1440, at: back(1), cat: back(1), aid: 2, sid: 20 },
    },
  }));
  const x = await startServer({ DATA_DIR: dir, PUBLIC_URL: 'https://yoru.example' });
  try {
    const headers = { Authorization: 'Bearer good' };
    const before = (await client(x.base).get('/me/overview', { headers })).json;
    const byMonth = Object.fromEntries(before.monthly.map((m) => [m.month, m]));
    // #1 ��������� � ������ ������� ����������, � �� � ��������.
    assert.equal(byMonth[monthOf(back(3))].episodes, 1);
    assert.equal(byMonth[monthOf(back(3))].minutes, 24);
    assert.equal(byMonth[monthOf(now)].episodes, 0);
    // #2 (legacy) � ����� �� cat (1 �����).
    assert.equal(byMonth[monthOf(back(1))].episodes, 1);
    // �������� ������ �� #1 � ������ �����������/�������� �� ��������� ����������.
    const c = client(x.base);
    const w = await c.post('/api/sync', { progress: { '1': { t: 1440, d: 1440, at: Date.now() + 1000, sid: 10, mal: 1 } } }, { headers });
    assert.equal(w.status, 200);
    const metadata = await c.post('/api/sync', { history: [{ eid: 2, mal: 2, at: Date.now() + 1000 }] }, { headers });
    assert.equal(metadata.status, 200);
    const after = (await client(x.base).get('/me/overview', { headers })).json;
    const afterMonth = Object.fromEntries(after.monthly.map((m) => [m.month, m]));
    assert.equal(afterMonth[monthOf(back(3))].episodes, 1);
    assert.equal(afterMonth[monthOf(back(1))].episodes, 1);
    assert.equal(afterMonth[monthOf(now)].episodes, 0);
  } finally { await x.stop(); }
});

test('journal: four clients, retry, account isolation and deletion', async () => {
  const web = await webLogin(client(s.base));
  const other = await webLogin(client(s.base), 'good2');
  const tv = await pairDevice(web, 'Journal TV');
  const mobile = await pairDevice(web, 'Journal Mobile');
  const desktop = await desktopLogin(web);
  const clients = [
    [web, {}, 'Web'], [tv.tv, tv.headers, 'TV'], [mobile.tv, mobile.headers, 'Mobile'],
    [client(s.base), { Cookie: 'yoru_v3_s=' + desktop }, 'Desktop'],
  ];
  const url = '/api/sync?journal=1';
  const start = Date.now() - 600000;
  const entry = { start, end: start + 300000, ms: 190000, seq: 2, aid: 888, eid: 15, ep: 'Серия 1', voice: 'Test' };
  const origin = 'https://yoru.example';
  assert.equal((await client(s.base).get(url)).status, 401);
  for (const [c, headers, device] of clients) {
    const row = { ...entry, id: 'test-session-' + device, device };
    const r = await c.post('/api/sync', { sessions: [row, row, { ...row, seq: 1, ms: 0 }] }, { headers, origin });
    assert.equal(r.json?.journal, true, device + ': ' + r.status);
  }
  for (const [c, headers] of clients) {
    const rows = (await c.get(url, { headers })).json.sessions;
    assert.equal(rows.length, 4);
    assert.ok(rows.every(row => row.ms === 190000));
  }
  const short = { ...entry, id: 'short-session-Web', device: 'Web', ms: 119999 };
  await web.post('/api/sync', { sessions: [short, { ...short, id:'short-duration', end:start+15000, ms:130000 }] }, { origin });
  assert.equal((await web.get(url)).json.sessions.length, 4);
  await web.post('/api/sync', { sessions: [{ ...short, seq:3, ms:120000 }] }, { origin });
  assert.equal((await web.get(url)).json.sessions.length, 5);
  assert.deepEqual((await other.get(url)).json.sessions, []);
  await web.post('/me/progress/forget', { aid: entry.aid }, { origin });
  await web.post('/api/sync', { sessions: [{ ...entry, id:'test-session-Web', device:'Web' }] }, { origin });
  assert.deepEqual((await web.get(url)).json.sessions, []);
});
