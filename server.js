#!/usr/bin/env node
/*
 * Yoru — сервер. Каждый пользователь входит через свой Shikimori,
 * у каждого свой токен Anime365. Владелец (админ) решает, кому можно
 * грузить видео через сервер, и видит трафик. Вход администратора —
 * отдельный логин и пароль на /admin_panel.
 *
 *   /login, /logout                        вход и выход
 *   /auth/shikimori/login, /oauth/shikimori  OAuth Shikimori
 *   /api/*        → Anime365 API (с токеном пользователя)
 *   /fwd?u=       → видео и субтитры через сервер (по правам пользователя, со счётчиком трафика)
 *   /img?u=       → картинки
 *   /shiki/*      → Shikimori REST от имени пользователя, POST /shiki-gql → GraphQL
 *   /me/*         → личные настройки (токен Anime365)
 *   /me/progress  → позиции просмотра, общие для всех устройств (cookie или Bearer-токен Shikimori)
 *   /api/sync     → те же позиции в формате Yoru TV (Bearer-токен Shikimori)
 *   /admin_panel  → панель администратора (свой логин и пароль), /admin/* — её API
 *   /art?ids=     → баннеры, обложки и логотипы: AniList, Kitsu, TMDB
 *
 * Без зависимостей, Node.js 18+.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Readable, Transform } = require('stream');
const { subtitles } = require('./server/subtitles.js');
const account = require('./server/account.js');
const ogBanner = require('./server/og-banner.js');
const { createMetaService, previewText, bannerFacts } = require('./server/og-meta.js');

const env = process.env;
const PORT = Number(env.PORT || 5366);
const HOST = env.HOST || '127.0.0.1';
const SITE = (env.ANIME365_SITE || 'https://smotret-anime.org').replace(/\/+$/, '');
const SHARED_365 = (env.ANIME365_TOKEN || '').trim(); // необязательный общий токен
const SHIKI = (env.SHIKIMORI_ORIGIN || 'https://shikimori.io').replace(/\/+$/, '');
const { createRouting, authorizePage } = require('./server/shiki-routing.js');
const shikiRoute = createRouting(SHIKI, env.SHIKIMORI_MIRROR !== '0');
const shikiImages = createRouting(SHIKI, !!shikiRoute.mirror);
const ANILIST = env.ANILIST_URL || 'https://graphql.anilist.co';
const KITSU = (env.KITSU_URL || 'https://kitsu.app/api/edge').replace(/\/+$/, '');
const UA365 = env.ANIME365_UA || 'Yoru-WEB/2.8.2 (Anime365 web client)';
const ROOT = path.join(__dirname, 'public');
const BUILD_ROOT = env.YORU_BUILD_ROOT ? path.resolve(env.YORU_BUILD_ROOT) : path.join(__dirname, 'dist');
const DATA = path.resolve(env.DATA_DIR || path.join(__dirname, 'data'));
const PUBLIC_URL = (env.PUBLIC_URL || '').replace(/\/+$/, '');
// Папка данных должна существовать и быть доступной для записи — иначе сразу понятное сообщение в журнале
try {
  fs.mkdirSync(DATA, { recursive: true });
  fs.accessSync(DATA, fs.constants.W_OK);
} catch {
  console.error(`\n  [yoru] Нет прав на запись в ${DATA}.`);
  console.error('  Docker:    sudo chown -R 1000:1000 data && sudo docker compose up -d --build');
  console.error('  systemd:   sudo chown -R yoru:yoru /opt/yoru/data && sudo systemctl restart yoru\n');
}
// Администратор Yoru — отдельный логин и пароль, не связан ни с одним аккаунтом Shikimori
const ENV_ADMIN_LOGIN = (env.YORU_ADMIN_LOGIN || '').trim();
const ENV_ADMIN_PASSWORD = env.YORU_ADMIN_PASSWORD || '';
const ENV_TMDB = (env.TMDB_API_KEY || env.TMDB_TOKEN || '').trim();
const TMDB = (env.TMDB_URL || 'https://api.themoviedb.org/3').replace(/\/+$/, '');
const TMDB_IMG = (env.TMDB_IMG || 'https://image.tmdb.org/t/p').replace(/\/+$/, '');
const ARM = (env.ARM_URL || 'https://arm.haglund.dev/api/v2').replace(/\/+$/, '');
const ANIMEAPI = (env.ANIMEAPI_URL || 'https://animeapi.my.id').replace(/\/+$/, '');
const SESSION_DAYS = 90;
// UA хранится в сессии только для отображения и ограничен по длине. 384 байт —
// с запасом, чтобы реалистичный iPhone Safari / Windows Edge не обрезался до
// потери хвостового бренда (Safari/…, Edg/…). Сырой UA наружу не отдаётся.
const SESSION_UA_MAX = 384;

fs.mkdirSync(DATA, { recursive: true });

/* ------------------------------------------------------------------ данные */
function readJson(name, fallback) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8')); } catch { return fallback; }
}
const fixHint = () => `Папка ${DATA} недоступна для записи процессу (uid ${process.getuid ? process.getuid() : '?'}). `
  + 'В Docker: sudo chown -R 1000:1000 data && sudo docker compose restart yoru. Без Docker: sudo chown -R yoru:yoru /opt/yoru/data';
function writeJson(name, value) {
  const file = path.join(DATA, name);
  try {
    fs.writeFileSync(file + '.tmp', JSON.stringify(value, null, 1), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
  } catch (e) {
    if (e.code === 'EACCES' || e.code === 'EPERM' || e.code === 'EROFS') {
      console.error('[yoru] ' + fixHint());
      throw Object.assign(new Error('Сервер не может сохранить данные: нет прав на папку data. Администратору: ' + fixHint()), { code: 500 });
    }
    throw e;
  }
}
const saveLater = (() => {
  const timers = {};
  return (name, getter) => {
    clearTimeout(timers[name]);
    timers[name] = setTimeout(() => { try { writeJson(name, getter()); } catch (e) { console.error('[yoru] не сохранён', name + ':', e.message); } }, 800);
  };
})();

// Приложение Shikimori — одно на весь сервер, его регистрирует владелец
let app = (readJson('shikimori.json', {}) || {}).app || null;
if (env.SHIKIMORI_CLIENT_ID && env.SHIKIMORI_CLIENT_SECRET) {
  app = { client_id: env.SHIKIMORI_CLIENT_ID, client_secret: env.SHIKIMORI_CLIENT_SECRET, name: env.SHIKIMORI_APP_NAME || 'Yoru', fromEnv: true };
}
const saveApp = () => { if (!app || !app.fromEnv) writeJson('shikimori.json', { app }); };
const shikiUA = () => (app && app.name) || 'Yoru';

// Пользователи: { [shikimoriId]: { id, nickname, avatar, token, anime365, blocked, video, created, lastSeen, traffic } }
// Ключ владельца данных — стабильный нормализованный Shikimori ID из whoami.
const users = readJson('users.json', {});
const saveUsers = () => writeJson('users.json', users);
// Сессии: { [sid]: { uid, at, seen } }, uid — Shikimori ID.
const sessions = readJson('sessions.json', {});
const saveSessions = () => writeJson('sessions.json', sessions);
// Учётные записи (accounts.json), ключ — Shikimori ID: { id, nickname, role, created, blocked, anime365, claim }
// Единственный вход — Shikimori OAuth; отдельного пароля/логина Yoru нет.
const accounts = readJson('accounts.json', {});
const saveAccounts = () => writeJson('accounts.json', accounts);
// Провайдерские секреты шифруются AES-256-GCM. Ключ из YORU_VAULT_KEY или data/vault.key (600).
let vaultKey = null;
function vault() {
  if (!vaultKey) {
    try { vaultKey = account.loadVaultKey({ envKey: env.YORU_VAULT_KEY, keyFile: path.join(DATA, 'vault.key'), fs }); }
    catch (e) { console.error('[yoru] хранилище секретов: ' + e.message); }
  }
  return vaultKey;
}
// Токены телевизоров хранятся только в виде SHA-256. Секреты Shikimori/TMDB
// устройству не выдаются: оно работает через серверный прокси.
const devices = readJson('devices.json', {});
const saveDevices = () => writeJson('devices.json', devices);
// Реестр перехода данных при смене ключа: соответствие Shikimori ID → dataKey.
//   { sidData: { [sid]: { dataKey, accountId, at } } }
// Нужен, чтобы ранее привязанные Yoru-записи (ключ accountId) стали доступны
// по Shikimori ID без копирования файлов. Конфликт оставляет данные на месте.
const claims = (() => {
  const raw = readJson('claims.json', null);
  return { ...(raw || {}), sidData: raw?.sidData || {} };
})();
const saveClaims = () => writeJson('claims.json', claims);
const tvPairings = new account.TvPairings();
const tvPairStarts = new Map();
// Правила сервера
const appearance = require('./server/appearance.js');
const DEFAULT_SETTINGS = {
  access: 'open',          // 'invite' — только ники из списка; 'open' — любой аккаунт Shikimori
  allow: [],                 // ники (в нижнем регистре) или Shikimori id
  defaultVideo: 'direct',    // уровень видео для новых пользователей
  dailyCapMB: 3072,          // лимит видео через сервер на человека в день, 0 — без лимита
  tmdbKey: '',               // ключ TMDB для баннеров и логотипов «как на AniScroll»
};
const settings = { ...DEFAULT_SETTINGS, ...readJson('settings.json', {}) };
const saveSettings = () => writeJson('settings.json', settings);

// Перенос со старых версий
(() => {
  // 2.4: один вход Shikimori в shikimori.json → пользователь из списка доступа
  const old = readJson('shikimori.json', {});
  if (old && old.token && old.user && !users[old.user.id]) {
    users[old.user.id] = { id: String(old.user.id), nickname: old.user.nickname, avatar: old.user.avatar || '', token: old.token, anime365: '', video: 'proxy', created: Date.now(), lastSeen: 0, traffic: {} };
    writeJson('users.json', users);
    writeJson('shikimori.json', { app: old.app || app });
    console.log(`  Перенесён вход ${old.user.nickname} из прошлой версии.`);
  }
  // 2.5: администратор был пользователем Shikimori → теперь он просто в списке доступа
  let changed = false;
  for (const u of Object.values(users)) {
    if (!('admin' in u)) continue;
    const nick = String(u.nickname).toLowerCase();
    if (u.admin && !settings.allow.includes(nick)) settings.allow.push(nick);
    delete u.admin; changed = true;
  }
  if (changed) { writeJson('users.json', users); writeJson('settings.json', settings); }
})();

// Учётная запись администратора: из переменных окружения или созданная при первом запуске (data/admin.json)
const adminStore = readJson('admin.json', {});           // { login, salt, hash, sessions: { sid: { at, seen } } }
adminStore.sessions = adminStore.sessions || {};
const saveAdmin = () => saveLater('admin.json', () => adminStore);
const adminFromEnv = () => !!(ENV_ADMIN_LOGIN && ENV_ADMIN_PASSWORD);
const adminConfigured = () => adminFromEnv() || !!(adminStore.login && adminStore.hash);
// Код первого запуска: печатается в журнал, пока администратор не создан
let setupCode = adminConfigured() ? '' : crypto.randomBytes(4).toString('hex').toUpperCase();
const tmdbKey = () => ENV_TMDB || settings.tmdbKey || '';

/* ------------------------------------------------------------- утилиты HTTP */
const allowedHosts = new Set([new URL(SITE).host, 'smotret-anime.org', 'smotret-anime.ru', 'smotret-anime.online', 'smotret-anime.app', 'anime-365.ru', 'anime365.ru']);
const isShikiHost = (h) => /(^|\.)shikimori\.(io|one|me|org)$/i.test(h) || h === new URL(SHIKI).host || (shikiRoute.mirror && h === 'shiki-mori.com');
const isArtHost = (h) => /(^|\.)anilist\.co$/i.test(h) || /(^|\.)kitsu\.(app|io)$/i.test(h) || /(^|\.)tmdb\.org$/i.test(h) || h === new URL(TMDB_IMG).host;
const imgHostAllowed = (h) => h === 'img.shikiimg.com' || allowedHosts.has(h) || isShikiHost(h) || isArtHost(h);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };

function send(res, status, body, type = 'text/plain; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}
const sendJson = (res, status, obj) => send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8');
const redirect = (res, to, headers = {}) => { res.writeHead(303, { Location: to, 'Cache-Control': 'no-store', ...headers }); res.end(); };
const rememberHost = (u) => { try { allowedHosts.add(new URL(u).host); } catch { /* ignore */ } };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Абсолютный адрес для OG/Twitter: только из PUBLIC_URL, никогда из Host/Forwarded.
const ogBase = () => {
  if (!PUBLIC_URL) return '';
  try { const u = new URL(PUBLIC_URL); return u.origin + u.pathname.replace(/\/+$/, ''); } catch { return ''; }
};

function readBody(req, limit = 1 << 20) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}
const readJsonBody = async (req) => { try { return JSON.parse((await readBody(req)) || '{}'); } catch { return {}; } };
// Доверенные origin для cookie-записей: PUBLIC_URL (scheme+host+port) и, в отсутствие
// PUBLIC_URL (локальная разработка), сам Host запроса. Сравнение идёт по нормализованному origin.
function trustConfigOrigin(req) {
  if (PUBLIC_URL) { try { return new URL(PUBLIC_URL).origin; } catch { /* fallthrough */ } }
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = isHttps(req) ? 'https' : 'http';
  return host ? `${proto}://${host}` : '';
}
// Origin запроса, если он совпадает с доверенной конфигурацией (не по Host атакующего).
function originTrusted(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  let o; try { o = new URL(origin).origin; } catch { return false; }
  const trusted = trustConfigOrigin(req);
  if (!trusted) return false;
  if (o === trusted) return true;
  // допустим только явно настроенные дополнительные origin из YORU_TRUSTED_ORIGINS
  const extra = String(env.YORU_TRUSTED_ORIGINS || '').split(/[\s,]+/).filter(Boolean);
  for (const e of extra) { try { if (new URL(e).origin === o) return true; } catch { /* ignore */ } }
  return false;
}
// Запись (POST/PUT/PATCH/DELETE) с защитой от CSRF.
// req.authViaCookie — аутентификация по браузерной cookie: тогда обязательны X-Yoru И
// совпадающий Origin относительно доверенной конфигурации.
// Иначе (нативный Authorization: YoruDevice/Bearer) Origin не требуется — CSRF к cookie
// не применим, — но заголовок X-Yoru всё равно нужен для изменяющих запросов.
function sameOriginWrite(req) {
  if (req.headers['x-yoru'] !== '1') return false;
  if (req.authViaCookie || (!req.authViaDevice && !req.bearer)) return originTrusted(req);
  return /^YoruDevice\s+|^Bearer\s+/i.test(req.headers.authorization);
}
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const isHttps = (req) => PUBLIC_URL.startsWith('https://') || req.headers['x-forwarded-proto'] === 'https';
const cookie = (req, name, value, maxAge) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;
const clientIp = (req) => (req.headers['x-forwarded-for'] ? String(req.headers['x-forwarded-for']).split(',')[0].trim() : req.socket.remoteAddress);

/* ------------------------------------------------------------- сессии и права */
function currentUser(req) {
  const sid = cookies(req).yoru_v3_s;
  const s = sid && sessions[sid];
  if (!s) return null;
  // Закрываем старые Yoru-only cookie-сессии: ключ владельца обязан быть
  // стабильным Shikimori ID. Иначе сессия считается недействительной.
  if (!account.isShikimoriId(s.uid)) { delete sessions[sid]; saveSessions(); return null; }
  const u = users[s.uid];
  if (!u || u.blocked || Date.now() - (s.seen || s.at) > SESSION_DAYS * 86400e3) { delete sessions[sid]; saveSessions(); return null; }
  if (Date.now() - (s.seen || 0) > 60e3) { s.seen = Date.now(); u.lastSeen = Date.now(); saveSessions(); saveUsers(); }
  req.sid = sid;
  req.authViaCookie = true;
  return u;
}
// Сессии устройств (ТВ и нативные клиенты) хранятся по хешу токена.
// Срок проверяется при каждом использовании; отзыв удаляет запись.
function deviceValid(d, now = Date.now()) {
  if (!d || d.revoked) return false;
  const ttl = account.TV_DEVICE_TTL || SESSION_DAYS * 86400e3;
  if (d.expires && now >= d.expires) return false;
  if (now - (d.created || 0) >= ttl) return false;
  return true;
}
function revokeDevicesFor(ownerKey) {
  for (const p of tvPairings.byDevice.values()) if (p.ownerAccountId === String(ownerKey)) p.status = 'denied';
  let n = 0;
  for (const [hash, d] of Object.entries(devices)) {
    if (String(d.uid) === String(ownerKey)) { delete devices[hash]; n++; }
  }
  if (n) saveDevices();
  return n;
}

/* ---- связанные устройства владельца и ежемесячный обзор ----
 * Единый источник устройств для GET /me/devices и счётчика в /me/overview:
 * активные (не истёкшие, не отозванные) device-токены, Desktop OAuth-сессии и
 * обычные браузерные cookie-сессии. Публичный id — непрозрачный digest с
 * доменом, ничего из ключей/токенов не выходит наружу. Подписи client/device —
 * не-секретные, выведены из серверного ua/известного имени, без сырого UA. */
function deviceLinkId(kind, secret) {
  return account.devicePublicId(kind + '\u0000' + secret);
}
function sessionLiveAt(s, now) {
  if (!s) return false;
  if (now - (s.seen || s.at) > SESSION_DAYS * 86400e3) return false;
  return !!users[s.uid] && !users[s.uid].blocked;
}
// Все связанные устройства владельца:
// [{ id, name, linkedAt, lastSeenAt, current, client, device, kind, secret }].
// secret — внутреннее (для отзыва), в ответ не попадает.
function ownerDevices(ownerKey, currentDeviceHash, currentSessionSid) {
  const now = Date.now(), uid = String(ownerKey), out = [];
  for (const [hash, d] of Object.entries(devices)) {
    if (String(d.uid) !== uid || !deviceValid(d, now)) continue;
    const name = String(d.name || 'Устройство');
    const { client, device } = account.describeClient({ kind: 'device', ua: d.ua, name, model: d.model });
    out.push({
      id: deviceLinkId('device', hash), name,
      linkedAt: Number.isFinite(d.created) ? d.created : null, lastSeenAt: Number.isFinite(d.lastSeen) ? d.lastSeen : null,
      current: !!currentDeviceHash && currentDeviceHash === hash, client, device, kind: 'device', secret: hash,
    });
  }
  for (const [sid, s] of Object.entries(sessions)) {
    if (String(s.uid) !== uid || !sessionLiveAt(s, now)) continue;
    const desktop = account.isDesktopSession(s);
    const { client, device } = account.describeClient({ kind: 'session', ua: s.ua, desktop });
    const name = desktop ? account.DESKTOP_UA : (client !== account.UNKNOWN_CLIENT ? client : 'Браузер');
    out.push({
      id: deviceLinkId('session', sid), name,
      linkedAt: Number.isFinite(s.at) ? s.at : null, lastSeenAt: Number.isFinite(s.seen || s.at) ? (s.seen || s.at) : null,
      current: !!currentSessionSid && currentSessionSid === sid, client, device, kind: 'session', secret: sid,
    });
  }
  out.sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0) || (b.linkedAt || 0) - (a.linkedAt || 0));
  return out;
}
function publicDevices(ownerKey, currentDeviceHash, currentSessionSid) {
  return ownerDevices(ownerKey, currentDeviceHash, currentSessionSid).map(({ id, name, linkedAt, lastSeenAt, current, client, device }) => ({ id, name, linkedAt, lastSeenAt, current, client, device }));
}
// Отзыв устройства владельца. Возвращает true при успехе, false если id не
// принадлежит активному устройству этого владельца. Запись сохраняется ДО
// подтверждения; при сбое записи изменённая запись восстанавливается.
function revokeOwnerDevice(ownerKey, id, currentDeviceHash, currentSessionSid) {
  if (typeof id !== 'string' || !/^[0-9a-f]{64}$/.test(id)) return false;
  const target = ownerDevices(ownerKey, currentDeviceHash, currentSessionSid).find((d) => d.id === id);
  if (!target) return false;
  if (target.kind === 'device') {
    const hash = target.secret, saved = devices[hash];
    if (!saved) return false;
    delete devices[hash];
    try { writeJson('devices.json', devices); }
    catch (e) { devices[hash] = saved; throw e; }
    return true;
  }
  const sid = target.secret, saved = sessions[sid];
  if (!saved) return false;
  delete sessions[sid];
  try { writeJson('sessions.json', sessions); }
  catch (e) { sessions[sid] = saved; throw e; }
  return true;
}
function deviceUser(req) {
  const m = /^YoruDevice\s+(\S+)$/i.exec(req.headers.authorization || '');
  if (!m) return null;
  const hash = crypto.createHash('sha256').update(m[1]).digest('hex');
  const d = devices[hash];
  if (!deviceValid(d)) {
    if (d) { delete devices[hash]; saveDevices(); }
    return null;
  }
  // Старые Yoru-only device-сессии (ключ не Shikimori ID) больше не действуют.
  if (!account.isShikimoriId(d.uid)) { delete devices[hash]; saveDevices(); return null; }
  const u = users[d.uid];
  if (!u || u.blocked || !allowedToEnter(u)) return null;
  req.device = d;
  req.deviceHash = hash;
  req.bearer = true;
  req.authViaDevice = true;
  req.deviceOwnerKey = d.uid;
  if (Date.now() - (d.lastSeen || 0) > 60e3) { d.lastSeen = Date.now(); saveDevices(); }
  return u;
}
const allowedToEnter = (u) => !!u && !u.blocked && !accountOf(u.id)?.blocked && (settings.access === 'open'
  || settings.allow.includes(String(u.nickname).toLowerCase()) || settings.allow.includes(String(u.id)));
// Уровень видео: 'direct' — только напрямую; 'fallback' — через сервер, если CDN отказал; 'proxy' — всегда через сервер
const videoLevel = (u) => (u.video && u.video !== 'default' ? u.video : settings.defaultVideo);
// Провайдерский секрет Anime365: может быть зашифрованным объектом (новый формат) либо
// старым открытым токеном (legacy). Расшифровывается только на сервере.
function secret365(raw) {
  if (!raw) return '';
  if (typeof raw === 'string') return raw; // legacy
  const k = vault();
  return k ? account.decryptSecret(k, raw) : '';
}
const anime365Token = (u) => (u && secret365(u.anime365)) || SHARED_365;

/* ---- учётные записи: ключ — Shikimori ID ---- */
// accountOf возвращает запись accounts по Shikimori ID (единственная форма ключа).
function accountOf(ownerKey) {
  return accounts[String(ownerKey)] || null;
}
const isAccount = (acc) => !!(acc && acc.id);
// Публичный ownerKey для аккаунта (для users/progress/prefs) — сам Shikimori ID.
const ownerKeyOf = (acc) => String(acc.id);

// Сессионная cookie единственного пользовательского входа (Shikimori OAuth)
function startUserSession(req, res, ownerKey, { redirectTo = null } = {}) {
  const sid = crypto.randomBytes(32).toString('hex');
  sessions[sid] = { uid: String(ownerKey), at: Date.now(), seen: Date.now(), ua: String(req.headers['user-agent'] || '').slice(0, SESSION_UA_MAX), desktop: false };
  saveSessions();
  res.writeHead(303, { Location: redirectTo || '/', 'Set-Cookie': cookie(req, 'yoru_v3_s', sid, SESSION_DAYS * 86400), ...NO_STORE });
  res.end();
  return sid;
}

/* ---- учёт трафика через сервер ---- */
const today = () => new Date().toISOString().slice(0, 10);
function traffic(u) {
  const t = u.traffic || (u.traffic = {});
  const d = today(), m = d.slice(0, 7);
  if (t.day !== d) { t.day = d; t.today = 0; }
  if (t.month !== m) { t.month = m; t.monthBytes = 0; }
  t.total = t.total || 0;
  return t;
}
function countBytes(u) {
  return new Transform({
    transform(chunk, _, cb) {
      const t = traffic(u);
      t.today += chunk.length; t.monthBytes += chunk.length; t.total += chunk.length;
      cb(null, chunk);
    },
    flush(cb) { saveUsers(); cb(); },
  });
}
const overCap = (u) => settings.dailyCapMB > 0 && traffic(u).today >= settings.dailyCapMB * 1048576;

function pipeResponse(up, res, counter) {
  const h = { 'Cache-Control': up.headers.get('cache-control') || 'public, max-age=300' };
  for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) {
    const v = up.headers.get(k); if (v) h[k] = v;
  }
  res.writeHead(up.status, h);
  if (!up.body) return res.end();
  let stream = Readable.fromWeb(up.body).on('error', () => res.destroy());
  if (counter) stream = stream.pipe(counter);
  stream.pipe(res);
}

/* ------------------------------------------------------------- Anime365 */
const mediaGrants = new Map();
function grantMedia(owner, value) {
  try {
    const url = new URL(value, SITE);
    if (!/^https?:$/.test(url.protocol)) return;
    const key = String(owner), entries = mediaGrants.get(key) || new Map();
    for (const [k, until] of entries) if (until <= Date.now()) entries.delete(k);
    if (entries.size >= 3000) entries.delete(entries.keys().next().value);
    entries.set(url.href, Date.now() + 15 * 60e3); mediaGrants.set(key, entries);
    rememberHost(url.href);
  } catch { /* malformed upstream URL */ }
}
async function handleApi365(req, res, url) {
  const target = new URL(SITE + url.pathname + url.search);
  target.searchParams.delete('access_token');
  const tok = anime365Token(req.user);
  if (tok && !target.searchParams.has('access_token')) target.searchParams.set('access_token', tok);
  const up = await fetch(target, { headers: { 'User-Agent': UA365, Accept: 'application/json' } });
  const text = await up.text();
  if (url.pathname.startsWith('/api/translations/embed/')) {
    try {
      const payload = JSON.parse(text);
      const d = payload.data;
      if (d) {
        for (const field of ['subtitlesUrl', 'subtitlesVttUrl']) {
          if (d[field]) {
            d[field] = new URL(d[field], SITE).href;
            grantMedia(req.user.id, d[field]);
          }
        }
        for (const s of d.stream || []) for (const u of s.urls || []) grantMedia(req.user.id, u);
        for (const s of d.download || []) if (s.url) grantMedia(req.user.id, s.url);
        if (d.subtitlesUrl || d.subtitlesVttUrl) return sendJson(res, up.status, payload);
      }
    } catch { /* не JSON */ }
  }
  send(res, up.status, text, up.headers.get('content-type') || 'application/json; charset=utf-8');
}

function rewritePlaylist(text, baseUrl, owner) {
  const fwd = (ref) => {
    const abs = new URL(ref, baseUrl).href;
    grantMedia(owner, abs);
    return '/fwd?u=' + encodeURIComponent(abs);
  };
  return text.split(/\r?\n/).map((line) => {
    const t = line.trim();
    if (!t) return line;
    if (t.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_, ref) => `URI="${fwd(ref)}"`);
    return fwd(t);
  }).join('\n');
}

const isSmallText = (p) => /\/translations\/ass\/|\.(ass|vtt|srt)(\?|$)/i.test(p);
async function handleFwd(req, res, url) {
  let target;
  try { target = new URL(url.searchParams.get('u'), SITE); } catch { return send(res, 400, 'bad url'); }
  if (!/^https?:$/.test(target.protocol)) return send(res, 400, 'bad protocol');
  if (!allowedHosts.has(target.host)) return send(res, 403, 'host not allowed: ' + target.host);
  const u = req.user, small = isSmallText(target.pathname);
  const until = mediaGrants.get(String(u.id))?.get(target.href) || 0;
  if (until <= Date.now()) return sendJson(res, 403, { error: 'resource_not_authorized' });
  // видео через сервер — только если владелец разрешил этому пользователю, и в пределах дневного лимита
  if (!small) {
    if (videoLevel(u) === 'direct') return sendJson(res, 403, { error: 'Видео через сервер вам не разрешено. Оно грузится напрямую с CDN.' });
    if (overCap(u)) return sendJson(res, 429, { error: 'Лимит видео через сервер на сегодня исчерпан.' });
  }
  const tok = anime365Token(u);
  if (tok && target.host === new URL(SITE).host && !target.searchParams.has('access_token')) target.searchParams.set('access_token', tok);
  const headers = { 'User-Agent': UA365, Referer: SITE + '/' };
  if (req.headers.range) headers.Range = req.headers.range;
  const up = await fetch(target, { headers, redirect: 'follow' });
  const type = (up.headers.get('content-type') || '').toLowerCase();
  if (up.ok && (/\.m3u8(\?|$)/i.test(up.url || target.pathname) || type.includes('mpegurl'))) {
    const text = await up.text();
    return send(res, 200, rewritePlaylist(text, up.url || target.href, u.id), 'application/vnd.apple.mpegurl', NO_STORE);
  }
  pipeResponse(up, res, countBytes(u));
}

async function handleImg(req, res, url) {
  let target;
  try { target = new URL(url.searchParams.get('u'), SITE); } catch { return send(res, 400, 'bad url'); }
  if (!imgHostAllowed(target.host)) return send(res, 403, 'host not allowed');
  const headers = { 'User-Agent': isShikiHost(target.host) ? shikiUA() : UA365 };
  if (allowedHosts.has(target.host)) headers.Referer = SITE + '/';
  const up = await shikiImages.upstream(target, { headers, redirect: 'follow' });
  if (!up.ok) return send(res, up.status, 'upstream ' + up.status);
  if (!(up.headers.get('content-type') || '').startsWith('image/')) return send(res, 415, 'not an image');
  pipeResponse(up, res);
}

/* ------------------------------------------------------------- Shikimori */
// Лимит Shikimori — на IP сервера, то есть общий для всех: ≤4 запроса в секунду, ≤85 в минуту
const throttle = (() => {
  let last = 0; const minute = []; let chain = Promise.resolve();
  return (fn) => {
    const run = chain.then(async () => {
      for (;;) {
        const now = Date.now();
        while (minute.length && now - minute[0] > 60000) minute.shift();
        const wait = Math.max(Math.max(0, last + 230 - now), minute.length >= 85 ? 60000 - (now - minute[0]) + 50 : 0);
        if (!wait) break;
        await new Promise((r) => setTimeout(r, wait));
      }
      last = Date.now(); minute.push(last);
    });
    chain = run.catch(() => {});
    return run.then(fn);
  };
})();

const refreshing = new Map(); // uid → promise
async function refreshToken(u) {
  const t = u.token;
  if (!t || !t.refresh_token || !app) throw Object.assign(new Error('not logged in'), { code: 401 });
  if (!refreshing.has(u.id)) {
    refreshing.set(u.id, (async () => {
      const r = await shikiRoute.upstream(SHIKI + '/oauth/token', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': shikiUA() },
        body: JSON.stringify({ grant_type: 'refresh_token', client_id: app.client_id, client_secret: app.client_secret, refresh_token: t.refresh_token }),
      }, throttle);
      const body = await r.text();
      if (!r.ok) {
        if (r.status === 401 || (r.status === 400 && body.includes('invalid_grant'))) {
          if (u.token === t) { u.token = null; saveUsers(); }
          throw Object.assign(new Error('Сессия Shikimori истекла. Войдите снова.'), { code: 401 });
        }
        throw Object.assign(new Error('Shikimori не обновил токен: ' + r.status), { code: r.status });
      }
      const fresh = JSON.parse(body);
      if (u.token === t) { u.token = fresh; saveUsers(); }
      return fresh;
    })().finally(() => refreshing.delete(u.id)));
  }
  return refreshing.get(u.id);
}
async function accessToken(u) {
  const t = u && u.token;
  if (!t) return null;
  if (Date.now() < ((t.created_at || 0) + (t.expires_in || 0)) * 1000 - 60000) return t.access_token;
  return (await refreshToken(u)).access_token;
}
async function shikiFetch(url, { method = 'GET', body, user = null, token: given } = {}) {
  const doFetch = async (token) => {
    const headers = { 'User-Agent': shikiUA(), Accept: 'application/json' };
    if (body != null) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = 'Bearer ' + token;
    for (let attempt = 0; ; attempt++) {
      const r = await shikiRoute.upstream(url, { method, headers, body }, throttle);
      if (r.status === 429 && attempt < 3) {
        await r.body?.cancel().catch(() => {});
        await new Promise((ok) => setTimeout(ok, Math.min(Number(r.headers.get('retry-after')) || 1, 10) * 1000));
        continue;
      }
      return r;
    }
  };
  let token = given || null;
  if (!token && user) { try { token = await accessToken(user); } catch { token = null; } }
  let r = await doFetch(token);
  if (r.status === 401 && token && user) {
    try { token = (await refreshToken(user)).access_token; r = await doFetch(token); } catch { /* вернём 401 */ }
  }
  return r;
}

const shikiCache = new Map();
const cacheGet = (k) => { const e = shikiCache.get(k); if (e && Date.now() < e.until) return e; shikiCache.delete(k); return null; };
const cacheSet = (k, status, type, text, ttl) => {
  if (shikiCache.size > 800) shikiCache.delete(shikiCache.keys().next().value);
  shikiCache.set(k, { status, type, text, until: Date.now() + ttl });
};
const PUBLIC_REST = /^(calendar|genres|studios|animes\/\d+\/(similar|related|franchise|roles|screenshots|videos))(\?|$)/;

async function handleShiki(req, res, url) {
  const rest = url.pathname.slice('/shiki/'.length) + url.search;
  const method = req.method;
  if (method !== 'GET' && !req.device && !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
  if (method !== 'GET' && !req.user.token) return sendJson(res, 401, { error: 'Войдите через Shikimori снова, чтобы менять список.' });
  const cacheable = method === 'GET' && PUBLIC_REST.test(rest);
  if (cacheable) { const c = cacheGet('r:' + rest); if (c) return send(res, c.status, c.text, c.type); }
  const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req);
  const up = await shikiFetch(SHIKI + '/api/' + rest, { method, body: body || undefined, user: req.user });
  const text = await up.text();
  const type = up.headers.get('content-type') || 'application/json; charset=utf-8';
  if (cacheable && up.ok) cacheSet('r:' + rest, up.status, type, text, 15 * 60e3);
  send(res, up.status, text, type);
}
async function handleGql(req, res) {
  const body = await readBody(req);
  let q;
  try { q = JSON.parse(body); } catch { return sendJson(res, 400, { errors: [{ message: 'bad json' }] }); }
  const personal = /userRates|currentUser|userRate\b/.test(q.query || '');
  const key = 'g:' + body;
  if (!personal) { const c = cacheGet(key); if (c) return send(res, c.status, c.text, c.type); }
  const up = await shikiFetch(SHIKI + '/api/graphql', { method: 'POST', body, user: personal ? req.user : null });
  const text = await up.text();
  const type = up.headers.get('content-type') || 'application/json; charset=utf-8';
  if (!personal && up.ok && !text.includes('"errors"')) cacheSet(key, up.status, type, text, 10 * 60e3);
  send(res, up.status, text, type);
}

/* ------------------------------------------------------------- страницы входа */
const pendingStates = new Map();
const mobileCodes = new account.MobileOAuthCodes();
const mobileLimits = new Map();
// Bounded one-minute buckets; use the socket peer, never untrusted forwarded IPs.
function mobileRate(req, action) {
  const now = Date.now();
  for (const [k,v] of mobileLimits) if (now >= v.until) mobileLimits.delete(k);
  const key = action + ':' + req.socket.remoteAddress;
  let v = mobileLimits.get(key);
  if (!v) {
    if (mobileLimits.size >= 4096) return false;
    v = { until: now + 60000, count: 0 }; mobileLimits.set(key, v);
  }
  return ++v.count <= (action === 'start' ? 30 : 60);
}
// Mobile OAuth requires a configured canonical HTTPS callback (never Host-derived).
const desktopCodes = new account.DesktopOAuthCodes();
const desktopLimits = new Map();
// Same bounded, socket-peer based buckets as Mobile, but a separate store/limiter.
function desktopRate(req, action) {
  const now = Date.now();
  for (const [k,v] of desktopLimits) if (now >= v.until) desktopLimits.delete(k);
  const key = action + ':' + req.socket.remoteAddress;
  let v = desktopLimits.get(key);
  if (!v) {
    if (desktopLimits.size >= 4096) return false;
    v = { until: now + 60000, count: 0 }; desktopLimits.set(key, v);
  }
  return ++v.count <= (action === 'start' ? 30 : 60);
}
function mobileHttps(req) {
  try { const u = new URL(PUBLIC_URL); return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && isHttps(req); }
  catch { return false; }
}
async function handleMobileExchange(req, res) {
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' });
  if (!mobileHttps(req)) return sendJson(res, 400, { error: 'https_required' });
  if (!mobileRate(req, 'exchange')) return sendJson(res, 429, { error: 'rate_limited' });
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return sendJson(res, 415, { error: 'json_required' });
  let body;
  try { body = JSON.parse(await readBody(req, 2048)); } catch { return sendJson(res, 400, { error: 'invalid_request' }); }
  if (!body || Array.isArray(body) || Object.keys(body).sort().join(',') !== 'code,state,verifier') return sendJson(res, 400, { error: 'invalid_request' });
  const uid = mobileCodes.consume(body.code, body.verifier, body.state);
  if (!uid) return sendJson(res, 400, { error: 'invalid_grant', message: 'Код входа недействителен или истёк. Начните вход заново.' });
  const u = users[uid];
  if (!u || !accountOf(uid) || !allowedToEnter(u)) return sendJson(res, 403, { error: 'access_denied', message: 'Доступ к Yoru запрещён.' });
  const raw = account.randomToken();
  const model = account.parseDeviceModel(req.headers['x-yoru-device-model']);
  devices[account.sha256(raw)] = {
    uid, name: 'Yoru Android', created: Date.now(), lastSeen: Date.now(), source: 'device',
    ...(model ? { model } : {}),
  };
  saveDevices();
  return sendJson(res, 200, { deviceToken: raw, user: { id: Number(u.id), nickname: u.nickname || '', avatar: u.avatar || '' }, capabilities: { tmdb: !!tmdbKey() } });
}
// Desktop handoff redemption: JSON {code,state,verifier} only; single use, 60s TTL, PKCE S256,
// access policy re-checked live. Returns a fresh, *separate* normal 64-lower-hex cookie session.
async function handleDesktopExchange(req, res) {
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' });
  if (!mobileHttps(req)) return sendJson(res, 400, { error: 'https_required' });
  if (!desktopRate(req, 'exchange')) return sendJson(res, 429, { error: 'rate_limited' });
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return sendJson(res, 415, { error: 'json_required' });
  let body;
  try { body = JSON.parse(await readBody(req, 2048)); } catch { return sendJson(res, 400, { error: 'invalid_request' }); }
  if (!body || Array.isArray(body) || Object.keys(body).sort().join(',') !== 'code,state,verifier') return sendJson(res, 400, { error: 'invalid_request' });
  const grant = desktopCodes.redeem(body.code, body.verifier, body.state);
  if (!grant) return sendJson(res, 400, { error: 'invalid_grant', message: 'Код входа недействителен или истёк. Начните вход заново.' });
  const uid = grant.uid;
  const u = users[uid];
  if (!u || !accountOf(uid) || !allowedToEnter(u)) return sendJson(res, 403, { error: 'access_denied', message: 'Доступ к Yoru запрещён.' });
  // The source Web session must still be live, still belong to the same uid, and still pass
  // policy at redemption. Logout, kick/revoke or expiry of that session fails the exchange.
  const src = grant.sourceSid ? sessions[grant.sourceSid] : null;
  if (!grant.sourceSid || !src) return sendJson(res, 400, { error: 'invalid_grant', message: 'Сессия входа завершена. Начните вход заново.' });
  if (String(src.uid) !== String(uid) || Date.now() - (src.seen || src.at) > SESSION_DAYS * 86400e3) {
    delete sessions[grant.sourceSid]; saveSessions();
    return sendJson(res, 400, { error: 'invalid_grant', message: 'Сессия входа завершена. Начните вход заново.' });
  }
  const srcUser = users[src.uid];
  if (!srcUser || srcUser.blocked || !accountOf(src.uid) || !allowedToEnter(srcUser)) return sendJson(res, 403, { error: 'access_denied', message: 'Доступ к Yoru запрещён.' });
  // A fresh session owned solely by this Desktop client; never reuses the browser session sid.
  const sessionToken = crypto.randomBytes(32).toString('hex');
  sessions[sessionToken] = { uid, at: Date.now(), seen: Date.now(), ua: account.DESKTOP_UA, desktop: true };
  saveSessions();
  return sendJson(res, 200, { sessionToken });
}
const redirectUri = (req) => (PUBLIC_URL ? `${PUBLIC_URL}/oauth/shikimori` : `http://${req.headers.host || `127.0.0.1:${PORT}`}/oauth/shikimori`);
const publicBase = (req) => PUBLIC_URL || `${isHttps(req) ? 'https' : 'http'}://${req.headers.host || `127.0.0.1:${PORT}`}`;
const scriptJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
function trustedTvOrigin() { try { const u = new URL(PUBLIC_URL); return u.protocol === 'https:' ? u.origin : ''; } catch { return ''; } }

// Нормализованный стабильный ID Shikimori из ответа whoami: целое без пробелов, иначе строка.
const normShikiId = account.normalizeShikimoriId;
// Непрозрачный nonce-cookie для привязки OAuth-состояния к браузеру (HttpOnly, короткий срок).
const oauthCookie = (req, nonce) => `yoru_v3_oauth=${nonce}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${15 * 60}${isHttps(req) ? '; Secure' : ''}`;
const clearOAuthCookie = (req) => `yoru_v3_oauth=; Path=/; Max-Age=0${isHttps(req) ? '; Secure' : ''}`;
const HTML = 'text/html; charset=utf-8';
// Иконки и превью ссылки (Telegram, VK, Discord): ссылку на Yoru открывают через страницу входа
const HEAD_META = `<link rel="icon" type="image/svg+xml" href="/logo.svg"><link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="apple-touch-icon" href="/brand/apple-touch-icon-180.png"><link rel="manifest" href="/manifest.webmanifest"><meta name="theme-color" content="#0e0d0e"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="Yoru">
<meta property="og:type" content="website"><meta property="og:site_name" content="Yoru"><meta property="og:title" content="Yoru — аниме онлайн">
<meta property="og:description" content="Список Shikimori и видео Anime365 в одном месте: свой плеер, озвучки и субтитры, продолжение на любом устройстве.">
${PUBLIC_URL ? `<meta property="og:url" content="${PUBLIC_URL}/"><meta property="og:image" content="${PUBLIC_URL}/brand/og-image.png">` : ''}<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">`;
const NO_STORE = { 'Cache-Control': 'no-store' };

function page(title, body) {
  return `<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>${HEAD_META}
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;background:radial-gradient(ellipse at top,#231e17,transparent 65%),#0e0d0e;color:#faf3e6;font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px}
main{width:min(440px,100%);display:flex;flex-direction:column;gap:16px}
main:has(form){padding:clamp(18px,5vw,30px);border:1px solid #42372b;border-radius:16px;background:#191718}
.logo{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;font-weight:800;font-size:24px}.logo b{color:#e3ba76;font-weight:inherit;margin-left:.08em}.mark{width:36px;height:auto;filter:drop-shadow(0 0 2px rgba(255,214,140,.85)) drop-shadow(0 0 8px rgba(242,181,68,.6)) drop-shadow(0 0 20px rgba(242,181,68,.3))}
.logo small{font-size:13px;font-weight:600;color:#bcafa0;border:1px solid #42372b;border-radius:999px;padding:2px 10px;margin-left:4px}
h1{font-size:clamp(1.25rem,5vw,1.6rem);line-height:1.25;margin:6px 0 0}p{margin:0;color:#bcafa0;font-size:15px}
form{display:flex;flex-direction:column;gap:12px}
.btn{display:flex;align-items:center;justify-content:center;gap:10px;min-height:50px;padding:8px 14px;border:0;border-radius:999px;background:linear-gradient(112deg,#cfa05f,#f2d69b 35%,#dbb06b 65%,#ebca8b);color:#241708;font-weight:700;font-size:16px;text-decoration:none;cursor:pointer}
.btn:hover{background:#f2d69b}
label{display:flex;flex-direction:column;gap:6px;font-size:14px;color:#bcafa0}
input{min-width:0;height:46px;border-radius:10px;border:1px solid #675239;background:#0e0d0e;color:#faf3e6;padding:0 14px;font-size:16px}
:focus-visible{outline:2px solid #e3ba76;outline-offset:3px}
.err{color:#ec7f9d;font-size:14px;border:1px solid rgba(236,127,157,.4);border-radius:12px;padding:10px 14px}
.note{font-size:13px;color:#bcafa0}code{background:#0e0d0e;border:1px solid #42372b;border-radius:6px;padding:2px 6px;font-size:13px;overflow-wrap:anywhere;color:#faf3e6}
a{color:#e3ba76}
</style><body><main>${body}</main></body></html>`;
}
const MESSAGES = {
  denied: 'Этого аккаунта Shikimori нет в списке доступа. Попросите администратора Yoru добавить ваш ник, затем войдите снова.',
  blocked: 'Доступ для этого аккаунта закрыт администратором.',
  cancel: 'Вход отменён.',
  stale: 'Ссылка входа устарела, попробуйте ещё раз.',
  token: 'Shikimori не выдал доступ. Администратору стоит проверить Client Secret и адрес возврата приложения.',
};
function loginPage(url) {
  const error = url.searchParams.get('e');
  const message = Object.hasOwn(MESSAGES, error) ? MESSAGES[error] : '';
  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Yoru — вход</title>
  ${HEAD_META}
  <style>
:root{
  color-scheme:dark;--gold:#e5bc7b;
  --foil:linear-gradient(112deg,#bb8642,#eac482 19%,#ffedb9 33%,#d1a05b 53%,#f5d894 74%,#c18e4e);
}
*{box-sizing:border-box}
body{margin:0;background:#0e0d0e;color:#faf3e6;font:16px/1.58 "Segoe UI",system-ui,sans-serif}
.login-scene{display:grid;grid-template-columns:55fr 45fr;min-height:100svh;position:relative;isolation:isolate}
.login-hero,.login-access{display:grid;place-items:center;position:relative;overflow:hidden}
.login-hero{background:radial-gradient(ellipse at 50% 44%,#231c15,#100f10 52%,#09090a)}
.login-card{position:absolute;width:94%;height:94%;overflow:visible}
.login-access{background:#121112;border-left:1px solid #473822;padding:64px clamp(36px,6vw,120px)}
.login-access-inner{width:min(100%,390px);min-width:0}
.login-rule{display:flex;align-items:center;gap:14px;color:var(--gold);font-size:20px}
.login-rule::before,.login-rule::after{content:"";height:1px;flex:1;background:linear-gradient(90deg,transparent,#ae8349)}
.login-rule::after{transform:rotate(180deg)}
.login-access h1{font-size:clamp(34px,3.35vw,58px);letter-spacing:-.045em;line-height:1.12;margin:26px 0 16px}
.login-access p{margin:0;color:#b9afa2}
.login-access a{color:var(--gold)}
.login-access .login-error{margin-top:14px;color:#ff9fad}
.login-access .login-button{
  margin:32px 0 20px;display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:15px 24px;border-radius:16px;background:var(--foil) 20% 50% / 140% 100%;
  color:#241708;text-decoration:none;font-weight:650;box-shadow:inset 0 1px #fff4c9,0 6px 26px #ce98361c;
  transition:background-position .45s,transform .2s
}
.login-button span:last-child{font-size:23px;line-height:1}
.login-button:is(:hover,:focus-visible){background-position:95% center;transform:scale(1.025)}
.login-button:active{transform:scale(.99)}
.login-access .login-services{font-size:13px;text-align:center;color:#a89c8a;margin:22px 0}
.login-services span{color:var(--gold);margin:0 6px}
#reflection{opacity:0;transition:opacity .32s;mix-blend-mode:screen}
.shine #reflection{opacity:1}
@media(max-width:800px){
  .login-scene{grid-template-columns:1fr;grid-template-rows:minmax(265px,44svh) auto}
  .login-access{padding:24px clamp(24px,7vw,72px);border-left:none;border-top:1px solid #48351c}
  .login-access h1{margin-top:12px}
  .login-access .login-button{margin-top:22px}
  .login-access .login-services{margin-bottom:0}
}
@media(prefers-reduced-motion:reduce){.login-access .login-button{transition:none;transform:none}}
</style>
</head>
<body>
  <main class="login-scene">
    <section class="login-hero" aria-label="Yoru">
      <svg class="login-card" aria-hidden="true" viewBox="0 0 600 760" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="foil" x2=".92" y2=".38">
            <stop stop-color="#b07c3b"/><stop offset=".2" stop-color="#ffdf94"/>
            <stop offset=".38" stop-color="#bc8d50"/><stop offset=".58" stop-color="#ffe4a3"/>
            <stop offset=".78" stop-color="#c39353"/><stop offset="1" stop-color="#f8d48d"/>
          </linearGradient>
          <radialGradient id="glint" gradientUnits="userSpaceOnUse" r="115">
            <stop stop-color="#fffae7"/><stop offset=".38" stop-color="#efbd67" stop-opacity=".85"/>
            <stop offset="1" stop-color="#ffc564" stop-opacity="0"/>
          </radialGradient>
          <path id="star" d="M0 -15Q2 -2 12 0Q2 2 0 15Q-2 2 -12 0Q-2 -2 0 -15" stroke="none"/>
          <path id="moon" d="M-12 -6A12 12 0 0 0 12 -6Q0 9 -12 -6" stroke="none"/>
          <g id="quarter" stroke-width="1.25">
            <path fill="none" d="M300 10H40Q10 10 10 40V380M292 22H54A32 32 0 0 1 22 54V380M275 31H118A87 87 0 0 1 31 118V350M210 42H129A102 102 0 0 1 42 129V248"/>
            <path fill="none" d="M31 105A74 74 0 0 0 105 31M31 99A68 68 0 0 0 99 31M61 140V222L71 232V250M73 135V187"/>
            <use href="#star" x="31" y="31"/><use href="#star" x="61" y="264"/>
            <use href="#star" transform="translate(73 200) scale(.5)"/>
            <use href="#star" transform="translate(115 164) scale(.8)"/>
            <use href="#star" transform="translate(165 208) scale(.45)"/>
            <use href="#star" transform="translate(92 239) scale(.35)"/>
            <use href="#star" transform="translate(154 76) scale(.55)"/>
            <path d="M60 284l5 8-5 8-5-8zM31 358l4 6-4 6-4-6z" stroke="none"/>
            <g transform="translate(31 31)">
              ${Array.from({ length: 10 }, (_, i) => '<path transform="rotate(' + (i*8+9) + ')" d="M27 0L' + (i%2 ? 63 : 55) + ' 0"/>').join('')}
            </g>
            <path fill="none" d="M300 87A65 65 0 0 1 235 22M300 94A72 72 0 0 1 228 22M300 100A78 78 0 0 1 222 22M135 54H214M172 64H219"/>
            <use href="#moon" x="60" y="325"/><use href="#moon" transform="translate(60 354) scale(1 1.65)"/>
            <path fill="none" stroke-opacity=".62" d="M95 303Q87 162 226 119M111 279Q110 172 214 139M83 325L83 380"/>
          </g>
          <g id="crest">
            <use href="#star" x="300" y="22"/><use href="#star" transform="translate(300 61) scale(1.35)"/>
            <use href="#star" transform="translate(300 169) scale(.85)"/>
            <g transform="translate(300 22)">
              ${Array.from({ length: 23 }, (_, i) => '<path transform="rotate(' + (i*6-66) + ')" d="M0 85V' + (i%2 ? 125 : 102) + '"/>').join('')}
            </g>
          </g>
          <g id="engraving">
            <use href="#quarter"/><use href="#quarter" transform="translate(600 0) scale(-1 1)"/>
            <use href="#quarter" transform="translate(0 760) scale(1 -1)"/><use href="#quarter" transform="translate(600 760) scale(-1 -1)"/>
            <use href="#crest"/><use href="#crest" transform="translate(0 760) scale(1 -1)"/>
            <circle cx="60" cy="380" r="11"/><circle cx="540" cy="380" r="11"/>
            <g transform="translate(300 342)" fill="none">
              <circle r="120"/><circle r="126" stroke-width=".6"/><circle r="169" stroke-opacity=".45"/>
              ${Array.from({ length: 96 }, (_, i) => '<path transform="rotate(' + i*3.75 + ')" d="M0 132V' + (i%8 === 0 ? 163 : i%2 ? 140 : 150) + '" stroke-width="' + (i%8 ? .8 : 2) + '"/>').join('')}
            </g>
            <use href="#star" x="131" y="342"/><use href="#star" x="469" y="342"/>
            <path d="M126 542H182M418 542H474M151 550H182M418 550H449" fill="none"/>
            <text x="309" y="560" text-anchor="middle" font-family="Georgia,serif" font-size="54" letter-spacing="18" stroke="none">YORU</text>
          </g>
          <mask id="etched" style="mask-type:alpha"><image href="/logo.svg" x="206" y="252" width="188" height="188"/><use href="#engraving" fill="white" stroke="white"/></mask>
        </defs>
        <rect width="600" height="760" fill="url(#foil)" mask="url(#etched)"/>
        <image href="/logo.svg" x="206" y="252" width="188" height="188"/>
        <rect id="reflection" width="600" height="760" fill="url(#glint)" mask="url(#etched)"/>
      </svg>
    </section>
    <section class="login-access" aria-labelledby="login-title">
      <div class="login-access-inner">
        <div class="login-rule" aria-hidden="true">✦</div>
        <h1 id="login-title">Вход в Yoru</h1>
        <p>Войдите через Shikimori, чтобы смотреть видео и пользоваться списками. Пароль вводится только на сайте Shikimori.</p>
        ${message ? `<p class="login-error" role="alert">${esc(message)}</p>` : ''}
        ${app ? `
        <a class="login-button" href="/auth/shikimori/login${url.searchParams.get('next') ? '?next=' + encodeURIComponent(url.searchParams.get('next')) : ''}">
          <span>Войти через Shikimori</span>
          <span aria-hidden="true">→</span>
        </a>
        ${shikiRoute.mirror ? `<p class="yoru-note"><a href="/auth/shikimori/login?mirror=1${url.searchParams.get('next') ? '&amp;next=' + encodeURIComponent(url.searchParams.get('next')) : ''}">Войти через зеркало shiki-mori.com</a></p>` : ''}` : `<p class="yoru-note">Вход через Shikimori появится, когда администратор подключит приложение. <a href="/admin_panel">Панель администратора</a></p>`}
        <p class="login-services">Shikimori <span>·</span> Anime365 <span>·</span> Yoru Sync</p>
      </div>
    </section>
  </main>
  <script>
  (() => {
    const scene = document.querySelector('.login-scene');
    const art = scene.querySelector('.login-card');
    const light = art.querySelector('#glint');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    scene.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || reduce.matches) {
        scene.classList.remove('shine');
        return;
      }
      const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(art.getScreenCTM().inverse());
      light.setAttribute('cx', position.x);
      light.setAttribute('cy', position.y);
      scene.classList.add('shine');
    });
    scene.addEventListener('pointerleave', () => scene.classList.remove('shine'));
  })();
  </script>
</body>
</html>`;
}

// Единственный вход пользователя — Shikimori OAuth. Ключ пользователя —
// стабильный нормализованный Shikimori ID из whoami; собственных паролей,
// регистрации, привязки и переноса через отдельный аккаунт Yoru нет.
async function handleOAuth(req, res, url) {
  const mobile = url.pathname === '/auth/mobile/shikimori';
  const desktop = url.pathname === '/auth/desktop/shikimori';
  let desktopPort = 0, desktopChallenge = '', desktopState = '';
  if (mobile || desktop) {
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' });
    if (!mobileHttps(req)) return sendJson(res, 400, { error: 'https_required' });
    if (mobile) {
      if (!mobileRate(req, 'start')) return sendJson(res, 429, { error: 'rate_limited' });
      if ([...url.searchParams.keys()].sort().join(',') !== 'challenge,mobile_state' || !account.mobileDigest(url.searchParams.get('challenge')) || !account.mobileDigest(url.searchParams.get('mobile_state'))) return sendJson(res, 400, { error: 'invalid_request' });
    } else {
      if (!desktopRate(req, 'start')) return sendJson(res, 429, { error: 'rate_limited' });
      if ([...url.searchParams.keys()].sort().join(',') !== 'challenge,desktop_state,port') return sendJson(res, 400, { error: 'invalid_request' });
      desktopChallenge = url.searchParams.get('challenge') || '';
      desktopState = url.searchParams.get('desktop_state') || '';
      const portRaw = url.searchParams.get('port') || '';
      if (!account.mobileDigest(desktopChallenge) || !account.mobileDigest(desktopState) || !/^[1-9]\d{3,4}$/.test(portRaw)) return sendJson(res, 400, { error: 'invalid_request' });
      desktopPort = Number(portRaw);
      if (desktopPort < 1024 || desktopPort > 65535) return sendJson(res, 400, { error: 'invalid_request' });
      // A verified same-origin Web cookie already owns this account: no second Shikimori prompt.
      const known = currentUser(req);
      if (known && req.sid && allowedToEnter(known)) {
        // Bind the source Web session in memory only; it must still be live at redemption.
        const code = desktopCodes.issue(String(known.id), desktopChallenge, desktopState, { sourceSid: String(req.sid) });
        if (!code) return sendJson(res, 503, { error: 'oauth_busy' });
        return redirect(res, `http://127.0.0.1:${desktopPort}/yoru/oauth/callback?` + new URLSearchParams({ code, state: desktopState }), { 'Referrer-Policy': 'no-referrer' });
      }
    }
  }
  if (mobile || desktop || url.pathname === '/auth/shikimori/login') {
    if (!app) return redirect(res, '/login');
    for (const [k,v] of pendingStates) if (Date.now() - v.at >= 15 * 60e3) pendingStates.delete(k);
    if (pendingStates.size >= 4096) return sendJson(res, 503, { error: 'oauth_busy' });
    const state = crypto.randomBytes(16).toString('hex');
    const ru = redirectUri(req);                       // фиксированный адрес возврата
    const nonce = crypto.randomBytes(16).toString('hex'); // привязка к браузеру
    const next = String(url.searchParams.get('next') || '/');
    pendingStates.set(state, { ru, nonce, at: Date.now(), next: next.startsWith('/') && !/^[/\\]{2}|[\\\r\n]/.test(next) ? next : '/' });
    if (mobile) Object.assign(pendingStates.get(state), { mobile: true, challenge: url.searchParams.get('challenge'), mobileState: url.searchParams.get('mobile_state') });
    if (desktop) Object.assign(pendingStates.get(state), { desktop: true, challenge: desktopChallenge, desktopState, port: desktopPort });
    for (const [k, v] of pendingStates) if (Date.now() - v.at > 15 * 60e3) pendingStates.delete(k);
    const scope = ['user_rates', ...((app.scopes || []).includes('messages') ? ['messages'] : [])].join(' ');
    const q = new URLSearchParams({ client_id: app.client_id, redirect_uri: ru, response_type: 'code', scope, state });
    const primary = SHIKI + '/oauth/authorize?' + q;
    const backup = shikiRoute.mirror && shikiRoute.mirror + '/oauth/authorize?' + q;
    const manual = backup && url.searchParams.get('mirror') === '1';
    if (backup && !manual && req.headers.accept?.includes('text/html')) {
      return send(res, 200, authorizePage(primary, backup, esc), HTML, {
        ...NO_STORE, 'Set-Cookie': oauthCookie(req, nonce), 'Referrer-Policy': 'no-referrer'
      });
    }
    res.writeHead(302, { Location: manual ? backup : primary, 'Set-Cookie': oauthCookie(req, nonce), ...NO_STORE });
    return res.end();
  }
  // /oauth/shikimori — возврат с Shikimori
  const st = pendingStates.get(url.searchParams.get('state') || '');
  if (url.searchParams.get('error') && !st?.mobile && !st?.desktop) return redirect(res, '/login?e=cancel');
  if (!st || !app) return redirect(res, '/login?e=stale');
  pendingStates.delete(url.searchParams.get('state'));
  // Состояние привязано к браузеру (nonce-cookie), TTL и фиксированному callback.
  if (Date.now() - st.at > 15 * 60e3) return redirect(res, '/login?e=stale');
  const oauthNonce = cookies(req).yoru_v3_oauth || '';
  if (!st.nonce || !account.timingEq(oauthNonce, st.nonce)) return redirect(res, '/login?e=stale');
  if (!st.ru || st.ru !== redirectUri(req)) return redirect(res, '/login?e=stale');
  if (st.mobile || st.desktop) {
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.method !== 'GET' || !mobileHttps(req)) return sendJson(res, 400, { error: 'https_required' });
    if (url.searchParams.getAll('state').length !== 1) return sendJson(res, 400, { error: 'invalid_request' });
    if (url.searchParams.get('error')) return send(res, 400, 'Вход отменён. Вернитесь в приложение и попробуйте снова.', undefined, { 'Set-Cookie': clearOAuthCookie(req) });
    const providerCode = url.searchParams.get('code');
    if (url.searchParams.getAll('code').length !== 1 || !providerCode || providerCode.length > 2048 || /[\x00-\x20\x7f]/.test(providerCode)) return sendJson(res, 400, { error: 'invalid_request' });
  }
  const r = await shikiRoute.upstream(SHIKI + '/oauth/token', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': shikiUA() },
    body: JSON.stringify({ grant_type: 'authorization_code', client_id: app.client_id, client_secret: app.client_secret, code: url.searchParams.get('code'), redirect_uri: st.ru }),
  }, throttle);
  if (!r.ok) { console.warn('[yoru] OAuth token:', r.status); return redirect(res, '/login?e=token'); }
  const token = await r.json();
  const who = await shikiFetch(SHIKI + '/api/users/whoami', { token: token.access_token });
  if (!who.ok) return redirect(res, '/login?e=token');
  const me = await who.json();
  const id = normShikiId(me && me.id);
  if (!id) return redirect(res, '/login?e=token');
  const prev = users[id];
  if (prev && prev.blocked) return redirect(res, '/login?e=blocked');
  const u = prev || { id, appearance: appearance(settings.appearance), created: Date.now(), anime365: '', video: 'default', traffic: {} };
  Object.assign(u, { id, nickname: me.nickname, avatar: me.avatar || (me.image && me.image.x80) || '' });
  if (!allowedToEnter(u)) {
    settings.requests = [{ id, nickname: u.nickname, avatar: u.avatar, at: Date.now() }, ...(settings.requests || []).filter((x) => x.id !== id)].slice(0, 30);
    saveSettings();
    return redirect(res, '/login?e=denied');
  }
  const avatar = u.avatar;
  u.token = token;
  u.lastSeen = Date.now();
  users[id] = u;
  if (settings.requests) { settings.requests = settings.requests.filter((x) => x.id !== id); saveSettings(); }
  saveUsers();
  // Учётная запись по ключу Shikimori ID (роль/блокировка/claim и флаги провайдеров)
  const acc = accounts[id] || (accounts[id] = { id, nickname: u.nickname, role: 'user', created: Date.now(), blocked: false, anime365: false, claim: null });
  acc.nickname = u.nickname;
  acc.shikimori = { id, nickname: u.nickname, avatar, at: Date.now() };
  migrateLinkedAccountData(id);
  saveAccounts();
  if (st.mobile) {
    const code = mobileCodes.issue(id, st.challenge, st.mobileState);
    if (!code) return sendJson(res, 503, { error: 'oauth_busy' });
    return redirect(res, 'app.yoru.mobile://oauth/callback?' + new URLSearchParams({ code, state: st.mobileState }), { 'Set-Cookie': clearOAuthCookie(req), 'Referrer-Policy': 'no-referrer' });
  }
  if (st.desktop) {
    // Cold browser success: establish the standard Web session first, then bind that source
    // sid to the one-time code. The loopback callback carries only the code/state; the OAuth
    // nonce cookie is cleared while the normal session cookie is kept.
    const dsid = crypto.randomBytes(32).toString('hex');
    sessions[dsid] = { uid: id, at: Date.now(), seen: Date.now(), ua: String(req.headers['user-agent'] || '').slice(0, SESSION_UA_MAX), desktop: false };
    saveSessions();
    const code = desktopCodes.issue(id, st.challenge, st.desktopState, { sourceSid: dsid });
    if (!code) {
      delete sessions[dsid]; saveSessions();
      return sendJson(res, 503, { error: 'oauth_busy' });
    }
    return redirect(res, `http://127.0.0.1:${st.port}/yoru/oauth/callback?` + new URLSearchParams({ code, state: st.desktopState }), { 'Set-Cookie': [cookie(req, 'yoru_v3_s', dsid, SESSION_DAYS * 86400), clearOAuthCookie(req)], 'Referrer-Policy': 'no-referrer' });
  }
  const sid = crypto.randomBytes(32).toString('hex');
  sessions[sid] = { uid: id, at: Date.now(), seen: Date.now(), ua: String(req.headers['user-agent'] || '').slice(0, SESSION_UA_MAX), desktop: false };
  saveSessions();
  res.writeHead(303, { Location: st.next || '/', 'Set-Cookie': cookie(req, 'yoru_v3_s', sid, SESSION_DAYS * 86400), ...NO_STORE });
  res.end();
}

/* ---- переход данных ранее привязанных Yoru-записей на ключ Shikimori ID ----
 * Старые нативные записи хранили данные по accountId ('a…') и содержали
 * привязку shikimori.id. При подтверждённом входе с тем же Shikimori ID
 * фиксируем соответствие sid → dataKey в claims.json, чтобы данные стали
 * доступны без копирования. Конфликт (у обеих сторон есть данные) оставляет
 * записи на месте, пишет отметку в аккаунт и не сливает истории. */
function migrateLinkedAccountData(sid) {
  const target = String(sid), acc = accounts[target];
  if (claims.sidData[target]) return claims.sidData[target];
  const matches = Object.entries(accounts).filter(([id, a]) => id !== target && normShikiId(a?.shikimori?.id) === target);
  const hasData = key => Object.keys(progress[key] || {}).length || Object.keys(prefs[key] || {}).length;
  const report = (conflict, key, reason) => {
    acc.claim = { migrated: !conflict, conflict, from: key, reason, at: Date.now() };
    saveAccounts();
  };
  if (matches.length > 1) { report(true, null, 'multiple_linked_accounts'); return null; }
  if (!matches.length) return null;
  const [legacyId] = matches[0];
  // Earlier claims already made the shared Shikimori key authoritative.
  const legacyKey = String(claims.byAccount?.[legacyId]?.legacyKey || legacyId);
  if (legacyKey !== target && (hasData(target) || Object.entries(claims.sidData).some(([id, r]) => id !== target && r.dataKey === legacyKey))) {
    report(true, legacyKey, 'occupied_data_key'); return null;
  }
  if (account.isShikimoriId(legacyKey) && legacyKey !== target) { report(true, legacyKey, 'different_verified_owner'); return null; }
  const oldUser = users[legacyId], u = users[target];
  if (oldUser?.anime365 && u?.anime365 && JSON.stringify(oldUser.anime365) !== JSON.stringify(u.anime365)) {
    report(true, legacyKey, 'provider_token_conflict'); return null;
  }
  if (oldUser?.anime365 && u && !u.anime365) { u.anime365 = oldUser.anime365; acc.anime365 = true; saveUsers(); }
  const rec = account.recordSidData(claims.sidData, target, { dataKey: legacyKey, accountId: legacyId });
  saveClaims(); report(false, legacyKey, 'verified_shikimori_id');
  return rec;
}

/* ---- ТВ-привязка (RFC 8628-подобная) ----
 * Телевизор создаёт заявку и получает deviceSecret (секрет этого ТВ) и userCode
 * (публичный короткий код). Страница /tv/pair?code=CODE только читает заявку и
 * показывает код и устройство для сверки; подтверждение — отдельным POST из
 * авторизованной сессии Yoru. Ручной режим: пользователь вводит код у себя в
 * аккаунте, затем подтверждает конкретную заявку. Обмен deviceSecret на сессию
 * погашает заявку ровно один раз. */
async function handleTvPair(req, res, url) {
  const p = url.pathname;
  if (p === '/api/tv/pair/start' && req.method === 'POST') {
    const ip = clientIp(req), now = Date.now();
    const starts = (tvPairStarts.get(ip) || []).filter((at) => now - at < 60e3);
    if (starts.length >= 10) return sendJson(res, 429, { error: 'Слишком много попыток подключения. Подождите минуту.' });
    starts.push(now); tvPairStarts.set(ip, starts);
    let name = 'Yoru TV';
    try { name = cleanStr(JSON.parse(await readBody(req, 4096) || '{}').name, 80) || name; } catch { /* default */ }
    const model = /^Yoru (?:Android|Mobile)$/i.test(name) ? account.parseDeviceModel(req.headers['x-yoru-device-model']) : '';
    const pair = tvPairings.start({ name, model });
    const path = `/tv/pair?code=${encodeURIComponent(pair.userCode)}`;
    return sendJson(res, 200, {
      // секрет устройства — только этому клиенту; на странице/в QR его нет
      deviceSecret: pair.deviceSecret,
      deviceCode: pair.deviceSecret, // обратная совместимость со старым клиентом ТВ
      userCode: pair.userCode,
      verificationUri: trustedTvOrigin() ? trustedTvOrigin() + '/tv/pair' : null,
      verificationUriComplete: trustedTvOrigin() ? trustedTvOrigin() + path : null,
      expiresIn: pair.expiresIn,
      interval: pair.interval,
    });
  }
  if (p === '/api/tv/pair/status' && (req.method === 'POST' || req.method === 'GET')) {
    if (req.method === 'GET') return sendJson(res, 405, { error: 'use_post' });
    let secret = '';
    if (req.method === 'POST') {
      let body = {};
      try { body = JSON.parse(await readBody(req, 4096) || '{}'); } catch { /* invalid */ }
      secret = String(body.deviceSecret || body.deviceCode || '');
    } else {
      secret = String(url.searchParams.get('deviceSecret') || url.searchParams.get('deviceCode') || '');
    }
    if (!secret) return sendJson(res, 400, { error: 'Нужен deviceSecret' });
    const r = tvPairings.poll(secret);
    if (r.status === 'approved') {
      // выдаём одноразовый токен устройства; храним только его хеш
      const raw = r.deviceToken;
      const hash = crypto.createHash('sha256').update(raw).digest('hex');
      devices[hash] = {
        uid: String(r.accountId), name: r.deviceName, created: Date.now(), lastSeen: Date.now(), source: 'device',
        ...(r.deviceModel ? { model: r.deviceModel } : {}),
      };
      saveDevices();
      const cu = users[String(r.accountId)] || {};
      return sendJson(res, 200, {
        status: 'approved', deviceToken: raw, deviceCode: raw,
        user: { id: cu.id ? (Number.isFinite(+cu.id) ? +cu.id : cu.id) : r.accountId, nickname: cu.nickname || '', avatar: cu.avatar || '' },
        capabilities: { tmdb: !!tmdbKey() },
      });
    }
    if (r.status === 'pending') return sendJson(res, 200, { status: 'pending', interval: r.interval, expiresIn: r.expiresIn });
    if (r.status === 'denied') return sendJson(res, 200, { status: 'denied' });
    // expired / consumed
    return sendJson(res, 410, { status: r.status });
  }
  if (p === '/api/tv/activation/status' && req.method === 'GET') {
    if (!req.authViaCookie || !accountOf(req.user?.id)) return sendJson(res, 403, { error: 'cookie_required' });
    const pairs = [...tvPairings.byDevice.values()].filter(p => p.ownerAccountId === String(req.user.id) && p.status === 'pending').map(p => tvPairings.pageView(p.userCode));
    return sendJson(res, 200, { pairs });
  }
  // Подтверждение/отказ конкретной заявки из сессии Yoru (защищённый POST)
  if ((p === '/api/tv/pair/confirm' || p === '/api/tv/pair/deny') && req.method === 'POST') {
    const u = req.user;
    if (!u) return sendJson(res, 401, { error: 'Нужен вход в Yoru' });
    if (!req.authViaCookie || !accountOf(u.id)) return sendJson(res, 403, { error: 'cookie_required' });
    if (!sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
    if (u.blocked || !allowedToEnter(u)) return sendJson(res, 403, { error: 'Доступ запрещён' });
    let code = '';
    try { code = String(JSON.parse(await readBody(req, 4096) || '{}').code || ''); } catch { /* invalid */ }
    if (!currentUser(req) || currentUser(req).id !== u.id) return sendJson(res, 403, { error: 'session_changed' });
    if (!code) return sendJson(res, 400, { error: 'Нужен код' });
    const r = p === '/api/tv/pair/confirm' ? tvPairings.approveByCode(code, String(u.id)) : tvPairings.denyByCode(code, String(u.id));
    if (r.error) return sendJson(res, r.error === 'not_owner' ? 403 : r.error === 'too_many' ? 429 : 410, { status: r.error });
    return sendJson(res, 200, { ok: true, pair: r.pair });
  }
  // Чтение заявки по короткому коду (только чтение; сессию не выдаёт)
  if (p === '/api/tv/pair/peek' && (req.method === 'GET' || req.method === 'HEAD')) {
    const code = String(url.searchParams.get('code') || '');
    const pair = tvPairings.peek(code);
    if (!pair) return sendJson(res, 410, { status: 'expired' });
    return sendJson(res, 200, { pair });
  }
  if (p === '/api/tv/pair/revoke' && req.method === 'POST') {
    // отзыв конкретной заявки (авторизованный пользователь или отказ)
    const u = req.user;
    if (!u) return sendJson(res, 401, { error: 'Нужен вход в Yoru' });
    if (!req.authViaCookie || !accountOf(u.id)) return sendJson(res, 403, { error: 'cookie_required' });
    if (!sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
    let code = '';
    try { code = String(JSON.parse(await readBody(req, 4096) || '{}').code || ''); } catch { /* invalid */ }
    const record = tvPairings.getByUserCode(code);
    if (!record || record.status === 'consumed' || record.expires <= Date.now()) return sendJson(res, 410, { status: record?.status || 'expired' });
    if (!tvPairings.revokeByUserCode(code, String(u.id))) return sendJson(res, 403, { error: 'not_owner' });
    return sendJson(res, 200, { ok: true });
  }
  // Страница подтверждения (GET): только читает заявку и показывает код/устройство
  if (p === '/tv/pair' && req.method === 'GET') {
    const code = String(url.searchParams.get('code') || '').toUpperCase();
    const u = currentUser(req);
    if (!u || !allowedToEnter(u) || !accountOf(u.id)) return redirect(res, '/login?next=' + encodeURIComponent('/tv/pair?code=' + code));
    if (!code) return send(res, 200, tvManualPage(), HTML, NO_STORE);
    const record = tvPairings.getByUserCode(code);
    if (record && record.ownerAccountId && record.ownerAccountId !== String(u.id)) return sendJson(res, 403, { error: 'not_owner' });
    const pair = tvPairings.pageView(code);
    if (!pair) return send(res, 410, tvPairPage(null, { error: 'Код устарел. Начните подключение в приложении заново.' }), HTML, NO_STORE);
    return send(res, 200, tvPairPage(pair, { code, user: u }), HTML, NO_STORE);
  }
  return sendJson(res, 404, { error: 'not found' });
}

// HTML-страница сверки и подтверждения. Сама по себе сессию не выдаёт.
function tvManualPage() {
  return page('Подключение Yoru TV', `<h1>Подключить телевизор</h1>
    <p>Введите код с экрана ТВ, затем сверьте устройство и подтвердите вход.</p>
    <form action="/tv/pair" method="get"><label>Код ТВ <input name="code" required maxlength="12" autocomplete="off"></label><button class="btn" type="submit">Сверить устройство</button></form>

`);
}

function tvPairPage(pair, { error = '', code = '', user = null } = {}) {
  if (error || !pair) return page('Подключение Yoru TV', `<div class="logo"><img class="mark" src="/logo.svg" alt="">Yoru <small>TV</small></div><h1>Не удалось</h1><p class="err">${esc(error || 'Код не найден.')}</p>`);
  const c = esc(pair.userCode);
  if (!user) {
    return page('Подключение Yoru TV', `<div class="logo"><img class="mark" src="/logo.svg" alt="">Yoru <small>TV</small></div>
      <h1>Войдите, чтобы подключить телевизор</h1>
      <p>Код на экране ТВ: <code>${c}</code>. Сначала войдите в Yoru, затем подтвердите подключение.</p>
      <p><a class="btn" href="/login?next=${encodeURIComponent('/tv/pair?code=' + encodeURIComponent(pair.userCode))}">Войти</a></p>`);
  }
  const deviceMark = `<div class="logo"><img class="mark" src="/logo.svg" alt="">Yoru</div>`;
  if (pair.status === 'expired') return page('Подключение устройства к Yoru', `${deviceMark}<h1>Код устарел</h1><p>Начните подключение в приложении заново.</p>`);
  if (pair.status === 'denied') return page('Подключение устройства к Yoru', `${deviceMark}<h1>Отклонено</h1><p>Это подключение было отклонено.</p>`);
  if (pair.status === 'approved' || pair.status === 'consumed') return page('Подключение устройства к Yoru', `${deviceMark}<h1>Ваше устройство подключено</h1><p>Можно вернуться в приложение.</p>`);
  // pending: просим сверить код и устройство, затем явное подтверждение
  return page('Подключение устройства к Yoru', `${deviceMark}
    <h1>Подтвердите подключение</h1>
    <p>Сверьте код в приложении, если он там показан:</p>
    <p style="font:700 2rem/1 ui-monospace,monospace;letter-spacing:.18em;color:#f2b544">${c}</p>
    <p>Устройство: <b>${esc(pair.deviceName)}</b></p>
    <form method="post" action="/api/tv/pair/confirm" data-code="${c}">
      <button class="btn" type="button" id="tvOk">Войти из аккаунта ${esc(user.nickname || '')}</button>
      <button class="btn" type="button" id="tvDeny">Отказать</button><button class="btn" type="button" id="tvRevoke">Отозвать заявку</button>
    </form>
    <p class="note">Ввод кода сам по себе сессию не выдаёт. Подтвердите, только если код совпал.</p>
    <script>
    (function(){
      var code=${JSON.stringify(pair.userCode)};
      var b=document.getElementById('tvOk');
      ['Deny','Revoke'].forEach(function(action){document.getElementById('tv'+action).onclick=async function(){var r=await fetch('/api/tv/pair/'+action.toLowerCase(),{method:'POST',headers:{'Content-Type':'application/json','X-Yoru':'1'},body:JSON.stringify({code:code})});if(r.ok)location.href='/tv/pair';};});
      b.addEventListener('click',async function(){
        b.disabled=true;
        try{var r=await fetch('/api/tv/pair/confirm',{method:'POST',headers:{'Content-Type':'application/json','X-Yoru':'1'},body:JSON.stringify({code:code})});
          var j=await r.json(); if(r.ok){location.reload();}else{b.disabled=false;alert((j&&j.status)||'Ошибка');}
        }catch(e){b.disabled=false;alert('Нет связи с сервером');}
      });
    })();
    </script>`);
}

/* ---- вход по токену Shikimori (Yoru TV и другие клиенты без cookie) ---- */
const bearerCache = new Map(); // sha256(токен) → { uid, until }
// Возвращает пользователя или null; причину отказа кладёт в req.bearerError (её показывает телевизор)
async function userFromBearer(req) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '');
  if (!m) return null;
  const key = crypto.createHash('sha256').update(m[1]).digest('hex');
  let hit = bearerCache.get(key);
  if (!hit || hit.until < Date.now()) {
    let r;
    try { r = await shikiFetch(SHIKI + '/api/users/whoami', { token: m[1] }); }
    catch (e) {
      // После истечения кеша нужна новая проверка whoami.
      req.bearerError = 'Shikimori недоступен для проверки токена'; return null;
    }
    if (r) {
      if (!r.ok) { bearerCache.delete(key); req.bearerError = `Shikimori не подтвердил токен (HTTP ${r.status})`; return null; }
      const me = await r.json().catch(() => null);
      const sid = normShikiId(me && me.id);
      if (!sid) { req.bearerError = 'Shikimori не вернул стабильный ID в whoami'; return null; }
      hit = { uid: sid, nickname: me.nickname || '', avatar: me.avatar || (me.image && me.image.x80) || '', until: Date.now() + 15 * 60e3 };
      if (bearerCache.size > 500) bearerCache.delete(bearerCache.keys().next().value);
      bearerCache.set(key, hit);
    }
  }
  let u = users[hit.uid];
  // зашёл с телевизора раньше, чем на сайт: заводим пользователя, если ник в списке доступа
  if (!u) {
    const draft = { id: hit.uid, appearance: appearance(settings.appearance), nickname: hit.nickname, avatar: hit.avatar, created: Date.now(), anime365: '', video: 'default', traffic: {} };
    if (!allowedToEnter(draft)) { req.bearerError = `Ника ${hit.nickname} нет в списке доступа Yoru`; return null; }
    u = users[hit.uid] = draft; saveUsers();
  }
  if (u.blocked) { req.bearerError = 'Доступ для этого аккаунта закрыт администратором'; return null; }
  if (!allowedToEnter(u)) { req.bearerError = `Ника ${u.nickname} нет в списке доступа Yoru`; return null; }
  // Учётная запись по ключу Shikimori ID (флаги провайдеров, роль) — так же, как после OAuth
  if (!accounts[hit.uid]) {
    accounts[hit.uid] = { id: hit.uid, nickname: u.nickname || hit.nickname, role: 'user', created: Date.now(), blocked: false, anime365: false, claim: null, shikimori: { id: hit.uid, nickname: u.nickname || hit.nickname, avatar: u.avatar || hit.avatar, at: Date.now() } };
    saveAccounts();
  }
  migrateLinkedAccountData(hit.uid); saveAccounts();
  req.bearer = true;
  req.authViaBearer = true;
  req.deviceOwnerKey = hit.uid;
  u.lastSeen = Date.now();
  return u;
}

/* ------------------------------------------------------------- «я» */
function meObject(u) {
  const t = traffic(u);
  const acc = accountOf(u.id);
  return {
    id: u.id, nickname: u.nickname, avatar: u.avatar,
    anime365: !!(u.anime365 && (typeof u.anime365 !== 'string' ? true : u.anime365)), sharedAnime365: !!SHARED_365,
    video: videoLevel(u), dailyCapMB: settings.dailyCapMB, trafficToday: t.today || 0,
    appearance: u.appearance,
    tmdb: !!tmdbKey(),
    // Аккаунт по ключу Shikimori ID; провайдеры без секретов.
    account: {
      id: String(u.id),
      shikimori: !!((acc && acc.shikimori && acc.shikimori.id) || u.token),
      role: (acc && acc.role) || 'user',
      anime365: !!u.anime365,
    },
  };
}
const authObject = (u) => ({ configured: !!app, loggedIn: !!u.token, expired: !u.token, user: { id: +u.id, nickname: u.nickname, avatar: u.avatar }, scope: (u.token && u.token.scope) || '', origin: SHIKI });

async function check365(tok) {
  if (!tok) return { ok: false, error: 'Токен не задан.' };
  try {
    const feed = await (await fetch(`${SITE}/api/translations?feed=recent&limit=1`, { headers: { 'User-Agent': UA365 } })).json();
    const id = feed && feed.data && feed.data[0] && feed.data[0].id;
    const j = await (await fetch(`${SITE}/api/translations/embed/${id}?access_token=${encodeURIComponent(tok)}`, { headers: { 'User-Agent': UA365 } })).json();
    if (j.error) return { ok: false, error: j.error.message, code: j.error.code };
    return { ok: true };
  } catch (e) { return { ok: false, error: 'Нет связи с Anime365: ' + e.message }; }
}

/* ---- позиции просмотра: одни и те же на всех устройствах ----
 * progress.json: { [uid]: { [eid Anime365]: { t, d, at, aid, n, ep, tr, title, name, poster } } } */
const journal = require('./server/watch-journal.cjs');
const journals = readJson('watch-journal.json', {});
const journalOf = u => journals[dataKey(u.id)] ||= { items: [] };
let journalTimer;
function saveJournal() {
  if (journalTimer) return;
  journalTimer = setTimeout(() => {
    journalTimer = null;
    try { writeJson('watch-journal.json', journals); }
    catch (e) { console.error('[yoru] watch-journal:', e.message); }
  }, 500);
}
const progress = readJson('progress.json', {});
const saveProgress = () => saveLater('progress.json', () => progress);
const PROGRESS_MAX = 1500;
const cleanStr = (v, n = 200) => (v == null ? '' : String(v).slice(0, n));
// Завершённая серия для обзора: реальная длительность и просмотр >= 85%.
const isCompleted = (t, d) => Number.isFinite(d) && d > 60 && Number.isFinite(t) && t >= d * .85;
function recordedCompletion(entry) {
  if (!entry) return 0;
  if (Number.isFinite(entry.cm) && entry.cm > 0) return entry.cm;
  if (!isCompleted(entry.t, entry.d)) return 0;
  return [entry.cat, entry.at].find((at) => Number.isFinite(at) && at > 0) || 0;
}

/* ---- выбор ключа данных по стабильному Shikimori ID ----
 * dataKey(ownerKey) — единственный ключ хранилища progress/prefs. По умолчанию
 * совпадает с Shikimori ID. Если ранее привязанная Yoru-запись (ключ accountId)
 * была безопасно сопоставлена подтверждённому Shikimori ID (claims.sidData),
 * данные читаются и пишутся по прежнему ключу без копирования. Конфликт не
 * создаёт соответствие — старые файлы остаются на месте. */
function dataKey(ownerKey) {
  return account.sidDataKey(claims.sidData, String(ownerKey)) || String(ownerKey);
}
// Слитое представление прогресса (для единственного ключа это просто его бокс).
// Учитывает tombstones (prefs.forgotten): забытый тайтл не показывается,
// пока не появится запись новее метки удаления.
function mergedProgressBox(ownerKey) {
  const key = dataKey(ownerKey);
  return { ...(progress[key] || {}) };
}
// Слитое представление prefs (единственный ключ после перехода на Shikimori ID).
function mergedPrefs(ownerKey) {
  const key = dataKey(ownerKey);
  return { ...(prefs[key] || {}) };
}
// Перевод, с которым смотрели серию: id перевода Anime365 (свой у каждой серии) и автор+тип — по ним
// на следующей серии выбирается та же озвучка. Пустые поля не затирают известные.
const TR_KINDS = ['voice', 'sub', 'raw'];
function trFields(x, prev = {}) {
  const tr = Number(x.tr) || 0, author = cleanStr(x.trAuthor, 200), kind = TR_KINDS.includes(x.trKind) ? x.trKind : '';
  if (!tr && !author) return prev.tr || prev.trAuthor ? { tr: prev.tr || 0, trAuthor: prev.trAuthor || '', trKind: prev.trKind || '', trLang: prev.trLang || '' } : {};
  return { tr, trAuthor: author || (tr === prev.tr ? prev.trAuthor || '' : ''), trKind: kind || (tr === prev.tr ? prev.trKind || '' : ''), trLang: cleanStr(x.trLang, 8) };
}
function putProgress(u, items) {
  const box = progress[dataKey(u.id)] || (progress[dataKey(u.id)] = {});
  const now = Date.now();
  let n = 0;
  for (const x of Array.isArray(items) ? items.slice(0, 200) : []) {
    const eid = Number(x && x.eid);
    const t = Number(x.t), d = Number(x.d);
    if (!(eid > 0) || !Number.isFinite(t) || t < 0 || !Number.isFinite(d) || d < 0 || d > 6 * 3600) continue;
    const prev = box[eid] || {};
    const nextT = Math.round(Math.min(t, d || t) * 10) / 10, nextD = Math.round(d * 10) / 10;
    // at — серверный курсор для since, cat — время просмотра на устройстве (для
    // разрешения конфликтов, как в syncMerge). Принимаем запись, только если она
    // не старше уже сохранённой по своему eid: поздняя доставка старой серии и
    // запоздалый откат не перекрывают более свежую позицию.
    const hasCat = Number.isFinite(Number(x.cat)) && Number(x.cat) > 0;
    const cat = hasCat ? Math.min(Number(x.cat), now + 60e3) : now;
    if (hasCat && cat < (prev.cat || prev.at || 0)) continue;
    // Первое завершение фиксируется один раз (cm) и не сдвигается рутинными
    // обновлениями метаданных/позиции; месячный обзор опирается на него.
    const cm = recordedCompletion(prev) || (isCompleted(nextT, nextD) ? cat : 0);
    box[eid] = {
      ...(prev.sid ? { sid: prev.sid } : {}),
      t: nextT, d: nextD, at: now, cat,
      ...(cm ? { cm } : {}),
      aid: Number(x.aid) || prev.aid || 0, n: Number(x.n) || prev.n || 0, ep: cleanStr(x.ep, 80) || prev.ep || '',
      ...trFields(x, prev),
      title: cleanStr(x.title) || prev.title || '', name: cleanStr(x.name) || prev.name || '', poster: cleanStr(x.poster, 400) || prev.poster || '',
    };
    unforget(u, box[eid].aid, cat);
    n++;
  }
  const keys = Object.keys(box);
  if (keys.length > PROGRESS_MAX) {
    keys.sort((a, b) => box[a].at - box[b].at).slice(0, keys.length - PROGRESS_MAX).forEach((k) => delete box[k]);
  }
  if (n) saveProgress();
  return n;
}
function getProgress(u, url) {
  const box = mergedProgressBox(u.id);
  const eid = url.searchParams.get('eid'), aid = Number(url.searchParams.get('aid')), since = Number(url.searchParams.get('since')) || 0;
  let list = Object.entries(box).map(([k, v]) => ({ eid: +k, ...v }));
  if (eid) list = list.filter((x) => String(x.eid) === eid);
  if (aid) list = list.filter((x) => x.aid === aid);
  if (since) list = list.filter((x) => x.at > since);
  list.sort((a, b) => b.at - a.at);
  return { items: list.slice(0, Number(url.searchParams.get('limit')) || 500), forgotten: forgottenSince(u, since), now: Date.now() };
}

function accountOverview(user) {
  const entries = Object.values(mergedProgressBox(user.id));
  const titles = new Set();
  const titleBySeries = new Map();
  for (const { aid, sid } of entries) {
    if (aid > 0 && sid > 0) titleBySeries.set(sid, aid);
  }
  let episodes = 0;
  let seconds = 0;
  // Месяц завершения серии: реальная сохранённая длительность, отнесённая к
  // календарному месяцу (UTC) по времени записи — cat (время устройства) при
  // наличии, иначе at (время сервера). Ничего не сочиняем для пустых месяцев.
  const byMonth = new Map();
  for (const entry of entries) {
    if (!Number.isFinite(entry.d) || entry.d <= 60 || !Number.isFinite(entry.t) || entry.t < entry.d * .85) continue;
    episodes++;
    seconds += entry.d;
    const at = recordedCompletion(entry);
    if (Number.isFinite(at) && at > 0) {
      const month = account.utcMonth(at);
      const agg = byMonth.get(month) || { minutes: 0, episodes: 0 };
      agg.minutes += entry.d / 60;
      agg.episodes += 1;
      byMonth.set(month, agg);
    }
    const aid = entry.aid || titleBySeries.get(entry.sid);
    if (aid > 0) titles.add(`mal:${aid}`);
    else if (entry.sid > 0) titles.add(`series:${entry.sid}`);
  }
  const months = account.monthRange(Date.now(), 12);
  const monthly = months.map((month) => {
    const agg = byMonth.get(month) || { minutes: 0, episodes: 0 };
    return { month, minutes: Math.round(agg.minutes), episodes: agg.episodes };
  });
  const deviceCount = publicDevices(user.id).length;
  return { episodes, titles: titles.size, minutes: Math.round(seconds / 60), devices: deviceCount, monthly };
}
/* ---- убрать тайтл из «Продолжить просмотр» (запущен случайно) — на всех устройствах ----
 * Позиции его серий удаляются, а в prefs.json остаётся отметка { [MAL id | '*']: время }, чтобы
 * другие устройства убрали его из своей локальной истории при следующей синхронизации. */
function forgetTitles(u, aids, all, { at: devAt = 0, before = Infinity } = {}) {
  const box = progress[dataKey(u.id)] || (progress[dataKey(u.id)] = {});
  const now = Date.now();
  const p = prefs[dataKey(u.id)] || (prefs[dataKey(u.id)] = { trRank: {} });
  const f = p.forgotten || (p.forgotten = {});
  const info = p.forgottenInfo || (p.forgottenInfo = {});   // для Yoru TV: метки history[].del
  journal.forget(journalOf(u), aids, all, Math.min(devAt || now, now));
  saveJournal();
  if (all) aids = [...new Set(Object.values(box).map((x) => x.aid).filter(Boolean))];
  let n = 0;
  for (const aid of aids) {
    let last = null;
    for (const [eid, x] of Object.entries(box)) {
      if (x.aid !== aid) continue;
      if (!last || (x.at || 0) > (last.x.at || 0)) last = { eid: +eid, x };
      // запись новее метки (смотрели уже после удаления) — оставляем
      if ((x.cat || x.at || 0) <= before) { delete box[eid]; n++; }
    }
    f[aid] = now;
    info[aid] = { eid: last ? last.eid : (info[aid] && info[aid].eid) || 0, sid: (last && last.x.sid) || (info[aid] && info[aid].sid) || 0, at: devAt || now, st: now };
  }
  if (all) {
    for (const [eid, x] of Object.entries(box)) if (!x.aid && (x.cat || x.at || 0) <= before) { delete box[eid]; n++; }
    f['*'] = now;
  }
  // старые отметки не нужны: все устройства давно синхронизировались
  for (const [k, at] of Object.entries(f)) if (now - at > 90 * 86400e3) { delete f[k]; delete info[k]; }
  saveProgress(); savePrefs();
  return n;
}
// Новый обычный просмотр тайтла снимает метку удаления (запись новее метки)
function unforget(u, aid, at) {
  const p = prefs[dataKey(u.id)];
  if (!aid || !p || !p.forgotten || !p.forgotten[aid]) return;
  const info = (p.forgottenInfo || {})[aid];
  if (at <= Math.max(p.forgotten[aid], (info && info.at) || 0)) return;
  delete p.forgotten[aid];
  if (p.forgottenInfo) delete p.forgottenInfo[aid];
  savePrefs();
}
function forgottenSince(u, since) {
  const f = mergedPrefs(u.id).forgotten || {};
  return Object.fromEntries(Object.entries(f).filter(([, at]) => !since || at > since));
}

/* ---- /api/sync — формат Yoru TV поверх того же хранилища, что и /me/progress ----
 * GET  /api/sync?since=<ms> → { now, progress: { [eid]: { t, d, at, sid, mal, tr, st } }, history: [{ eid, sid, mal, n, ep, title, poster, tr, trKind, trLang, trAuthor, del?, at, st }] }
 * POST /api/sync { progress: { [eid]: { t, d, at, sid?, mal? } }, history: [{ eid, sid?, mal?, n?, ep?, title?, poster?, at }] } → { ok, now }
 * at — время устройства (по нему решаются конфликты), st — время сервера (по нему работает since). */
function syncView(u, since) {
  const box = mergedProgressBox(u.id);
  const out = { progress: {}, history: [] };
  const latest = new Map(); // тайтл → самая свежая серия
  for (const [eid, x] of Object.entries(box)) {
    const st = x.at || 0;
    const at = x.cat || x.at || 0;
    const trOut = x.tr || x.trAuthor ? { ...(x.tr ? { tr: x.tr } : {}), ...(x.trAuthor ? { trAuthor: x.trAuthor } : {}), ...(x.trKind ? { trKind: x.trKind } : {}) } : {};
    if (x.d > 0 && (!since || st > since)) out.progress[eid] = { t: Math.round(x.t), d: Math.round(x.d), at, st, ...(x.sid ? { sid: x.sid } : {}), ...(x.aid ? { mal: x.aid } : {}), ...trOut, ...(x.trLang ? { trLang: x.trLang } : {}) };
    const title = x.aid || (x.sid ? 's' + x.sid : 'e' + eid);
    const prev = latest.get(title);
    if (!prev || st > prev.st) latest.set(title, { eid: +eid, st, at, x });
  }
  for (const { eid, st, at, x } of latest.values()) {
    if (since && st <= since) continue;
    const h = { eid, at, st };
    if (x.sid) h.sid = x.sid;
    if (x.aid) h.mal = x.aid;
    if (x.n) h.n = x.n;
    if (x.ep) h.ep = x.ep;
    if (x.title || x.name) h.title = x.title || x.name;
    if (x.poster) h.poster = x.poster;
    if (x.tr) h.tr = x.tr;
    if (x.trAuthor) h.trAuthor = x.trAuthor;
    if (x.trKind) h.trKind = x.trKind;
    if (x.trLang) h.trLang = x.trLang;
    out.history.push(h);
  }
  // метки удаления из «Продолжить просмотр»
  const info = mergedPrefs(u.id).forgottenInfo || {};
  for (const [aid, inf] of Object.entries(info)) {
    if (!inf.eid || (since && inf.st <= since)) continue;
    out.history.push({ eid: inf.eid, ...(inf.sid ? { sid: inf.sid } : {}), mal: +aid, del: true, at: inf.at, st: inf.st });
  }
  out.history.sort((a, b) => b.at - a.at);
  out.history = out.history.slice(0, 60);
  return out;
}
function syncMerge(u, body) {
  const box = progress[dataKey(u.id)] || (progress[dataKey(u.id)] = {});
  const now = Date.now();
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  // тайтл убрали из «Продолжить» — старые записи с телевизора его не возвращают, новый просмотр — возвращает
  const isForgotten = (mal, at) => {
    const forgot = mergedPrefs(u.id).forgotten || {};
    return at <= Math.max(forgot['*'] || 0, (mal && forgot[mal]) || 0);
  };
  let n = 0;
  const inP = body && body.progress && typeof body.progress === 'object' ? body.progress : {};
  for (const [k, p] of Object.entries(inP).slice(0, 2000)) {
    const eid = num(k), t = num(p && p.t), d = num(p && p.d), at = num(p && p.at);
    if (!(eid > 0) || d <= 0 || d > 6 * 3600 || t < 0 || at <= 0) continue;
    if (isForgotten(num(p.mal) || (box[eid] && box[eid].aid), at)) continue;
    const old = box[eid];
    if (old && at <= (old.cat || old.at || 0)) continue;   // на сервере запись новее
    const nextT = Math.round(Math.min(t, d) * 10) / 10, nextD = Math.round(d * 10) / 10;
    // Первое завершение (cm) не перезаписывается рутинной синхронизацией.
    const cm = recordedCompletion(old) || (isCompleted(nextT, nextD) ? Math.min(at, now) : 0);
    box[eid] = { ...(old || {}), t: nextT, d: nextD, at: now, cat: Math.min(at, now + 60e3),
      ...(cm ? { cm } : {}),
      ...(num(p.sid) ? { sid: num(p.sid) } : {}), ...(num(p.mal) ? { aid: num(p.mal) } : {}), ...trFields(p, old || {}) };
    unforget(u, box[eid].aid, at);
    n++;
  }
  const inH = body && Array.isArray(body.history) ? body.history.slice(0, 200) : [];
  for (const h of inH) {
    const eid = num(h && h.eid);
    if (!(eid > 0) || !num(h.at)) continue;
    // history[].del: true — тайтл убрали из «Продолжить просмотр» на телевизоре
    if (h.del === true) {
      let aid = num(h.mal) || (box[eid] && box[eid].aid) || 0;
      if (!aid && num(h.sid)) { const e = Object.values(box).find((x) => x.sid === num(h.sid) && x.aid); aid = e ? e.aid : 0; }
      const inf = aid && prefs[dataKey(u.id)] && prefs[dataKey(u.id)].forgottenInfo && prefs[dataKey(u.id)].forgottenInfo[aid];
      if (aid && num(h.at) > ((inf && inf.at) || 0)) { forgetTitles(u, [aid], false, { at: Math.min(num(h.at), now + 60e3), before: num(h.at) }); n++; }
      continue;
    }
    if (isForgotten(num(h.mal) || (box[eid] && box[eid].aid), num(h.at))) continue;
    const old = box[eid] || { t: 0, d: 0, at: now, cat: num(h.at) };
    const cm = recordedCompletion(old);
    box[eid] = { ...old, ...(cm ? { cm } : {}),
      ...(num(h.sid) ? { sid: num(h.sid) } : {}), ...(num(h.mal) ? { aid: num(h.mal) } : {}), ...(h.n != null && num(h.n) ? { n: num(h.n) } : {}),
      ...(h.ep ? { ep: cleanStr(h.ep, 80) } : {}), ...(h.title ? { title: cleanStr(h.title) } : {}), ...(h.poster ? { poster: cleanStr(h.poster, 400) } : {}),
      ...(h.tr || h.trAuthor ? trFields(h, old) : {}) };
    unforget(u, box[eid].aid, num(h.at));
    // история новее позиции — значит, тайтл открывали только что: поднимаем в «Продолжить»
    if (num(h.at) > (old.cat || 0)) { box[eid].at = now; box[eid].cat = Math.min(num(h.at), now + 60e3); }
    n++;
  }
  const keys = Object.keys(box);
  if (keys.length > PROGRESS_MAX) keys.sort((a, b) => box[a].at - box[b].at).slice(0, keys.length - PROGRESS_MAX).forEach((k) => delete box[k]);
  if (n) saveProgress();
  return now;
}
async function handleSync(req, res, url) {
  const u = req.user;
  if (req.method === 'GET' && url.searchParams.get('journal') === '1') {
    res.setHeader('Cache-Control', 'private, no-store');
    return sendJson(res, 200, { sessions: journalOf(u).items });
  }
  if (req.method === 'GET') return sendJson(res, 200, { now: Date.now(), ...syncView(u, Number(url.searchParams.get('since')) || 0), prefs: prefsOf(u), forgotten: forgottenSince(u, Number(url.searchParams.get('since')) || 0) });
  if (req.method !== 'POST' && req.method !== 'PUT') return sendJson(res, 405, { error: 'Method not allowed' });
  if (!req.bearer && !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
  let body;
  try { body = JSON.parse((await readBody(req, 512 * 1024)) || '{}'); } catch { return sendJson(res, 400, { error: 'Bad JSON' }); }
  if (Array.isArray(body?.sessions)) {
    journal.merge(journalOf(u), body.sessions);
    saveJournal();
    return sendJson(res, 200, { ok: true, journal: true });
  }
  if (body && body.prefs) putPrefs(u, body.prefs);
  sendJson(res, 200, { ok: true, now: syncMerge(u, body) });
}

/* ---- предпочтения переводов, общие для всех устройств ----
 * prefs.json: { [uid]: { trKind: 'auto'|'voice'|'sub', trKindAt, trRank: { [автор]: { author, kind, count, last, pinned, at } }, at } }
 * Слияние по каждому автору отдельно: побеждает запись с бо́льшим at (время устройства). */
const prefs = readJson('prefs.json', {});
const savePrefs = () => saveLater('prefs.json', () => prefs);
function prefsOf(u) { const p = mergedPrefs(u.id); return { trKind: p.trKind || 'auto', trKindAt: p.trKindAt || 0, trRank: p.trRank || {}, at: p.at || 0 }; }
function putPrefs(u, b) {
  const p = prefs[dataKey(u.id)] || (prefs[dataKey(u.id)] = { trRank: {} });
  const now = Date.now();
  let changed = false;
  if (b.trKind && ['auto', 'voice', 'sub'].includes(b.trKind) && Number(b.trKindAt || now) > (p.trKindAt || 0)) {
    p.trKind = b.trKind; p.trKindAt = Math.min(Number(b.trKindAt) || now, now + 60e3); changed = true;
  }
  const rank = b.trRank && typeof b.trRank === 'object' ? b.trRank : {};
  for (const [k0, r] of Object.entries(rank).slice(0, 300)) {
    const k = cleanStr(k0, 120);
    if (!k || !r) continue;
    const at = Math.min(Number(r.at) || Number(r.last) || 0, now + 60e3);
    const old = p.trRank[k];
    if (old && at <= (old.at || 0)) continue;
    if (r.deleted) p.trRank[k] = { deleted: true, at };
    else p.trRank[k] = { author: cleanStr(r.author, 200), kind: TR_KINDS.includes(r.kind) ? r.kind : 'voice', count: Math.max(0, Math.min(1e5, Number(r.count) || 0)), last: Number(r.last) || 0, pinned: !!r.pinned, at };
    changed = true;
  }
  if (changed) { p.at = now; savePrefs(); }
  return prefsOf(u);
}

async function handleMe(req, res, url) {
  const u = req.user;
  const p = url.pathname;
  // ---- Профиль Yoru: аккаунт, привязки, сброс ----
  if (p === '/me/account') {
    if (req.method !== 'GET') return send(res, 405, 'method not allowed');
    const acc = accountOf(u.id);
    return sendJson(res, 200, {
      account: acc ? account.publicAccount(acc) : { id: String(u.id), login: null, role: 'user', providers: { shikimori: !!u.token, anime365: !!(u.anime365) } },
      me: meObject(u),
      shikimori: acc && acc.shikimori ? { id: acc.shikimori.id, nickname: acc.shikimori.nickname, avatar: acc.shikimori.avatar, at: acc.shikimori.at } : (u.token ? { linked: true } : null),
      claim: acc?.claim || null,
    });
  }
  if (p === '/me/devices') {
    if (req.method !== 'GET') return send(res, 405, 'method not allowed');
    if (!req.authViaCookie && !req.authViaDevice) return sendJson(res, 403, { error: 'forbidden' });
    return sendJson(res, 200, { devices: publicDevices(u.id, req.deviceHash, req.sid) });
  }
  if (p === '/me/devices/revoke') {
    if (req.method !== 'POST') return send(res, 405, 'method not allowed');
    if ((!req.authViaCookie && !req.authViaDevice) || !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
    const b = await readJsonBody(req);
    if (!revokeOwnerDevice(u.id, b && b.id, req.deviceHash, req.sid)) return sendJson(res, 404, { error: 'not found' });
    res.writeHead(204, NO_STORE);
    return res.end();
  }
  if (p === '/me/overview') {
    if (req.method !== 'GET') return send(res, 405, 'method not allowed');
    return sendJson(res, 200, accountOverview(u));
  }
  if (p === '/me/progress/forget') {
    if (req.method !== 'POST') return send(res, 405, 'method not allowed');
    if (!req.bearer && !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
    const b = await readJsonBody(req);
    const aids = (Array.isArray(b.aids) ? b.aids : [b.aid]).map(Number).filter((x) => x > 0).slice(0, 200);
    if (!b.all && !aids.length) return sendJson(res, 400, { error: 'Нужен aid' });
    return sendJson(res, 200, { removed: forgetTitles(u, aids, !!b.all), now: Date.now() });
  }
  if (p === '/me/progress') {
    if (req.method === 'GET') return sendJson(res, 200, getProgress(u, url));
    if (req.method !== 'POST') return send(res, 405, 'method not allowed');
    if (!req.bearer && !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
    const b = await readJsonBody(req);
    return sendJson(res, 200, { saved: putProgress(u, b.items || [b]), now: Date.now() });
  }
  if (p === '/me/prefs') {
    if (req.method === 'GET') return sendJson(res, 200, prefsOf(u));
    if (!req.bearer && !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
    return sendJson(res, 200, putPrefs(u, await readJsonBody(req)));
  }
  if (req.method === 'GET') return sendJson(res, 200, meObject(u));
  if (req.bearer || !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
  const b = await readJsonBody(req);
  if (p === '/me/anime365') {
    const tok = String(b.token || '').trim();
    if (tok) {
      const k = vault();
      if (!k) return sendJson(res, 500, { error: 'Сервер не может сохранить секрет: хранилище не настроено.' });
      u.anime365 = account.encryptSecret(k, tok);
      const acc = accountOf(u.id);
      if (acc) { acc.anime365 = true; saveAccounts(); }
    } else {
      u.anime365 = '';
      const acc = accountOf(u.id);
      if (acc) { acc.anime365 = false; saveAccounts(); }
    }
    saveUsers();
    return sendJson(res, 200, meObject(u));
  }
  if (p === '/me/check365') return sendJson(res, 200, await check365(String(b.token || '').trim() || anime365Token(u)));
  sendJson(res, 404, { error: 'not found' });
}

/* ------------------------------------------------------------- панель администратора: /admin_panel */
const scrypt = (pw, salt) => crypto.scryptSync(String(pw), salt, 32).toString('hex');
const sameText = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};
function checkAdmin(login, pw) {
  if (adminFromEnv()) return sameText(login, ENV_ADMIN_LOGIN) & sameText(pw, ENV_ADMIN_PASSWORD) ? true : false;
  if (!adminStore.hash) return false;
  return !!(sameText(String(login).toLowerCase(), adminStore.login) & sameText(scrypt(pw, adminStore.salt), adminStore.hash));
}
const ADMIN_DAYS = 14;
function currentAdmin(req) {
  const sid = cookies(req).yoru_v3_adm;
  const s = sid && adminStore.sessions[sid];
  if (!s || !adminConfigured()) return false;
  if (Date.now() - (s.seen || s.at) > ADMIN_DAYS * 86400e3 || (s.epoch || 0) !== (adminStore.epoch || 0)) { delete adminStore.sessions[sid]; saveAdmin(); return false; }
  if (Date.now() - (s.seen || 0) > 60e3) { s.seen = Date.now(); saveAdmin(); }
  req.adminSid = sid;
  req.authViaCookie = true;
  return true;
}
const failedAdmin = new Map(); // ip → { n, at }
function tooMany(req) {
  const f = failedAdmin.get(clientIp(req));
  return f && Date.now() - f.at < 15 * 60e3 && f.n >= 10;
}
function failed(req) {
  const ip = clientIp(req);
  const f = failedAdmin.get(ip) || { n: 0, at: 0 };
  if (Date.now() - f.at > 15 * 60e3) f.n = 0;
  failedAdmin.set(ip, { n: f.n + 1, at: Date.now() });
}
function adminPage(title, form, err = '') {
  return page(`Yoru — ${title}`, `<div class="logo"><img class="mark" src="/logo.svg" alt="">Yoru<small>администрирование</small></div><h1>${esc(title)}</h1>${err ? `<p class="err">${esc(err)}</p>` : ''}${form}`);
}
const setupForm = (err) => adminPage('Первый запуск', `<p>Создайте логин и пароль администратора. Код первого запуска напечатан в журнале сервера
  (<code>docker compose logs yoru</code> или <code>journalctl -u yoru</code>).</p>
  <form method="post" action="/admin_panel/setup">
  <label>Код первого запуска<input name="code" required autocomplete="off" autocapitalize="characters"></label>
  <label>Логин<input name="login" required autocomplete="username" minlength="3" maxlength="40"></label>
  <label>Пароль<input name="password" type="password" required autocomplete="new-password" minlength="10"></label>
  <label>Пароль ещё раз<input name="password2" type="password" required autocomplete="new-password" minlength="10"></label>
  <button class="btn">Создать администратора</button></form>
  <p class="note">Этот вход нужен только для администрирования и не связан с аккаунтами Shikimori.</p>`, err);
const loginForm = (err) => adminPage('Вход администратора', `<form method="post" action="/admin_panel/login">
  <label>Логин<input name="login" required autocomplete="username"></label>
  <label>Пароль<input name="password" type="password" required autocomplete="current-password"></label>
  <button class="btn">Войти</button></form>`, err);

function startAdminSession(req, res) {
  const sid = crypto.randomBytes(32).toString('hex');
  adminStore.sessions[sid] = { at: Date.now(), seen: Date.now(), epoch: adminStore.epoch || 0, ip: clientIp(req) };
  saveAdmin();
  res.writeHead(303, { Location: '/admin_panel', 'Set-Cookie': `yoru_v3_adm=${sid}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${ADMIN_DAYS * 86400}${isHttps(req) ? '; Secure' : ''}`, ...NO_STORE });
  res.end();
}
async function handleAdminPanel(req, res, url) {
  const p = url.pathname.replace(/\/+$/, '') || '/admin_panel';
  if (p === '/admin_panel/logout') {
    if (req.method === 'GET' || req.method === 'HEAD') return redirect(res, '/admin_panel');
    if (req.method !== 'POST' || !originTrusted(req) || req.headers['x-yoru'] !== '1') return sendJson(res, 403, { error: 'forbidden' });
    const sid = cookies(req).yoru_v3_adm;
    if (sid && adminStore.sessions[sid]) { delete adminStore.sessions[sid]; saveAdmin(); }
    return redirect(res, '/admin_panel', { 'Set-Cookie': 'yoru_v3_adm=; Path=/; Max-Age=0' });
  }
  if (req.method === 'POST') {
    if (tooMany(req)) return send(res, 429, adminPage('Слишком много попыток', '<p>Подождите 15 минут.</p>'), HTML, NO_STORE);
    const b = new URLSearchParams(await readBody(req, 8192));
    if (p === '/admin_panel/setup') {
      if (adminConfigured()) return redirect(res, '/admin_panel');
      const code = String(b.get('code') || '').trim().toUpperCase();
      if (!setupCode || !sameText(code, setupCode)) { failed(req); await new Promise((r) => setTimeout(r, 800)); return send(res, 400, setupForm('Неверный код. Он напечатан в журнале сервера при запуске.'), HTML, NO_STORE); }
      const login = String(b.get('login') || '').trim().toLowerCase(), pw = String(b.get('password') || '');
      if (login.length < 3) return send(res, 400, setupForm('Логин — от 3 символов.'), HTML, NO_STORE);
      if (pw.length < 10) return send(res, 400, setupForm('Пароль — от 10 символов.'), HTML, NO_STORE);
      if (pw !== String(b.get('password2') || '')) return send(res, 400, setupForm('Пароли не совпадают.'), HTML, NO_STORE);
      adminStore.login = login; adminStore.salt = crypto.randomBytes(16).toString('hex'); adminStore.hash = scrypt(pw, adminStore.salt);
      adminStore.epoch = (adminStore.epoch || 0) + 1; adminStore.sessions = {};
      writeJson('admin.json', adminStore);
      setupCode = '';
      console.log(`  Администратор создан: ${login}`);
      return startAdminSession(req, res);
    }
    if (p === '/admin_panel/login') {
      if (!checkAdmin(b.get('login') || '', b.get('password') || '')) { failed(req); await new Promise((r) => setTimeout(r, 800)); return send(res, 401, loginForm('Неверный логин или пароль.'), HTML, NO_STORE); }
      failedAdmin.delete(clientIp(req));
      return startAdminSession(req, res);
    }
    return send(res, 404, 'not found');
  }
  if (!adminConfigured()) return send(res, 200, setupForm(), HTML, NO_STORE);
  if (!currentAdmin(req)) return send(res, 200, loginForm(), HTML, NO_STORE);
  return handleStatic(req, res, new URL('/admin.html', 'http://local'));
}

function adminState(req) {
  const list = Object.values(users).map((u) => {
    const t = traffic(u);
    return {
      id: u.id, nickname: u.nickname, avatar: u.avatar,
      blocked: !!u.blocked, video: u.video || 'default', effective: videoLevel(u), anime365: !!u.anime365, shiki: !!u.token,
      lastSeen: u.lastSeen || 0, today: t.today || 0, month: t.monthBytes || 0, total: t.total || 0,
      sessions: Object.values(sessions).filter((s) => s.uid === u.id).length,
      allowed: allowedToEnter(u),
    };
  }).sort((a, b) => b.lastSeen - a.lastSeen);
  return {
    settings: { appearance: appearance(settings.appearance), access: settings.access, allow: settings.allow, defaultVideo: settings.defaultVideo, dailyCapMB: settings.dailyCapMB },
    requests: settings.requests || [],
    invites: [],
    accounts: Object.values(accounts).map((a) => ({
      id: a.id, login: a.login, nickname: a.nickname, role: a.role, created: a.created, blocked: !!a.blocked,
      shikimori: a.shikimori ? { id: a.shikimori.id, nickname: a.shikimori.nickname } : null,
      anime365: !!a.anime365, claim: a.claim || null,
    })).sort((a, b) => b.created - a.created),
    users: list,
    totals: { today: list.reduce((s, x) => s + x.today, 0), month: list.reduce((s, x) => s + x.month, 0) },
    app: app ? { client_id: app.client_id, name: app.name, fromEnv: !!app.fromEnv, scopes: app.scopes || ['user_rates'] } : null,
    redirectUri: redirectUri(req),
    shikiOrigin: SHIKI,
    tmdb: { configured: !!tmdbKey(), fromEnv: !!ENV_TMDB, hint: tmdbKey() ? tmdbKey().slice(0, 4) + '…' + tmdbKey().slice(-4) : '' },
    admin: { login: adminFromEnv() ? ENV_ADMIN_LOGIN : adminStore.login, fromEnv: adminFromEnv(), sessions: Object.keys(adminStore.sessions).length },
  };
}
async function handleAdmin(req, res, url) {
  if (!currentAdmin(req)) return sendJson(res, 401, { error: 'Нужен вход администратора' });
  if (req.method === 'GET') return sendJson(res, 200, adminState(req));
  if (!sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
  const b = await readJsonBody(req);
  const p = url.pathname;
  const LEVELS = ['direct', 'fallback', 'proxy'];
  if (p === '/admin/settings') {
    if ('appearance' in b) {
      if (!b.appearance || typeof b.appearance !== 'object' || Array.isArray(b.appearance))
        return sendJson(res, 400, { error: 'Неверный формат настроек оформления' });
      settings.appearance = appearance(b.appearance);
    }
    if (b.access) settings.access = b.access === 'open' ? 'open' : 'invite';

    if (LEVELS.includes(b.defaultVideo)) settings.defaultVideo = b.defaultVideo;
    if ('dailyCapMB' in b) settings.dailyCapMB = Math.max(0, Math.round(+b.dailyCapMB || 0));
    if ('tmdbKey' in b && !ENV_TMDB) {
      const k = String(b.tmdbKey || '').trim();
      if (k) {
        const ok = await tmdbCheck(k);
        if (!ok.ok) return sendJson(res, 400, { error: ok.error });
      }
      settings.tmdbKey = k;
      for (const key of Object.keys(artCache)) if (key[0] === 't' || key[0] === 'm') delete artCache[key];
      saveArt();
    }
    saveSettings();
  } else if (p === '/admin/allow') {
    const nick = String(b.nickname || '').trim().toLowerCase();
    if (!nick) return sendJson(res, 400, { error: 'Укажите ник' });
    if (b.remove) settings.allow = settings.allow.filter((x) => x !== nick);
    else if (!settings.allow.includes(nick)) settings.allow.push(nick);
    if (!b.remove && settings.requests) settings.requests = settings.requests.filter((x) => String(x.nickname).toLowerCase() !== nick && x.id !== nick);
    saveSettings();
  } else if (p === '/admin/user') {
    const u = users[String(b.id)];
    const acc = accounts[String(b.id)];
    if (!u && !acc) return sendJson(res, 404, { error: 'Нет такого пользователя' });
    const key = String(b.id);
    if (u) {
      if (b.video && (LEVELS.includes(b.video) || b.video === 'default')) u.video = b.video;
      if ('blocked' in b) u.blocked = !!b.blocked;
      if (b.resetTraffic) u.traffic = {};
    }
    if (acc && 'blocked' in b) acc.blocked = !!b.blocked;
    if (b.kick || b.blocked) {
      for (const [sid, s] of Object.entries(sessions)) if (s.uid === key || (acc && s.uid === acc.id)) delete sessions[sid];
      revokeDevicesFor(key); if (acc) revokeDevicesFor(acc.id);
    }
    if (b.forget) {
      delete users[key];
      delete journals[key]; saveJournal();
      delete progress[key]; saveProgress();
      delete prefs[key]; savePrefs();
      if (acc) { delete accounts[key]; saveAccounts(); }
      for (const [sid, s] of Object.entries(sessions)) if (s.uid === key) delete sessions[sid];
      settings.allow = settings.allow.filter((x) => x !== String(u ? u.nickname : '').toLowerCase() && x !== key);
      saveSettings();
    }
    saveUsers(); saveSessions(); saveAccounts();
  } else if (p === '/admin/app') {
    if (app && app.fromEnv) return sendJson(res, 400, { error: 'Приложение задано переменными окружения' });
    const id = String(b.client_id || '').trim();
    const secret = String(b.client_secret || '').trim() || (app && app.client_id === id ? app.client_secret : '');
    if (!id || !secret) return sendJson(res, 400, { error: 'Нужны Client ID и Client Secret' });
    app = { client_id: id, client_secret: secret, name: String(b.app_name || 'Yoru').trim() || 'Yoru', scopes: b.messages ? ['user_rates', 'messages'] : ['user_rates'] };
    saveApp();
  } else if (p === '/admin/password') {
    if (adminFromEnv()) return sendJson(res, 400, { error: 'Логин и пароль заданы переменными окружения — меняйте их там.' });
    if (!checkAdmin(adminStore.login, String(b.current || ''))) return sendJson(res, 400, { error: 'Текущий пароль неверный.' });
    const pw = String(b.password || '');
    if (pw.length < 10) return sendJson(res, 400, { error: 'Новый пароль — от 10 символов.' });
    if (b.login) adminStore.login = String(b.login).trim().toLowerCase();
    adminStore.salt = crypto.randomBytes(16).toString('hex'); adminStore.hash = scrypt(pw, adminStore.salt);
    // остальные входы администратора закрываются
    adminStore.epoch = (adminStore.epoch || 0) + 1;
    adminStore.sessions = { [req.adminSid]: { at: Date.now(), seen: Date.now(), epoch: adminStore.epoch } };
    writeJson('admin.json', adminStore);
  } else if (p === '/admin/logout-all') {
    adminStore.sessions = { [req.adminSid]: adminStore.sessions[req.adminSid] };
    saveAdmin();
  } else return sendJson(res, 404, { error: 'not found' });
  sendJson(res, 200, adminState(req));
}

/* ------------------------------------------------------------- картинки: баннеры, обложки, логотипы
 * Кэш на диске art.json:
 *   a<mal> — AniList { b: баннер, c: обложка }     k<mal> — Kitsu { b }
 *   m<mal> — TMDB-сопоставление { type, id } | {}   t<mal> — TMDB { b: фон без надписей, l: логотип названия }
 */
const artCache = readJson('art.json', {});
const saveArt = () => saveLater('art.json', () => artCache);
const fresh = (e) => e && Date.now() - e.at < (e.b || e.c || e.l || e.id ? 30 : 4) * 86400e3;
const IMG_ACCEPT = { Accept: 'application/json' };

async function anilistArt(ids) {
  const out = {};
  const query = 'query($ids:[Int]){Page(perPage:50){media(idMal_in:$ids,type:ANIME){idMal bannerImage coverImage{extraLarge large}}}}';
  try {
    const r = await fetch(ANILIST, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables: { ids } }) });
    const j = await r.json();
    if (j.errors && !j.data) throw new Error(j.errors[0].message);
    for (const m of (j.data && j.data.Page && j.data.Page.media) || []) {
      if (m.idMal) out[m.idMal] = { b: m.bannerImage || null, c: (m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || null };
    }
    for (const id of ids) if (!out[id]) out[id] = { b: null, c: null };
    return out;
  } catch (e) {
    console.warn('[yoru] AniList:', e.message);
    return null; // не кэшируем сбой
  }
}
async function kitsuBanner(id) {
  try {
    const q = `${KITSU}/mappings?filter[externalSite]=myanimelist/anime&filter[externalId]=${id}&include=item&fields[anime]=coverImage`;
    const r = await fetch(q, { headers: { Accept: 'application/vnd.api+json' } });
    if (!r.ok) return undefined;
    const j = await r.json();
    const item = (j.included || []).find((x) => x.type === 'anime');
    const c = item && item.attributes && item.attributes.coverImage;
    return c ? c.original || c.large || null : null;
  } catch { return undefined; }
}

/* ---- TMDB («как на AniScroll»): фон без надписей и логотип названия ---- */
async function tmdbGet(pathAndQuery, key = tmdbKey()) {
  const bearer = key.length > 60 && key.includes('.');
  const u = new URL(TMDB + pathAndQuery);
  if (!bearer) u.searchParams.set('api_key', key);
  const r = await fetch(u, { headers: { ...IMG_ACCEPT, ...(bearer ? { Authorization: 'Bearer ' + key } : {}) } });
  if (r.status === 404) return null;
  if (!r.ok) throw Object.assign(new Error('TMDB ' + r.status), { status: r.status });
  return r.json();
}
async function tmdbCheck(key) {
  try { await tmdbGet('/configuration', key); return { ok: true }; }
  catch (e) { return { ok: false, error: e.status === 401 ? 'TMDB не принял ключ.' : 'Нет связи с TMDB: ' + e.message }; }
}
const isAnimation = (x) => !!x && ((x.genre_ids || []).includes(16) || (x.genres || []).some((g) => g.id === 16));
async function tmdbMap(mal) {
  const c = artCache['m' + mal];
  if (fresh(c)) return c.id ? c : null;
  let ids = {};
  try { const r = await fetch(`${ARM}/ids?source=myanimelist&id=${mal}`, { headers: IMG_ACCEPT }); if (r.ok) ids = (await r.json()) || {}; } catch { /* нет связи */ }
  if (!ids.thetvdb && !ids.themoviedb && !ids.imdb) {
    try { const r = await fetch(`${ANIMEAPI}/myanimelist/${mal}`, { headers: IMG_ACCEPT }); if (r.ok) { const j = await r.json(); ids = { themoviedb: j.themoviedb, imdb: j.imdb, thetvdb: j.thetvdb }; } } catch { /* нет связи */ }
  }
  let found = null;
  const find = async (ext, source) => {
    const j = await tmdbGet(`/find/${encodeURIComponent(ext)}?external_source=${source}`);
    const tv = j && (j.tv_results || []).find(isAnimation), mv = j && (j.movie_results || []).find(isAnimation);
    return tv ? { type: 'tv', id: tv.id } : mv ? { type: 'movie', id: mv.id } : null;
  };
  if (ids.thetvdb) found = await find(ids.thetvdb, 'tvdb_id');
  if (!found && ids.themoviedb) {
    for (const type of ['movie', 'tv']) {
      const j = await tmdbGet(`/${type}/${Number(ids.themoviedb)}`);
      if (isAnimation(j)) { found = { type, id: j.id }; break; }
    }
  }
  if (!found && ids.imdb) found = await find(ids.imdb, 'imdb_id');
  artCache['m' + mal] = { ...(found || {}), at: Date.now() };
  return found;
}
// TMDB объединяет сезоны одного сериала, а MAL может выделять даже части сезона.
const pendingEpisodeData = new Map();
async function episodeData(path) {
  const key = 'episodes:' + path;
  const cached = cacheGet(key);
  if (cached) return JSON.parse(cached.text);
  if (!pendingEpisodeData.has(key)) {
    const request = tmdbGet(path + '?language=ru-RU').then((data) => {
      const rows = data?.episodes
        ? data.episodes.map(({ episode_number, air_date, name, still_path }) => ({
          number: episode_number, date: air_date, name, still: still_path,
        }))
        : (data?.seasons || []).filter(s => s.season_number > 0).map(s => ({
          number: s.season_number, date: s.air_date, count: s.episode_count,
        }));
      cacheSet(key, 200, 'application/json', JSON.stringify(rows), 6 * 3600e3);
      return rows;
    }).finally(() => pendingEpisodeData.delete(key));
    pendingEpisodeData.set(key, request);
  }
  return pendingEpisodeData.get(key);
}

async function handleEpisodeMetadata(res, url) {
  const wantStill = url.pathname === '/episode-still';
  const cards = url.pathname === '/episode-cards';
  const from = cards ? Number(url.searchParams.get('from') || 1) : 1;
  const mal = Number(url.searchParams.get('mal'));
  const count = Number(url.searchParams.get(wantStill ? 'episode' : 'count'));
  const premiere = Date.parse(url.searchParams.get('aired') || '');
  if (!Number.isSafeInteger(mal) || mal < 1 || !Number.isInteger(count) || count < 1 || count > 10000 ||
      !Number.isInteger(from) || from < 1 || from > count)
    return sendJson(res, 400, { error: 'Некорректный тайтл или число серий' });
  return sendJson(res, 200, await episodeMetadata({ mal, premiere, from, count, cards, wantStill }));
}

async function episodeMetadata({ mal, premiere, from, count, cards, wantStill }) {
  const result = {};
  if (!tmdbKey()) return result;
  try {
    const match = await tmdbMap(mal);
    if (match?.type !== 'tv') return result;
    const path = '/tv/' + match.id;
    const seasons = (await episodeData(path)).sort((a, b) => a.number - b.number);
    const day = 86400e3;
    const near = date => Math.abs(Date.parse(date) - premiere) <= 3 * day;
    let start = seasons.findIndex(s => near(s.date));
    let offset = 0;
    if (start < 0 && Number.isFinite(premiere)) {
      start = seasons.findLastIndex(s => Date.parse(s.date) <= premiere);
      if (start >= 0) {
        const episodes = await episodeData(path + '/season/' + seasons[start].number);
        const first = episodes.find(e => near(e.date));
        if (first) offset = first.number - 1;
        else start = -1;
      }
    }
    if (start < 0 && seasons.length === 1 && (!premiere || !seasons[0].date)) start = 0;
    if (start < 0) return result;
    const parts = [];
    let base = -offset;
    for (const season of seasons.slice(start)) {
      if (base >= count || parts.length >= 50) break;
      // Для кадра загружаем только сезон, в который попала нужная серия.
      if (!season.count || base + season.count >= (wantStill ? count : from))
        parts.push({ base, number: season.number });
      if (!season.count) break;
      base += season.count;
    }
    await pool(parts, 3, async ({ base, number }) => {
      for (const ep of await episodeData(path + '/season/' + number)) {
        const n = base + ep.number;
        if (n < from || n > count) continue;
        const still = /^\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(ep.still) ? `${TMDB_IMG}/original${ep.still}` : null;
        const name = ep.name?.trim();
        const title = /[а-яё]/i.test(name) && !/^(?:серия|эпизод)\s*\d+$|^\d+\s*серия$/i.test(name) ? name : null;
        if (cards) result[n] = { title, still };
        else if (wantStill) {
          if (n === count && still) result.still = still;
        } else if (title) result[n] = title;
      }
    });
  } catch { /* Метаданные не должны мешать просмотру. */ }
  return result;
}

const LOGO_LANGS = ['en', 'ru', null, 'ja'];
function pickLogo(logos) {
  const rank = (x) => { const i = LOGO_LANGS.indexOf(x.iso_639_1 || null); return i < 0 ? 9 : i; };
  return (logos || []).slice()
    .sort((a, b) => rank(a) - rank(b) || (b.vote_average || 0) - (a.vote_average || 0) || (b.width || 0) - (a.width || 0))[0] || null;
}
function pickBackdrop(list) {
  const textless = (list || []).filter((x) => !x.iso_639_1);
  const pool = textless.length ? textless : list || [];
  return pool.slice().sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.width || 0) - (a.width || 0))[0] || null;
}
async function tmdbArt(mal) {
  const c = artCache['t' + mal];
  if (fresh(c)) return c;
  const m = await tmdbMap(mal);
  let out = { b: null, l: null, at: Date.now() };
  if (m) {
    const j = await tmdbGet(`/${m.type}/${m.id}/images?include_image_language=en,ru,ja,null`);
    const bd = j && pickBackdrop(j.backdrops), lg = j && pickLogo(j.logos);
    out = { b: bd ? `${TMDB_IMG}/w1280${bd.file_path}` : null, l: lg ? `${TMDB_IMG}/w500${lg.file_path}` : null, at: Date.now() };
  }
  artCache['t' + mal] = out;
  return out;
}
async function pool(items, n, fn) {
  const queue = items.slice();
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
    while (queue.length) { const x = queue.shift(); try { await fn(x); } catch (e) { console.warn('[yoru] art:', e.message); } }
  }));
}

async function artworkFor(ids, { banner, wantCover = false, wantLogo = false }) {
  const useTmdb = !!tmdbKey() && (banner === 'tmdb' || wantLogo);
  const needAnilist = banner === 'all' || banner === 'anilist' || banner === 'tmdb' || wantCover;

  if (needAnilist) {
    const miss = ids.filter((id) => !fresh(artCache['a' + id]));
    for (let i = 0; i < miss.length; i += 50) {
      const got = await anilistArt(miss.slice(i, i + 50));
      if (got) for (const [id, v] of Object.entries(got)) artCache['a' + id] = { ...v, at: Date.now() };
    }
  }
  if (useTmdb) await pool(ids.filter((id) => !fresh(artCache['t' + id])), 4, tmdbArt);
  if (banner === 'all' || banner === 'kitsu' || banner === 'tmdb') {
    // Kitsu — запасной источник баннеров, не больше 8 запросов за раз
    const need = ids.filter((id) => {
      const a = artCache['a' + id], t = artCache['t' + id];
      const has = (banner === 'tmdb' && t && t.b) || (banner !== 'kitsu' && a && a.b);
      return !has && !fresh(artCache['k' + id]);
    }).slice(0, 8);
    await pool(need, 4, async (id) => { const b = await kitsuBanner(id); if (b !== undefined) artCache['k' + id] = { b, at: Date.now() }; });
  }
  saveArt();

  const out = {};
  for (const id of ids) {
    const a = artCache['a' + id] || {}, k = artCache['k' + id] || {}, t = artCache['t' + id] || {};
    const chain = { all: [a.b, k.b], anilist: [a.b], kitsu: [k.b], tmdb: [useTmdb && t.b, a.b, k.b], none: [] }[banner] || [a.b, k.b];
    out[id] = { banners: chain.filter(Boolean), c: wantCover ? a.c || null : null, l: wantLogo && useTmdb ? t.l || null : null };
  }
  return out;
}

// GET /art?ids=1,2&banner=all|anilist|kitsu|tmdb|none&cover=shikimori|anilist&logo=1
async function handleArt(req, res, url) {
  const ids = [...new Set(String(url.searchParams.get('ids') || '').split(',').map(Number).filter((x) => x > 0))].slice(0, 60);
  const artwork = await artworkFor(ids, {
    banner: url.searchParams.get('banner') || 'all',
    wantCover: url.searchParams.get('cover') === 'anilist',
    wantLogo: url.searchParams.get('logo') === '1',
  });
  const out = Object.fromEntries(Object.entries(artwork).map(([id, { banners, c, l }]) => [id, { b: banners[0] || null, c, l }]));
  sendJson(res, 200, out);
}

/* ------------------------------------------------------------- канонические ссылки и social preview
 * Публичная страница тайтла живёт по /anime/<id>. Старый #anime-<id> продолжает
 * работать: клиент открывает ту же SPA и нормализует адрес через replaceState.
 * Исходный HTML получает Open Graph/Twitter Card и ссылку на сгенерированный
 * баннер; при неизвестном id — общие метаданные и статическая картинка. */
const OG_ROUTE = /^\/anime\/([1-9]\d{0,8})(?:\/watch\/([1-9]\d{0,11})\/([1-9]\d{0,3}))?(?:\/(og\.jpg)?)?$/;
function servePreview(req, res, [, id, eid, number, image]) {
  const episode = eid ? { eid: +eid, number: +number } : null;
  return image ? serveAnimeOgImage(req, res, +id, episode) : serveAnimeHtml(req, res, +id, episode);
}
const OG_DEFAULT_IMAGE = '/brand/og-image.png';
// Безопасный поднабор хостов для загрузки картинки превью. Только публичные CDN
// провайдеров, без произвольных URL; каждый ответ проверяется повторно.
// YORU_OG_IMG_HOSTS — необязательный фиксированный список дополнительных хостов
// (через запятую), задаётся администратором, а не приходит из запроса.
const ogExtraHosts = new Set(String(env.YORU_OG_IMG_HOSTS || '').split(/[\s,]+/).filter(Boolean).map((h) => h.toLowerCase()));
const ogImageHostAllowed = (host) => isShikiHost(host) || isArtHost(host) || ogExtraHosts.has(String(host).toLowerCase());
const ogMeta = createMetaService({
  shikiFetch,
  shikiBase: SHIKI,
  artworkCandidates: async (id) => {
    const artwork = await artworkFor([id], { banner: tmdbKey() ? 'tmdb' : 'all', wantCover: true });
    const { banners, c } = artwork[id];
    return [...banners, c];
  },
  allowedImageHost: ogImageHostAllowed,
  allowHttpHost: (host) => ogExtraHosts.has(String(host).toLowerCase()),
});
// Разделяемый кеш готового JPEG-баннера и ограничение параллельного рендера.
const ogBannerCache = new Map(); // key -> { until, buf }
const OG_BANNER_TTL = 3 * 3600e3; // 3 часа; новые серии обновляют данные не чаще
let ogInflight = 0;
const OG_MAX_INFLIGHT = 2;
const ogFont = (env.YORU_OG_FONT || '').trim() || 'Inter';

function ogHead({ meta, image }) {
  const base = ogBase();
  const img = image || `${base}${OG_DEFAULT_IMAGE}`;
  const title = meta ? `${meta.title} — Yoru` : 'Yoru — аниме онлайн';
  const desc = meta ? previewText(meta) : 'Аниме на Yoru: описания, оценки и серии.';
  return [
    `<meta name="description" content="${esc(desc)}">`,
    `<meta property="og:type" content="video.tv_show">`,
    `<meta property="og:site_name" content="Yoru">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:image" content="${esc(img)}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(meta ? meta.title : 'Yoru')}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    `<meta name="twitter:image" content="${esc(img)}">`,
  ].join('\n');
}

// Рендер и кеширование баннера одного тайтла. Ошибки рендера -> null (fallback).
async function ogBannerFor(id, episode) {
  const key = 'b' + id + ':' + (episode?.number || 0);
  const hit = ogBannerCache.get(key);
  if (hit && Date.now() < hit.until) return hit.buf;
  if (!ogMeta) return null;
  const meta = await ogMeta.metadata(id).catch(() => null);
  if (!meta) return null;
  let art = null;
  const facts = bannerFacts(meta);
  if (episode) {
    const n = episode.number;
    const cards = await episodeMetadata({ mal: id, premiere: Date.parse(meta.premiere || ''), from: n, count: n, cards: true });
    const card = cards[n];
    if (card?.still) art = await ogMeta.fetchImage(card.still).catch(() => null);
    facts.episode = 'Серия ' + n + (card?.title ? ' · ' + card.title : '');
  }
  if (!art) art = await ogMeta.bannerArt(meta).catch(() => null);
  let buf = null;
  if (ogInflight < OG_MAX_INFLIGHT) {
    ogInflight++;
    try { buf = await ogBanner.render(facts, art, { fontFamily: ogFont }); }
    catch (e) { console.warn('[yoru] og-баннер:', e.message); }
    finally { ogInflight--; }
  }
  if (buf && buf.length) {
    if (ogBannerCache.size > 300) ogBannerCache.delete(ogBannerCache.keys().next().value);
    ogBannerCache.set(key, { until: Date.now() + OG_BANNER_TTL, buf });
  }
  return buf;
}

// Подстановка head/OG в собранный index.html. Никаких секретов; данные escaped.
async function serveAnimeHtml(req, res, id, episode) {
  let html;
  try { html = fs.readFileSync(path.join(BUILD_ROOT, 'index.html'), 'utf8'); }
  catch { return send(res, 500, 'index not built'); }
  let meta = null;
  try { meta = await ogMeta.metadata(id); } catch { meta = null; }
  const base = ogBase();
  const canonical = `${base}/anime/${id}` + (episode ? `/watch/${episode.eid}/${episode.number}` : '');
  if (meta && episode) meta = { ...meta, title: meta.title + ' · Серия ' + episode.number };
  const title = meta ? `${meta.title} — Yoru` : 'Yoru — аниме онлайн';
  const banner = meta ? canonical + '/og.jpg' : `${base}${OG_DEFAULT_IMAGE}`;
  const extra = ogHead({ meta, image: banner });
  // Убираем заглушечные мета/canonical из сборки, чтобы не дублировать теги.
  html = html
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta name="description"[^>]*>\s*/g, '')
    .replace(/<meta property="og:[^>]*>\s*/g, '')
    .replace(/<meta name="twitter:[^>]*>\s*/g, '')
    .replace(/<link rel="canonical"[^>]*>\s*/g, '');
  const injected = `<title>${esc(title)}</title>\n`
    + `<link rel="canonical" href="${esc(canonical)}">\n`
    + `<meta property="og:url" content="${esc(canonical)}">\n`
    + extra + '\n';
  // Callback-замена: injected — буквальный текст, даже если в названии есть $&, $1 и т.п.
  html = html.replace(/<\/head>/i, () => `${injected}</head>`);
  send(res, 200, html, 'text/html; charset=utf-8',
    { 'Cache-Control': 'public, max-age=60', 'X-Content-Type-Options': 'nosniff' });
}

// GET /anime/<id>/og.jpg — сгенерированный баннер или статический fallback.
async function serveAnimeOgImage(req, res, id, episode) {
  let buf = null;
  try { buf = await ogBannerFor(id, episode); } catch { buf = null; }
  if (!buf || !buf.length) {
    // Явный fallback: статический брендовый баннер. Ошибка источника картинки
    // не мешает открытию и не ломает превью.
    let fallback;
    try { fallback = fs.readFileSync(path.join(BUILD_ROOT, 'brand', 'og-image.png')); }
    catch {
      try { fallback = fs.readFileSync(path.join(ROOT, 'brand', 'og-image.png')); } catch { fallback = null; }
    }
    if (!fallback) return send(res, 404, 'not found');
    return send(res, 200, fallback, 'image/png', {
      'Cache-Control': 'public, max-age=600', 'X-Content-Type-Options': 'nosniff',
    });
  }
  send(res, 200, buf, 'image/jpeg', {
    'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff',
  });
}

/* ------------------------------------------------------------- статика */
// Для перехода по ссылке отдаём оболочку SPA с HTTP 404. Запросы данных
// и ресурсов сохраняют свои форматы ответа.
function missingPage(req, res) {
  if (!req.headers.accept?.includes('text/html')) return send(res, 404, 'not found');
  return handleStatic(req, res, new URL('/index.html', 'http://local'), 404);
}

function handleStatic(req, res, url, status = 200) {
  let p = decodeURIComponent(url.pathname);
  if (p === '/') p = '/index.html';
  const root = p === '/index.html' || p === '/admin.html' || p.startsWith('/assets/') ? BUILD_ROOT : ROOT;
  const file = path.normalize(path.join(root, p));
  if (!file.startsWith(root + path.sep)) return send(res, 403, 'forbidden');
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return status === 404 ? send(res, 404, 'not found') : missingPage(req, res);
    res.writeHead(status, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  });
}

/* ------------------------------------------------------------- маршруты */
/* ------------------------------------------------------------- гостевой доступ
 * Гость видит: главную, каталог, расписание, карточку аниме, публичное описание
 * серии, публичные картинки/арт и bootstrap. Всё, что раскрывает аккаунт,
 * провайдерские секреты, sync, личные данные и видео, гостю закрыто. */
function publicConfig() {
  return {
    site: SITE, shiki: SHIKI, proxy: true,
    version: '4.1.0',
    // публичный bootstrap: ни аккаунта, ни секретов
    guest: true,
    loginProvider: 'shikimori',
    auth: { configured: !!app, loggedIn: false, expired: true, user: null, scope: '', origin: SHIKI },
  };
}

// Короткий список публичных операций чтения (только GET/HEAD).
const PUBLIC_ANIME365 = /^\/api\/(series|episodes|translations)(?:\/\d+)?$/;
const PUBLIC_ANIME365_BLOCKED = /^\/api\/translations\/embed\//; // ссылки на видео — не публично
function isGuestAllowed(req, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const p = url.pathname;
  if (p.startsWith('/api/')) {
    if (!PUBLIC_ANIME365.test(p)) return false;
    return [...url.searchParams].every(([k, v]) => (['limit', 'offset', 'seriesId', 'episodeId', 'myAnimeListId'].includes(k) && /^\d{1,8}$/.test(v)) || (k === 'feed' && v === 'recent') || (k === 'fields' && v === 'id,myAnimeListId,title,numberOfEpisodes'));
  }
  if (p === '/' || p === '/index.html') return true;
  if (p === '/anime' || p.startsWith('/anime/')) return true;
  if (p === '/public.json') return true;
  if (p === '/art') return true;
  if (p === '/img') return true;
  if (p.startsWith('/shiki/')) {
    // публичные REST-маршруты Shikimori: календарь, жанры, studios, тайтл и связанное
    const rest = p.slice('/shiki/'.length);
    return /^(calendar|genres|studios|animes|characters\/[1-9]\d{0,8}|animes\/\d+(?:\/(similar|related|franchise|roles|screenshots|videos))?)$/.test(rest)
      && [...url.searchParams].every(([k, v]) => (['limit', 'page', 'search', 'order', 'kind', 'status', 'season', 'genre', 'score'].includes(k) || (rest === 'animes' && k === 'genre_v2' && /^\d+(,\d+)*$/.test(v))) && v.length <= 160);
  }
  if (p === '/shiki-gql') return false; // GraphQL публично не открываем гостю
  if (PUBLIC_ANIME365.test(p) && !PUBLIC_ANIME365_BLOCKED.test(p)) return true;
  return false;
}

async function serveGuest(req, res, url) {
  const p = url.pathname;
  if (p === '/' || p === '/index.html') return handleStatic(req, res, new URL('/index.html', 'http://local'));
  const preview = OG_ROUTE.exec(p);
  if (preview) return await servePreview(req, res, preview);
  if (p === '/anime' || p.startsWith('/anime/')) return missingPage(req, res);
  if (p === '/art') return await handleArt(req, res, url);
  if (p === '/img') return await handleImg(req, res, url);
  if (p.startsWith('/api/') || p.startsWith('/shiki/')) {
    const target = p.startsWith('/shiki/') ? SHIKI + '/api/' + p.slice(7) + url.search : SITE + p + url.search;
    const up = p.startsWith('/shiki/') ? await shikiFetch(target) : await fetch(target, { headers: { Accept: 'application/json', 'User-Agent': UA365 } });
    if (!up.ok && /^\/shiki\/(?:animes|characters)\/\d+$/.test(p)) {
      return sendJson(res, up.status === 404 ? 404 : 502, { error: up.status === 404 ? 'Не найдено на Shikimori.' : 'Shikimori временно недоступен.' });
    }
    if (!up.ok) return sendJson(res, 200, p.startsWith('/api/') ? { data: null } : null);
    return sendJson(res, 200, publicMetadata(await up.json(), p.startsWith('/shiki/') ? '/api/' + p.slice(7) : p));
  }
  return send(res, 404, 'not found');
}

const PUBLIC_FIELDS = new Set(('data id name russian english japanese title titles kind status score episodes episodes_aired aired_on released_on duration rating description descriptionHtml description_html synopsis episodeInt episodeFull episodeTitle episodeType isActive numberOfEpisodes myAnimeListId seriesId episodeId type typeKind language authors author studio season year next_episode_at anime series episode').split(' '));
function publicMetadata(value, path) {
  if (Array.isArray(value)) return value.slice(0, 100).map((item) => publicMetadata(item, path));
  if (!value || typeof value !== 'object') return value;
  if (/^\/api\/animes\/\d+\/franchise$/.test(path)) {
    const { nodes, links } = value;
    if (!Array.isArray(nodes) || !Array.isArray(links)) return null;
    return {
      nodes: nodes.map(({ id, date, name, image_url, year, kind, weight }) =>
        ({ id, date, name, image_url, year, kind, weight })),
      links: links.map(({ source_id, target_id, relation }) => ({ source_id, target_id, relation })),
    };
  }
  // Scoped public shapes for character screens: role cards and the character page.
  // Only these two paths widen the general filter; every other guest response stays on PUBLIC_FIELDS.
  if (/^\/api\/animes\/\d+\/roles$/.test(path)) return pickRole(value);
  if (/^\/api\/characters\/\d+$/.test(path)) return pickCharacter(value);
  return Object.fromEntries(Object.entries(value).filter(([k]) => PUBLIC_FIELDS.has(k)).map(([k, v]) => [k, publicMetadata(v)]));
}
// Guest role list for a title: character identity + portrait, no people/seyu links.
const pickImage = (image) => (image && typeof image === 'object'
  ? Object.fromEntries(['original', 'preview', 'x96', 'x48'].filter((k) => typeof image[k] === 'string').map((k) => [k, image[k]]))
  : null);
function pickCard(value) {
  const out = {};
  for (const k of ['id', 'name', 'russian', 'kind', 'status', 'score', 'episodes', 'episodes_aired', 'aired_on', 'released_on', 'description', 'descriptionHtml']) {
    if (value[k] != null) out[k] = value[k];
  }
  const image = pickImage(value.image);
  if (image) out.image = image;
  return out;
}
function pickRole(value) {
  const out = { id: value.id };
  for (const k of ['roles', 'roles_en', 'roles_russian', 'role']) {
    if (Array.isArray(value[k])) out[k] = value[k].filter((x) => typeof x === 'string').slice(0, 6);
    else if (typeof value[k] === 'string') out[k] = value[k];
  }
  if (value.character && typeof value.character === 'object') {
    const ch = value.character, c = {};
    for (const k of ['id', 'name', 'russian']) if (ch[k] != null) c[k] = ch[k];
    const poster = pickImage(ch.image) || (ch.poster && typeof ch.poster.mainUrl === 'string' ? pickImage({ original: ch.poster.mainUrl }) : null);
    // Existing renderers read character.poster.mainUrl; expose portrait there and keep image too.
    if (poster?.original) c.poster = { mainUrl: poster.original };
    if (poster) c.image = poster;
    out.character = c;
  }
  return out;
}
function pickCharacter(value) {
  const out = {};
  for (const k of ['id', 'name', 'russian', 'altname', 'japanese', 'description', 'description_html', 'descriptionHtml']) {
    if (value[k] != null) out[k] = typeof value[k] === 'string' ? value[k] : value[k];
  }
  const image = pickImage(value.image);
  if (image) out.image = image;
  if (Array.isArray(value.animes)) {
    out.animes = value.animes.slice(0, 100).map((a) => (a && typeof a === 'object' ? { ...pickCard(a), role: typeof a.role === 'string' ? a.role : undefined } : a));
  }
  if (Array.isArray(value.mangas)) out.mangas = value.mangas.slice(0, 100).map((m) => (m && typeof m === 'object' ? pickCard(m) : m));
  return out;
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const p = url.pathname;
  try {
    if (p === '/healthz') return send(res, 200, 'ok');
    if (p.startsWith('/api/yoru/') || p === '/reset' || p === '/me/password' || p.startsWith('/me/shikimori/') || p === '/api/tv/activation/start' || p === '/api/tv/pair/activate' || p.startsWith('/admin/invites') || p === '/admin/user/reset') return sendJson(res, 410, { error: 'shikimori_oauth_required' });
    // ---- ТВ-привязка (публичные старт/опрос/страница + защищённые confirm/deny) ----
    if (p === '/api/tv/pair/start' || p === '/api/tv/pair/status' || p === '/api/tv/pair/peek' || p === '/api/tv/pair/activate' || p === '/tv/pair') return await handleTvPair(req, res, url);
    // ---- вход Yoru, регистрация, сброс: публичные (политика проверяется сервером) ----

    // администрирование — свой вход, без аккаунта Shikimori
    if (p === '/admin_panel' || p.startsWith('/admin_panel/')) return await handleAdminPanel(req, res, url);
    if (p.startsWith('/admin/')) return await handleAdmin(req, res, url);
    if (p === '/admin.html') return send(res, 404, 'not found');
    if (p === '/api/mobile/oauth/exchange') return await handleMobileExchange(req, res);
    if (p === '/api/desktop/oauth/exchange') return await handleDesktopExchange(req, res);
    if (p === '/auth/mobile/shikimori' || p === '/auth/desktop/shikimori' || p === '/auth/shikimori/login' || p === '/oauth/shikimori') return await handleOAuth(req, res, url);
    // Статика без данных. Стили, скрипты, иконки и картинки сборки (Vite кладёт их с
    // content-hash в /assets/), SVG-спрайты и бренд-картинки — нужны и панели
    // администратора, и гостю; никаких аккаунтов/секретов/медиа здесь нет.
    if (/^\/(logo\.svg|favicon\.ico|yoru-icons\.svg|list-status-icons\.svg|title-info-icons\.svg|manifest\.webmanifest|sw\.js|offline\.html|brand\/[\w-]+\.png|assets\/[\w-]+\.(?:js|css|png|svg|ico|woff2?))$/.test(p) && (req.method === 'GET' || req.method === 'HEAD')) return handleStatic(req, res, url);
    // аватары в панели администратора
    if (p === '/img' && req.method === 'GET' && currentAdmin(req)) return await handleImg(req, res, url);
    req.user = req.headers.authorization ? deviceUser(req) : currentUser(req);
    if (!req.user && (p.startsWith('/me/') || p === '/api/sync')) req.user = await userFromBearer(req);
    if (!req.user && p === '/api/sync') return sendJson(res, 401, { error: req.bearerError || (req.headers.authorization ? 'Токен не принят' : 'Нужен вход в Yoru'), module: 'yoru-sync' });
    if (p === '/api/tv/device/revoke' && req.method === 'POST') {
      if (!req.deviceHash) return sendJson(res, 401, { error: 'Нужен токен устройства' });
      delete devices[req.deviceHash]; saveDevices();
      return sendJson(res, 200, { ok: true });
    }
    // подтверждение/отказ конкретной заявки ТВ — нужен вход Yoru
    if (p === '/api/tv/activation/status' || p === '/api/tv/activation/start' || p === '/api/tv/pair/confirm' || p === '/api/tv/pair/deny' || p === '/api/tv/pair/revoke') return await handleTvPair(req, res, url);
    if (p === '/login') {
      if (req.user) return redirect(res, '/');
      return send(res, 200, loginPage(url), HTML, NO_STORE);
    }
    if (p === '/logout') {
      if (req.method === 'GET' || req.method === 'HEAD') return redirect(res, '/login');
      if (req.method !== 'POST') return send(res, 405, 'method not allowed');
      if (!sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
      if (req.sid) { delete sessions[req.sid]; saveSessions(); }
      return redirect(res, '/login', { 'Set-Cookie': 'yoru_v3_s=; Path=/; Max-Age=0' });
    }
    // ---- гостевой доступ: публичный bootstrap и метаданные без аккаунта ----
    // Гостю доступен только фиксированный запрос справочника без пользовательских данных.
    if (p === '/genre-options' && (req.method === 'GET' || req.method === 'HEAD')) {
      const key = 'anime-genre-options';
      const cached = cacheGet(key);
      if (cached) return send(res, cached.status, cached.text, cached.type);
      const body = JSON.stringify({ query: '{ genres(entryType: Anime) { id name russian kind } }' });
      const up = await shikiFetch(SHIKI + '/api/graphql', { method: 'POST', body });
      const list = up.ok ? (await up.json()).data?.genres : null;
      if (!Array.isArray(list) || !list.length) return sendJson(res, 200, []);
      const text = JSON.stringify(list.map(({ id, name, russian, kind }) => ({ id, name, russian, kind })));
      cacheSet(key, 200, 'application/json', text, 3600e3);
      return send(res, 200, text, 'application/json');
    }
    if (p === '/public.json' && (req.method === 'GET' || req.method === 'HEAD')) {
      return sendJson(res, 200, publicConfig());
    }
    if (p === '/auth/shikimori/status') {
      if (!req.user) return sendJson(res, 200, { configured: !!app, loggedIn: false, expired: true, user: null, scope: '', origin: SHIKI });
      return sendJson(res, 200, authObject(req.user));
    }
    // Публичный каталог/расписание/тайтл/серия: только разрешённые GET/HEAD
    if (!req.user && isGuestAllowed(req, url)) return await serveGuest(req, res, url);
    if (!req.user || !allowedToEnter(req.user)) {
      if (p === '/' || p === '/index.html') return redirect(res, '/login');
      if (['GET', 'HEAD'].includes(req.method) && req.headers.accept?.includes('text/html')
          && !/^\/(?:api|shiki|shiki-gql|me|config\.json|admin|admin_panel|auth|oauth|fwd|episode-[\w-]+)(?:\/|$)/.test(p)) {
        return missingPage(req, res);
      }
      return sendJson(res, 401, { error: 'Нужен вход в Yoru' });
    }
    if (p === '/config.json') {
      return sendJson(res, 200, { ...publicConfig(), guest: false, me: meObject(req.user), auth: authObject(req.user) });
    }
    if (p === '/me' || p.startsWith('/me/')) return await handleMe(req, res, url);
    if (p.startsWith('/shiki/')) return await handleShiki(req, res, url);
    if (p === '/shiki-gql' && req.method === 'POST') return await handleGql(req, res);
    if (p === '/api/sync') return await handleSync(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed');
    if (p.startsWith('/api/')) return await handleApi365(req, res, url);
    if (p === '/img') return await handleImg(req, res, url);
    if (p === '/episode-subtitles') return await subtitles(req, res, url, {
      site: SITE, agent: UA365, token: anime365Token(req.user), send
    });
    if (p === '/fwd') return await handleFwd(req, res, url);
    if (p === '/episode-titles' || p === '/episode-still' || p === '/episode-cards') return await handleEpisodeMetadata(res, url);
    if (p === '/art') return await handleArt(req, res, url);
    // Каноническая страница тайтла и её social-баннер доступны и вошедшим.
    const preview = OG_ROUTE.exec(p);
    if (preview && (req.method === 'GET' || req.method === 'HEAD')) return await servePreview(req, res, preview);
    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/anime' || p.startsWith('/anime/'))) return missingPage(req, res);
    return handleStatic(req, res, url);
  } catch (e) {
    console.error('[yoru]', req.method, p, e.code || 'upstream_error');
    if (!res.headersSent) sendJson(res, e.code === 401 ? 401 : e.code === 500 ? 500 : 502, { error: e.code === 401 || e.code === 500 ? e.message : 'Нет связи с внешним сервисом: ' + e.message });
    else res.destroy();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n  Yoru v3: http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}${PUBLIC_URL ? `  (снаружи: ${PUBLIC_URL})` : ''}`);
  console.log(`  Пользователей: ${Object.keys(users).length}, доступ: ${settings.access === 'open' ? 'любой аккаунт Shikimori' : 'по списку'}`);
  console.log(`  Администрирование: ${PUBLIC_URL || ''}/admin_panel${adminFromEnv() ? ' (логин из YORU_ADMIN_LOGIN)' : ''}`);
  if (!app) console.log('  Приложение Shikimori не задано — укажите его в /admin_panel.');
  if (setupCode) {
    console.log('');
    console.log('  ================================================');
    console.log(`    Код первого запуска: ${setupCode}`);
    console.log('    Откройте /admin_panel и создайте логин');
    console.log('    и пароль администратора.');
    console.log('  ================================================');
  }
  console.log('');
});
