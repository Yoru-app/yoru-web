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
 * Node.js 22.13+ с node:sqlite.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Transform } = require('stream');
const { subtitles } = require('./subtitles.js');
const account = require('./account.js');
const ogBanner = require('./og-banner.js');
const { createMetaService, previewText, bannerFacts } = require('./og-meta.js');

module.exports = async function application(storage, DATA) {
  const env = process.env;
  const { monitor, log } = require('./monitor');
  const metrics = monitor(),
    api365 = metrics.provider('Anime365');
  const SITE = (env.ANIME365_SITE || 'https://smotret-anime.org').replace(/\/+$/, '');
  const SHARED_365 = (env.ANIME365_TOKEN || '').trim(); // необязательный общий токен
  const SHIKI = (env.SHIKIMORI_ORIGIN || 'https://shikimori.io').replace(/\/+$/, '');
  const { createRouting, authorizePage } = require('./shiki-routing.js');
  const shikiRoute = createRouting(SHIKI, env.SHIKIMORI_MIRROR !== '0', metrics.provider('Shikimori'));
  const shikiImages = createRouting(SHIKI, !!shikiRoute.mirror, metrics.provider('images'));
  const ANILIST = env.ANILIST_URL || 'https://graphql.anilist.co';
  const KITSU = (env.KITSU_URL || 'https://kitsu.app/api/edge').replace(/\/+$/, '');
  const UA365 = env.ANIME365_UA || 'Yoru-WEB/2.8.2 (Anime365 web client)';
  const ROOT = path.join(__dirname, '..', 'public');
  const BUILD_ROOT = env.YORU_BUILD_ROOT ? path.resolve(env.YORU_BUILD_ROOT) : path.join(__dirname, '..', 'dist');
  const PUBLIC_URL = (env.PUBLIC_URL || '').replace(/\/+$/, '');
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

  /* ------------------------------------------------------------------ данные */

  const { read: readJson, save: writeJson } = storage;
  const setupFile = path.join(DATA, 'setup-code.txt');
  const saveLater = (name, getter) => writeJson(name, getter());

  // Приложение Shikimori — одно на весь сервер, его регистрирует владелец
  let app = (readJson('shikimori.json', {}) || {}).app || null;
  if (env.SHIKIMORI_CLIENT_ID && env.SHIKIMORI_CLIENT_SECRET) {
    app = {
      client_id: env.SHIKIMORI_CLIENT_ID,
      client_secret: env.SHIKIMORI_CLIENT_SECRET,
      name: env.SHIKIMORI_APP_NAME || 'Yoru',
      fromEnv: true,
    };
  }
  const saveApp = () => {
    if (!app || !app.fromEnv) writeJson('shikimori.json', { app });
  };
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
      try {
        vaultKey = account.loadVaultKey({ envKey: env.YORU_VAULT_KEY, keyFile: path.join(DATA, 'vault.key'), fs });
      } catch (e) {
        log('error', 'vault');
      }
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
  const appearance = require('./appearance.js');
  const DEFAULT_SETTINGS = {
    access: 'open', // 'invite' — только ники из списка; 'open' — любой аккаунт Shikimori
    allow: [], // ники (в нижнем регистре) или Shikimori id
    defaultVideo: 'direct', // уровень видео для новых пользователей
    dailyCapMB: 3072, // лимит видео через сервер на человека в день, 0 — без лимита
    tmdbKey: '', // ключ TMDB для баннеров и логотипов «как на AniScroll»
  };
  const settings = { ...DEFAULT_SETTINGS, ...readJson('settings.json', {}) };
  const saveSettings = () => writeJson('settings.json', settings);

  // Перенос со старых версий
  (() => {
    // 2.4: один вход Shikimori в shikimori.json → пользователь из списка доступа
    const old = readJson('shikimori.json', {});
    if (old && old.token && old.user && !users[old.user.id]) {
      users[old.user.id] = {
        id: String(old.user.id),
        nickname: old.user.nickname,
        avatar: old.user.avatar || '',
        token: old.token,
        anime365: '',
        video: 'proxy',
        created: Date.now(),
        lastSeen: 0,
        traffic: {},
      };
      writeJson('users.json', users);
      writeJson('shikimori.json', { app: old.app || app });
      console.log(`  Перенесён вход из прошлой версии.`);
    }
    // 2.5: администратор был пользователем Shikimori → теперь он просто в списке доступа
    let changed = false;
    for (const u of Object.values(users)) {
      if (!('admin' in u)) continue;
      const nick = String(u.nickname).toLowerCase();
      if (u.admin && !settings.allow.includes(nick)) settings.allow.push(nick);
      delete u.admin;
      changed = true;
    }
    if (changed) {
      writeJson('users.json', users);
      writeJson('settings.json', settings);
    }
  })();

  // Учётная запись администратора: из переменных окружения или созданная при первом запуске (data/admin.json)
  const adminStore = readJson('admin.json', {}); // { login, salt, hash, sessions: { sid: { at, seen } } }
  adminStore.sessions = adminStore.sessions || {};
  const saveAdmin = () => saveLater('admin.json', () => adminStore);
  const adminFromEnv = () => !!(ENV_ADMIN_LOGIN && ENV_ADMIN_PASSWORD);
  const adminConfigured = () => adminFromEnv() || !!(adminStore.login && adminStore.hash);
  let setupCode = adminConfigured() ? '' : crypto.randomBytes(4).toString('hex').toUpperCase();
  const tmdbKey = () => ENV_TMDB || settings.tmdbKey || '';

  /* ------------------------------------------------------------- утилиты HTTP */
  const allowedHosts = new Set([
    new URL(SITE).host,
    'smotret-anime.org',
    'smotret-anime.ru',
    'smotret-anime.online',
    'smotret-anime.app',
    'anime-365.ru',
    'anime365.ru',
  ]);
  const isShikiHost = (h) =>
    /(^|\.)shikimori\.(io|one|me|org)$/i.test(h) ||
    h === new URL(SHIKI).host ||
    (shikiRoute.mirror && h === 'shiki-mori.com');
  const isArtHost = (h) =>
    /(^|\.)anilist\.co$/i.test(h) ||
    /(^|\.)kitsu\.(app|io)$/i.test(h) ||
    /(^|\.)tmdb\.org$/i.test(h) ||
    h === new URL(TMDB_IMG).host;
  const imgHostAllowed = (h) => h === 'img.shikiimg.com' || allowedHosts.has(h) || isShikiHost(h) || isArtHost(h);
  const MIME = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.avif': 'image/avif',
    '.woff2': 'font/woff2',
    '.webp': 'image/webp',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json',
  };

  // Mutating handlers acknowledge only after the queued SQLite transaction commits.
  function finish(res, status, headers, body) {
    const reply = () => {
      if (!res.destroyed) {
        res.writeHead(status, headers);
        res.end(body);
      }
    };
    if (!storage.pending()) return reply();
    return storage.flush().then(reply, () => {
      if (!res.headersSent && !res.destroyed) {
        res.writeHead(503, NO_STORE);
        res.end('storage unavailable');
      }
    });
  }
  function send(res, status, body, type = 'text/plain; charset=utf-8', headers = {}) {
    return finish(res, status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers }, body);
  }
  const sendJson = (res, status, obj) => send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8');
  const redirect = (res, to, headers = {}) => {
    return finish(res, 303, { Location: to, 'Cache-Control': 'no-store', ...headers });
  };
  const rememberHost = (u) => {
    try {
      if (allowedHosts.size < 4096) allowedHosts.add(new URL(u).host);
    } catch {
      /* ignore */
    }
  };
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  // Абсолютный адрес для OG/Twitter: только из PUBLIC_URL, никогда из Host/Forwarded.
  const ogBase = () => {
    if (!PUBLIC_URL) return '';
    try {
      const u = new URL(PUBLIC_URL);
      return u.origin + u.pathname.replace(/\/+$/, '');
    } catch {
      return '';
    }
  };

  function readBody(req, limit = 1 << 20) {
    return new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (c) => {
        size += c.length;
        if (size > limit) {
          reject(new Error('body too large'));
          req.destroy();
        } else chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }
  const readJsonBody = async (req) => {
    try {
      return JSON.parse((await readBody(req)) || '{}');
    } catch {
      return {};
    }
  };
  // Доверенные origin для cookie-записей: PUBLIC_URL (scheme+host+port) и, в отсутствие
  // PUBLIC_URL (локальная разработка), сам Host запроса. Сравнение идёт по нормализованному origin.
  function trustConfigOrigin(req) {
    if (PUBLIC_URL) {
      try {
        return new URL(PUBLIC_URL).origin;
      } catch {
        /* fallthrough */
      }
    }
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    const proto = isHttps(req) ? 'https' : 'http';
    return host ? `${proto}://${host}` : '';
  }
  // Origin запроса, если он совпадает с доверенной конфигурацией (не по Host атакующего).
  function originTrusted(req) {
    const origin = req.headers.origin;
    if (!origin) return false;
    let o;
    try {
      o = new URL(origin).origin;
    } catch {
      return false;
    }
    const trusted = trustConfigOrigin(req);
    if (!trusted) return false;
    if (o === trusted) return true;
    // допустим только явно настроенные дополнительные origin из YORU_TRUSTED_ORIGINS
    const extra = String(env.YORU_TRUSTED_ORIGINS || '')
      .split(/[\s,]+/)
      .filter(Boolean);
    for (const e of extra) {
      try {
        if (new URL(e).origin === o) return true;
      } catch {
        /* ignore */
      }
    }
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
      const i = part.indexOf('=');
      if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
    return out;
  }
  const isHttps = (req) => PUBLIC_URL.startsWith('https://') || req.headers['x-forwarded-proto'] === 'https';
  const cookie = (req, name, value, maxAge) =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;
  const clientIp = (req) =>
    req.headers['x-forwarded-for']
      ? String(req.headers['x-forwarded-for']).split(',')[0].trim()
      : req.socket.remoteAddress;

  /* ------------------------------------------------------------- сессии и права */
  function currentUser(req) {
    const sid = cookies(req).yoru_v3_s;
    const s = sid && sessions[sid];
    if (!s) return null;
    // Закрываем старые Yoru-only cookie-сессии: ключ владельца обязан быть
    // стабильным Shikimori ID. Иначе сессия считается недействительной.
    if (!account.isShikimoriId(s.uid)) {
      delete sessions[sid];
      saveSessions();
      return null;
    }
    const u = users[s.uid];
    if (!u || u.blocked || Date.now() - (s.seen || s.at) > SESSION_DAYS * 86400e3) {
      delete sessions[sid];
      saveSessions();
      return null;
    }
    if (Date.now() - (s.seen || 0) > 60e3) {
      s.seen = Date.now();
      u.lastSeen = Date.now();
      saveSessions();
      saveUsers();
    }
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
      if (String(d.uid) === String(ownerKey)) {
        delete devices[hash];
        n++;
      }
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
    const now = Date.now(),
      uid = String(ownerKey),
      out = [];
    for (const [hash, d] of Object.entries(devices)) {
      if (String(d.uid) !== uid || !deviceValid(d, now)) continue;
      const name = String(d.name || 'Устройство');
      const { client, device } = account.describeClient({ kind: 'device', ua: d.ua, name, model: d.model });
      out.push({
        id: deviceLinkId('device', hash),
        name,
        linkedAt: Number.isFinite(d.created) ? d.created : null,
        lastSeenAt: Number.isFinite(d.lastSeen) ? d.lastSeen : null,
        current: !!currentDeviceHash && currentDeviceHash === hash,
        client,
        device,
        kind: 'device',
        secret: hash,
      });
    }
    for (const [sid, s] of Object.entries(sessions)) {
      if (String(s.uid) !== uid || !sessionLiveAt(s, now)) continue;
      const desktop = account.isDesktopSession(s);
      const { client, device } = account.describeClient({ kind: 'session', ua: s.ua, desktop });
      const name = desktop ? account.DESKTOP_UA : client !== account.UNKNOWN_CLIENT ? client : 'Браузер';
      out.push({
        id: deviceLinkId('session', sid),
        name,
        linkedAt: Number.isFinite(s.at) ? s.at : null,
        lastSeenAt: Number.isFinite(s.seen || s.at) ? s.seen || s.at : null,
        current: !!currentSessionSid && currentSessionSid === sid,
        client,
        device,
        kind: 'session',
        secret: sid,
      });
    }
    out.sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0) || (b.linkedAt || 0) - (a.linkedAt || 0));
    return out;
  }
  function publicDevices(ownerKey, currentDeviceHash, currentSessionSid) {
    return ownerDevices(ownerKey, currentDeviceHash, currentSessionSid).map(
      ({ id, name, linkedAt, lastSeenAt, current, client, device }) => ({
        id,
        name,
        linkedAt,
        lastSeenAt,
        current,
        client,
        device,
      }),
    );
  }
  // Отзыв устройства владельца. Возвращает true при успехе, false если id не
  // принадлежит активному устройству этого владельца. Запись сохраняется ДО
  // подтверждения; при сбое записи изменённая запись восстанавливается.
  function revokeOwnerDevice(ownerKey, id, currentDeviceHash, currentSessionSid) {
    if (typeof id !== 'string' || !/^[0-9a-f]{64}$/.test(id)) return false;
    const target = ownerDevices(ownerKey, currentDeviceHash, currentSessionSid).find((d) => d.id === id);
    if (!target) return false;
    if (target.kind === 'device') {
      const hash = target.secret,
        saved = devices[hash];
      if (!saved) return false;
      delete devices[hash];
      try {
        writeJson('devices.json', devices);
      } catch (e) {
        devices[hash] = saved;
        throw e;
      }
      return true;
    }
    const sid = target.secret,
      saved = sessions[sid];
    if (!saved) return false;
    delete sessions[sid];
    try {
      writeJson('sessions.json', sessions);
    } catch (e) {
      sessions[sid] = saved;
      throw e;
    }
    return true;
  }
  function deviceUser(req) {
    const m = /^YoruDevice\s+(\S+)$/i.exec(req.headers.authorization || '');
    if (!m) return null;
    const hash = crypto.createHash('sha256').update(m[1]).digest('hex');
    const d = devices[hash];
    if (!deviceValid(d)) {
      if (d) {
        delete devices[hash];
        saveDevices();
      }
      return null;
    }
    // Старые Yoru-only device-сессии (ключ не Shikimori ID) больше не действуют.
    if (!account.isShikimoriId(d.uid)) {
      delete devices[hash];
      saveDevices();
      return null;
    }
    const u = users[d.uid];
    if (!u || u.blocked || !allowedToEnter(u)) return null;
    req.device = d;
    req.deviceHash = hash;
    req.bearer = true;
    req.authViaDevice = true;
    req.deviceOwnerKey = d.uid;
    if (Date.now() - (d.lastSeen || 0) > 60e3) {
      d.lastSeen = Date.now();
      saveDevices();
    }
    return u;
  }
  const allowedToEnter = (u) =>
    !!u &&
    !u.blocked &&
    !accountOf(u.id)?.blocked &&
    (settings.access === 'open' ||
      settings.allow.includes(String(u.nickname).toLowerCase()) ||
      settings.allow.includes(String(u.id)));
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

  /* ---- учёт трафика через сервер ---- */
  const today = () => new Date().toISOString().slice(0, 10);
  function traffic(u) {
    const t = u.traffic || (u.traffic = {});
    const d = today(),
      m = d.slice(0, 7);
    if (t.day !== d) {
      t.day = d;
      t.today = 0;
    }
    if (t.month !== m) {
      t.month = m;
      t.monthBytes = 0;
    }
    t.total = t.total || 0;
    return t;
  }
  function countBytes(u) {
    return new Transform({
      transform(chunk, _, cb) {
        const t = traffic(u);
        if (overCap(u)) return cb(Error('Daily limit'));
        metrics.http.bytes += chunk.length;
        storage.traffic.add(String(u.id));
        t.today += chunk.length;
        t.monthBytes += chunk.length;
        t.total += chunk.length;
        cb(null, chunk);
      },
    });
  }
  const overCap = (u) => settings.dailyCapMB > 0 && traffic(u).today >= settings.dailyCapMB * 1048576;

  const { pipeResponse, forward } = require('./media');
  /* ------------------------------------------------------------- Anime365 */
  const mediaGrants = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [key, entries] of mediaGrants) {
      for (const [url, until] of entries) if (until <= now) entries.delete(url);
      if (!entries.size) mediaGrants.delete(key);
    }
    for (const [k, v] of bearerCache) if (v.until <= now) bearerCache.delete(k);
    for (const [k, v] of failedAdmin) if (now - v.at > 3600000) failedAdmin.delete(k);
    for (const [k, v] of pendingStates) if (now - v.at > 3600000) pendingStates.delete(k);
  }, 60000).unref();
  function grantMedia(owner, value) {
    try {
      const url = new URL(value, SITE);
      if (!/^https?:$/.test(url.protocol)) return;
      const key = String(owner),
        entries = mediaGrants.get(key) || new Map();
      for (const [k, until] of entries) if (until <= Date.now()) entries.delete(k);
      if (entries.size >= 3000) entries.delete(entries.keys().next().value);
      if (!mediaGrants.has(key) && mediaGrants.size >= 500) mediaGrants.delete(mediaGrants.keys().next().value);
      entries.set(url.href, Date.now() + 15 * 60e3);
      mediaGrants.set(key, entries);
      rememberHost(url.href);
    } catch {
      /* malformed upstream URL */
    }
  }
  async function handleApi365(req, res, url) {
    const target = new URL(SITE + url.pathname + url.search);
    target.searchParams.delete('access_token');
    const tok = anime365Token(req.user);
    if (tok && !target.searchParams.has('access_token')) target.searchParams.set('access_token', tok);
    const controller = new AbortController();
    res.once('close', () => controller.abort());
    const up = await api365(target, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
      headers: { 'User-Agent': UA365, Accept: 'application/json' },
    });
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
      } catch {
        /* не JSON */
      }
    }
    send(res, up.status, text, up.headers.get('content-type') || 'application/json; charset=utf-8');
  }

  function rewritePlaylist(text, baseUrl, owner) {
    const fwd = (ref) => {
      const abs = new URL(ref, baseUrl).href;
      grantMedia(owner, abs);
      return '/fwd?u=' + encodeURIComponent(abs);
    };
    return text
      .split(/\r?\n/)
      .map((line) => {
        const t = line.trim();
        if (!t) return line;
        if (t.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (_, ref) => `URI="${fwd(ref)}"`);
        return fwd(t);
      })
      .join('\n');
  }

  const isSmallText = (p) => /\/translations\/ass\/|\.(ass|vtt|srt)(\?|$)/i.test(p);
  async function handleFwd(req, res, url) {
    let target;
    try {
      target = new URL(url.searchParams.get('u'), SITE);
    } catch {
      return send(res, 400, 'bad url');
    }
    if (!/^https?:$/.test(target.protocol)) return send(res, 400, 'bad protocol');
    if (!allowedHosts.has(target.host)) return send(res, 403, 'host not allowed: ' + target.host);
    const u = req.user,
      small = isSmallText(target.pathname);
    const until = mediaGrants.get(String(u.id))?.get(target.href) || 0;
    if (until <= Date.now()) return sendJson(res, 403, { error: 'resource_not_authorized' });
    // видео через сервер — только если владелец разрешил этому пользователю, и в пределах дневного лимита
    if (!small) {
      if (videoLevel(u) === 'direct')
        return sendJson(res, 403, { error: 'Видео через сервер вам не разрешено. Оно грузится напрямую с CDN.' });
      if (overCap(u)) return sendJson(res, 429, { error: 'Лимит видео через сервер на сегодня исчерпан.' });
    }
    const tok = anime365Token(u);
    if (tok && target.host === new URL(SITE).host && !target.searchParams.has('access_token'))
      target.searchParams.set('access_token', tok);
    const headers = { 'User-Agent': UA365, Referer: SITE + '/' };
    if (req.headers.range) headers.Range = req.headers.range;
    metrics.http.streams++;
    try {
      await forward(
        target,
        headers,
        res,
        metrics.provider('media'),
        (text, base) =>
          send(res, 200, rewritePlaylist(text, base, u.id), 'application/vnd.apple.mpegurl', NO_STORE),
        countBytes(u),
      );
    } finally {
      metrics.http.streams--;
    }
  }

  async function handleImg(req, res, url) {
    let target;
    try {
      target = new URL(url.searchParams.get('u'), SITE);
    } catch {
      return send(res, 400, 'bad url');
    }
    if (!imgHostAllowed(target.host)) return send(res, 403, 'host not allowed');
    const headers = { 'User-Agent': isShikiHost(target.host) ? shikiUA() : UA365 };
    if (allowedHosts.has(target.host)) headers.Referer = SITE + '/';
    if (req.headers['if-none-match']) headers['If-None-Match'] = req.headers['if-none-match'];
    const controller = new AbortController();
    res.once('close', () => controller.abort());
    const up = await shikiImages.upstream(target, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    });
    if (up.status === 304) {
      res.writeHead(304, { 'Cache-Control': 'public, max-age=3600' });
      return res.end();
    }
    if (!up.ok) {
      await up.body?.cancel();
      return send(res, up.status, 'upstream ' + up.status);
    }
    if (!(up.headers.get('content-type') || '').startsWith('image/')) {
      await up.body?.cancel();
      return send(res, 415, 'not an image');
    }
    await pipeResponse(up, res);
  }

  /* ------------------------------------------------------------- Shikimori */
  // Лимит Shikimori — на IP сервера, то есть общий для всех: ≤4 запроса в секунду, ≤85 в минуту
  const { cache, throttle, shikiFetch, handleShiki, handleGql, publicRest } = require('./shikimori')({
    getApp: () => app,
    shikiRoute,
    SHIKI,
    shikiUA,
    saveUsers,
    storage,
    isGuestAllowed,
    sameOriginWrite,
    sendJson,
    send,
    readBody,
  });

  const pendingStates = new Map();
  const mobileCodes = new account.MobileOAuthCodes();
  const mobileLimits = new Map();
  // Bounded one-minute buckets; use the socket peer, never untrusted forwarded IPs.
  function mobileRate(req, action) {
    const now = Date.now();
    for (const [k, v] of mobileLimits) if (now >= v.until) mobileLimits.delete(k);
    const key = action + ':' + req.socket.remoteAddress;
    let v = mobileLimits.get(key);
    if (!v) {
      if (mobileLimits.size >= 4096) return false;
      v = { until: now + 60000, count: 0 };
      mobileLimits.set(key, v);
    }
    return ++v.count <= (action === 'start' ? 30 : 60);
  }
  // Mobile OAuth requires a configured canonical HTTPS callback (never Host-derived).
  const desktopCodes = new account.DesktopOAuthCodes();
  const desktopLimits = new Map();
  // Same bounded, socket-peer based buckets as Mobile, but a separate store/limiter.
  function desktopRate(req, action) {
    const now = Date.now();
    for (const [k, v] of desktopLimits) if (now >= v.until) desktopLimits.delete(k);
    const key = action + ':' + req.socket.remoteAddress;
    let v = desktopLimits.get(key);
    if (!v) {
      if (desktopLimits.size >= 4096) return false;
      v = { until: now + 60000, count: 0 };
      desktopLimits.set(key, v);
    }
    return ++v.count <= (action === 'start' ? 30 : 60);
  }
  function mobileHttps(req) {
    try {
      const u = new URL(PUBLIC_URL);
      return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && isHttps(req);
    } catch {
      return false;
    }
  }
  async function handleMobileExchange(req, res) {
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' });
    if (!mobileHttps(req)) return sendJson(res, 400, { error: 'https_required' });
    if (!mobileRate(req, 'exchange')) return sendJson(res, 429, { error: 'rate_limited' });
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return sendJson(res, 415, { error: 'json_required' });
    let body;
    try {
      body = JSON.parse(await readBody(req, 2048));
    } catch {
      return sendJson(res, 400, { error: 'invalid_request' });
    }
    if (!body || Array.isArray(body) || Object.keys(body).sort().join(',') !== 'code,state,verifier')
      return sendJson(res, 400, { error: 'invalid_request' });
    const uid = mobileCodes.consume(body.code, body.verifier, body.state);
    if (!uid)
      return sendJson(res, 400, {
        error: 'invalid_grant',
        message: 'Код входа недействителен или истёк. Начните вход заново.',
      });
    const u = users[uid];
    if (!u || !accountOf(uid) || !allowedToEnter(u))
      return sendJson(res, 403, { error: 'access_denied', message: 'Доступ к Yoru запрещён.' });
    const raw = account.randomToken();
    const model = account.parseDeviceModel(req.headers['x-yoru-device-model']);
    devices[account.sha256(raw)] = {
      uid,
      name: 'Yoru Android',
      created: Date.now(),
      lastSeen: Date.now(),
      source: 'device',
      ...(model ? { model } : {}),
    };
    saveDevices();
    return sendJson(res, 200, {
      deviceToken: raw,
      user: { id: Number(u.id), nickname: u.nickname || '', avatar: u.avatar || '' },
      capabilities: { tmdb: !!tmdbKey() },
    });
  }
  // Desktop handoff redemption: JSON {code,state,verifier} only; single use, 60s TTL, PKCE S256,
  // access policy re-checked live. Returns a fresh, *separate* normal 64-lower-hex cookie session.
  async function handleDesktopExchange(req, res) {
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'method_not_allowed' });
    if (!mobileHttps(req)) return sendJson(res, 400, { error: 'https_required' });
    if (!desktopRate(req, 'exchange')) return sendJson(res, 429, { error: 'rate_limited' });
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return sendJson(res, 415, { error: 'json_required' });
    let body;
    try {
      body = JSON.parse(await readBody(req, 2048));
    } catch {
      return sendJson(res, 400, { error: 'invalid_request' });
    }
    if (!body || Array.isArray(body) || Object.keys(body).sort().join(',') !== 'code,state,verifier')
      return sendJson(res, 400, { error: 'invalid_request' });
    const grant = desktopCodes.redeem(body.code, body.verifier, body.state);
    if (!grant)
      return sendJson(res, 400, {
        error: 'invalid_grant',
        message: 'Код входа недействителен или истёк. Начните вход заново.',
      });
    const uid = grant.uid;
    const u = users[uid];
    if (!u || !accountOf(uid) || !allowedToEnter(u))
      return sendJson(res, 403, { error: 'access_denied', message: 'Доступ к Yoru запрещён.' });
    // The source Web session must still be live, still belong to the same uid, and still pass
    // policy at redemption. Logout, kick/revoke or expiry of that session fails the exchange.
    const src = grant.sourceSid ? sessions[grant.sourceSid] : null;
    if (!grant.sourceSid || !src)
      return sendJson(res, 400, {
        error: 'invalid_grant',
        message: 'Сессия входа завершена. Начните вход заново.',
      });
    if (String(src.uid) !== String(uid) || Date.now() - (src.seen || src.at) > SESSION_DAYS * 86400e3) {
      delete sessions[grant.sourceSid];
      saveSessions();
      return sendJson(res, 400, {
        error: 'invalid_grant',
        message: 'Сессия входа завершена. Начните вход заново.',
      });
    }
    const srcUser = users[src.uid];
    if (!srcUser || srcUser.blocked || !accountOf(src.uid) || !allowedToEnter(srcUser))
      return sendJson(res, 403, { error: 'access_denied', message: 'Доступ к Yoru запрещён.' });
    // A fresh session owned solely by this Desktop client; never reuses the browser session sid.
    const sessionToken = crypto.randomBytes(32).toString('hex');
    sessions[sessionToken] = { uid, at: Date.now(), seen: Date.now(), ua: account.DESKTOP_UA, desktop: true };
    saveSessions();
    return sendJson(res, 200, { sessionToken });
  }
  const redirectUri = (req) =>
    PUBLIC_URL
      ? `${PUBLIC_URL}/oauth/shikimori`
      : `http://${req.headers.host || `127.0.0.1:${PORT}`}/oauth/shikimori`;
  const publicBase = (req) =>
    PUBLIC_URL || `${isHttps(req) ? 'https' : 'http'}://${req.headers.host || `127.0.0.1:${PORT}`}`;
  const scriptJson = (value) =>
    JSON.stringify(value)
      .replace(/</g, '\\u003c')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  function trustedTvOrigin() {
    try {
      const u = new URL(PUBLIC_URL);
      return u.protocol === 'https:' ? u.origin : '';
    } catch {
      return '';
    }
  }

  // Нормализованный стабильный ID Shikimori из ответа whoami: целое без пробелов, иначе строка.
  const normShikiId = account.normalizeShikimoriId;
  // Непрозрачный nonce-cookie для привязки OAuth-состояния к браузеру (HttpOnly, короткий срок).
  const oauthCookie = (req, nonce) =>
    `yoru_v3_oauth=${nonce}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${15 * 60}${isHttps(req) ? '; Secure' : ''}`;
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

  const { page, loginPage, tvManualPage, tvPairPage } = require('./auth-pages')({
    esc,
    HEAD_META,
    shikiRoute,
    getApp: () => app,
  });

  async function handleOAuth(req, res, url) {
    const mobile = url.pathname === '/auth/mobile/shikimori';
    const desktop = url.pathname === '/auth/desktop/shikimori';
    let desktopPort = 0,
      desktopChallenge = '',
      desktopState = '';
    if (mobile || desktop) {
      res.setHeader('Referrer-Policy', 'no-referrer');
      if (req.method !== 'GET') return sendJson(res, 405, { error: 'method_not_allowed' });
      if (!mobileHttps(req)) return sendJson(res, 400, { error: 'https_required' });
      if (mobile) {
        if (!mobileRate(req, 'start')) return sendJson(res, 429, { error: 'rate_limited' });
        if (
          [...url.searchParams.keys()].sort().join(',') !== 'challenge,mobile_state' ||
          !account.mobileDigest(url.searchParams.get('challenge')) ||
          !account.mobileDigest(url.searchParams.get('mobile_state'))
        )
          return sendJson(res, 400, { error: 'invalid_request' });
      } else {
        if (!desktopRate(req, 'start')) return sendJson(res, 429, { error: 'rate_limited' });
        if ([...url.searchParams.keys()].sort().join(',') !== 'challenge,desktop_state,port')
          return sendJson(res, 400, { error: 'invalid_request' });
        desktopChallenge = url.searchParams.get('challenge') || '';
        desktopState = url.searchParams.get('desktop_state') || '';
        const portRaw = url.searchParams.get('port') || '';
        if (
          !account.mobileDigest(desktopChallenge) ||
          !account.mobileDigest(desktopState) ||
          !/^[1-9]\d{3,4}$/.test(portRaw)
        )
          return sendJson(res, 400, { error: 'invalid_request' });
        desktopPort = Number(portRaw);
        if (desktopPort < 1024 || desktopPort > 65535) return sendJson(res, 400, { error: 'invalid_request' });
        // A verified same-origin Web cookie already owns this account: no second Shikimori prompt.
        const known = currentUser(req);
        if (known && req.sid && allowedToEnter(known)) {
          // Bind the source Web session in memory only; it must still be live at redemption.
          const code = desktopCodes.issue(String(known.id), desktopChallenge, desktopState, {
            sourceSid: String(req.sid),
          });
          if (!code) return sendJson(res, 503, { error: 'oauth_busy' });
          return redirect(
            res,
            `http://127.0.0.1:${desktopPort}/yoru/oauth/callback?` +
              new URLSearchParams({ code, state: desktopState }),
            { 'Referrer-Policy': 'no-referrer' },
          );
        }
      }
    }
    if (mobile || desktop || url.pathname === '/auth/shikimori/login') {
      if (!app) return redirect(res, '/login');
      for (const [k, v] of pendingStates) if (Date.now() - v.at >= 15 * 60e3) pendingStates.delete(k);
      if (pendingStates.size >= 4096) return sendJson(res, 503, { error: 'oauth_busy' });
      const state = crypto.randomBytes(16).toString('hex');
      const ru = redirectUri(req); // фиксированный адрес возврата
      const nonce = crypto.randomBytes(16).toString('hex'); // привязка к браузеру
      const next = String(url.searchParams.get('next') || '/');
      pendingStates.set(state, {
        ru,
        nonce,
        at: Date.now(),
        next: next.startsWith('/') && !/^[/\\]{2}|[\\\r\n]/.test(next) ? next : '/',
      });
      if (mobile)
        Object.assign(pendingStates.get(state), {
          mobile: true,
          challenge: url.searchParams.get('challenge'),
          mobileState: url.searchParams.get('mobile_state'),
        });
      if (desktop)
        Object.assign(pendingStates.get(state), {
          desktop: true,
          challenge: desktopChallenge,
          desktopState,
          port: desktopPort,
        });
      for (const [k, v] of pendingStates) if (Date.now() - v.at > 15 * 60e3) pendingStates.delete(k);
      const scope = ['user_rates', ...((app.scopes || []).includes('messages') ? ['messages'] : [])].join(' ');
      const q = new URLSearchParams({
        client_id: app.client_id,
        redirect_uri: ru,
        response_type: 'code',
        scope,
        state,
      });
      const primary = SHIKI + '/oauth/authorize?' + q;
      const backup = shikiRoute.mirror && shikiRoute.mirror + '/oauth/authorize?' + q;
      const manual = backup && url.searchParams.get('mirror') === '1';
      if (backup && !manual && req.headers.accept?.includes('text/html')) {
        return send(res, 200, authorizePage(primary, backup, esc), HTML, {
          ...NO_STORE,
          'Set-Cookie': oauthCookie(req, nonce),
          'Referrer-Policy': 'no-referrer',
        });
      }
      res.writeHead(302, {
        Location: manual ? backup : primary,
        'Set-Cookie': oauthCookie(req, nonce),
        ...NO_STORE,
      });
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
      if (url.searchParams.get('error'))
        return send(res, 400, 'Вход отменён. Вернитесь в приложение и попробуйте снова.', undefined, {
          'Set-Cookie': clearOAuthCookie(req),
        });
      const providerCode = url.searchParams.get('code');
      if (
        url.searchParams.getAll('code').length !== 1 ||
        !providerCode ||
        providerCode.length > 2048 ||
        /[\x00-\x20\x7f]/.test(providerCode)
      )
        return sendJson(res, 400, { error: 'invalid_request' });
    }
    const r = await shikiRoute.upstream(
      SHIKI + '/oauth/token',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': shikiUA() },
        body: JSON.stringify({
          grant_type: 'authorization_code',
          client_id: app.client_id,
          client_secret: app.client_secret,
          code: url.searchParams.get('code'),
          redirect_uri: st.ru,
        }),
      },
      throttle,
    );
    if (!r.ok) {
      console.warn('[yoru] OAuth token:', r.status);
      return redirect(res, '/login?e=token');
    }
    const token = await r.json();
    const who = await shikiFetch(SHIKI + '/api/users/whoami', { token: token.access_token });
    if (!who.ok) return redirect(res, '/login?e=token');
    const me = await who.json();
    const id = normShikiId(me && me.id);
    if (!id) return redirect(res, '/login?e=token');
    const prev = users[id];
    if (prev && prev.blocked) return redirect(res, '/login?e=blocked');
    const u = prev || {
      id,
      appearance: appearance(settings.appearance),
      created: Date.now(),
      anime365: '',
      video: 'default',
      traffic: {},
    };
    Object.assign(u, { id, nickname: me.nickname, avatar: me.avatar || (me.image && me.image.x80) || '' });
    if (!allowedToEnter(u)) {
      settings.requests = [
        { id, nickname: u.nickname, avatar: u.avatar, at: Date.now() },
        ...(settings.requests || []).filter((x) => x.id !== id),
      ].slice(0, 30);
      saveSettings();
      return redirect(res, '/login?e=denied');
    }
    const avatar = u.avatar;
    u.token = token;
    u.lastSeen = Date.now();
    users[id] = u;
    if (settings.requests) {
      settings.requests = settings.requests.filter((x) => x.id !== id);
      saveSettings();
    }
    saveUsers();
    // Учётная запись по ключу Shikimori ID (роль/блокировка/claim и флаги провайдеров)
    const acc =
      accounts[id] ||
      (accounts[id] = {
        id,
        nickname: u.nickname,
        role: 'user',
        created: Date.now(),
        blocked: false,
        anime365: false,
        claim: null,
      });
    acc.nickname = u.nickname;
    acc.shikimori = { id, nickname: u.nickname, avatar, at: Date.now() };
    migrateLinkedAccountData(id);
    saveAccounts();
    if (st.mobile) {
      const code = mobileCodes.issue(id, st.challenge, st.mobileState);
      if (!code) return sendJson(res, 503, { error: 'oauth_busy' });
      return redirect(
        res,
        'app.yoru.mobile://oauth/callback?' + new URLSearchParams({ code, state: st.mobileState }),
        { 'Set-Cookie': clearOAuthCookie(req), 'Referrer-Policy': 'no-referrer' },
      );
    }
    if (st.desktop) {
      // Cold browser success: establish the standard Web session first, then bind that source
      // sid to the one-time code. The loopback callback carries only the code/state; the OAuth
      // nonce cookie is cleared while the normal session cookie is kept.
      const dsid = crypto.randomBytes(32).toString('hex');
      sessions[dsid] = {
        uid: id,
        at: Date.now(),
        seen: Date.now(),
        ua: String(req.headers['user-agent'] || '').slice(0, SESSION_UA_MAX),
        desktop: false,
      };
      saveSessions();
      const code = desktopCodes.issue(id, st.challenge, st.desktopState, { sourceSid: dsid });
      if (!code) {
        delete sessions[dsid];
        saveSessions();
        return sendJson(res, 503, { error: 'oauth_busy' });
      }
      return redirect(
        res,
        `http://127.0.0.1:${st.port}/yoru/oauth/callback?` + new URLSearchParams({ code, state: st.desktopState }),
        {
          'Set-Cookie': [cookie(req, 'yoru_v3_s', dsid, SESSION_DAYS * 86400), clearOAuthCookie(req)],
          'Referrer-Policy': 'no-referrer',
        },
      );
    }
    const sid = crypto.randomBytes(32).toString('hex');
    sessions[sid] = {
      uid: id,
      at: Date.now(),
      seen: Date.now(),
      ua: String(req.headers['user-agent'] || '').slice(0, SESSION_UA_MAX),
      desktop: false,
    };
    saveSessions();
    return finish(res, 303, {
      Location: st.next || '/',
      'Set-Cookie': cookie(req, 'yoru_v3_s', sid, SESSION_DAYS * 86400),
      ...NO_STORE,
    });
  }

  /* ---- переход данных ранее привязанных Yoru-записей на ключ Shikimori ID ----
   * Старые нативные записи хранили данные по accountId ('a…') и содержали
   * привязку shikimori.id. При подтверждённом входе с тем же Shikimori ID
   * фиксируем соответствие sid → dataKey в claims.json, чтобы данные стали
   * доступны без копирования. Конфликт (у обеих сторон есть данные) оставляет
   * записи на месте, пишет отметку в аккаунт и не сливает истории. */
  function migrateLinkedAccountData(sid) {
    const target = String(sid),
      acc = accounts[target];
    if (claims.sidData[target]) return claims.sidData[target];
    const matches = Object.entries(accounts).filter(
      ([id, a]) => id !== target && normShikiId(a?.shikimori?.id) === target,
    );
    const hasData = (key) => storage.occupied.has(key);
    const report = (conflict, key, reason) => {
      acc.claim = { migrated: !conflict, conflict, from: key, reason, at: Date.now() };
      saveAccounts();
    };
    if (matches.length > 1) {
      report(true, null, 'multiple_linked_accounts');
      return null;
    }
    if (!matches.length) return null;
    const [legacyId] = matches[0];
    // Earlier claims already made the shared Shikimori key authoritative.
    const legacyKey = String(claims.byAccount?.[legacyId]?.legacyKey || legacyId);
    if (
      legacyKey !== target &&
      (hasData(target) ||
        Object.entries(claims.sidData).some(([id, r]) => id !== target && r.dataKey === legacyKey))
    ) {
      report(true, legacyKey, 'occupied_data_key');
      return null;
    }
    if (account.isShikimoriId(legacyKey) && legacyKey !== target) {
      report(true, legacyKey, 'different_verified_owner');
      return null;
    }
    const oldUser = users[legacyId],
      u = users[target];
    if (oldUser?.anime365 && u?.anime365 && JSON.stringify(oldUser.anime365) !== JSON.stringify(u.anime365)) {
      report(true, legacyKey, 'provider_token_conflict');
      return null;
    }
    if (oldUser?.anime365 && u && !u.anime365) {
      u.anime365 = oldUser.anime365;
      acc.anime365 = true;
      saveUsers();
    }
    const rec = account.recordSidData(claims.sidData, target, { dataKey: legacyKey, accountId: legacyId });
    saveClaims();
    report(false, legacyKey, 'verified_shikimori_id');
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
      const ip = clientIp(req),
        now = Date.now();
      const starts = (tvPairStarts.get(ip) || []).filter((at) => now - at < 60e3);
      if (starts.length >= 10)
        return sendJson(res, 429, { error: 'Слишком много попыток подключения. Подождите минуту.' });
      starts.push(now);
      tvPairStarts.set(ip, starts);
      let name = 'Yoru TV';
      try {
        name = cleanStr(JSON.parse((await readBody(req, 4096)) || '{}').name, 80) || name;
      } catch {
        /* default */
      }
      const model = /^Yoru (?:Android|Mobile)$/i.test(name)
        ? account.parseDeviceModel(req.headers['x-yoru-device-model'])
        : '';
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
        try {
          body = JSON.parse((await readBody(req, 4096)) || '{}');
        } catch {
          /* invalid */
        }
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
          uid: String(r.accountId),
          name: r.deviceName,
          created: Date.now(),
          lastSeen: Date.now(),
          source: 'device',
          ...(r.deviceModel ? { model: r.deviceModel } : {}),
        };
        saveDevices();
        const cu = users[String(r.accountId)] || {};
        return sendJson(res, 200, {
          status: 'approved',
          deviceToken: raw,
          deviceCode: raw,
          user: {
            id: cu.id ? (Number.isFinite(+cu.id) ? +cu.id : cu.id) : r.accountId,
            nickname: cu.nickname || '',
            avatar: cu.avatar || '',
          },
          capabilities: { tmdb: !!tmdbKey() },
        });
      }
      if (r.status === 'pending')
        return sendJson(res, 200, { status: 'pending', interval: r.interval, expiresIn: r.expiresIn });
      if (r.status === 'denied') return sendJson(res, 200, { status: 'denied' });
      // expired / consumed
      return sendJson(res, 410, { status: r.status });
    }
    if (p === '/api/tv/activation/status' && req.method === 'GET') {
      if (!req.authViaCookie || !accountOf(req.user?.id)) return sendJson(res, 403, { error: 'cookie_required' });
      const pairs = [...tvPairings.byDevice.values()]
        .filter((p) => p.ownerAccountId === String(req.user.id) && p.status === 'pending')
        .map((p) => tvPairings.pageView(p.userCode));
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
      try {
        code = String(JSON.parse((await readBody(req, 4096)) || '{}').code || '');
      } catch {
        /* invalid */
      }
      if (!currentUser(req) || currentUser(req).id !== u.id)
        return sendJson(res, 403, { error: 'session_changed' });
      if (!code) return sendJson(res, 400, { error: 'Нужен код' });
      const r =
        p === '/api/tv/pair/confirm'
          ? tvPairings.approveByCode(code, String(u.id))
          : tvPairings.denyByCode(code, String(u.id));
      if (r.error)
        return sendJson(res, r.error === 'not_owner' ? 403 : r.error === 'too_many' ? 429 : 410, {
          status: r.error,
        });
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
      try {
        code = String(JSON.parse((await readBody(req, 4096)) || '{}').code || '');
      } catch {
        /* invalid */
      }
      const record = tvPairings.getByUserCode(code);
      if (!record || record.status === 'consumed' || record.expires <= Date.now())
        return sendJson(res, 410, { status: record?.status || 'expired' });
      if (!tvPairings.revokeByUserCode(code, String(u.id))) return sendJson(res, 403, { error: 'not_owner' });
      return sendJson(res, 200, { ok: true });
    }
    // Страница подтверждения (GET): только читает заявку и показывает код/устройство
    if (p === '/tv/pair' && req.method === 'GET') {
      const code = String(url.searchParams.get('code') || '').toUpperCase();
      const u = currentUser(req);
      if (!u || !allowedToEnter(u) || !accountOf(u.id))
        return redirect(res, '/login?next=' + encodeURIComponent('/tv/pair?code=' + code));
      if (!code) return send(res, 200, tvManualPage(), HTML, NO_STORE);
      const record = tvPairings.getByUserCode(code);
      if (record && record.ownerAccountId && record.ownerAccountId !== String(u.id))
        return sendJson(res, 403, { error: 'not_owner' });
      const pair = tvPairings.pageView(code);
      if (!pair)
        return send(
          res,
          410,
          tvPairPage(null, { error: 'Код устарел. Начните подключение в приложении заново.' }),
          HTML,
          NO_STORE,
        );
      return send(res, 200, tvPairPage(pair, { code, user: u }), HTML, NO_STORE);
    }
    return sendJson(res, 404, { error: 'not found' });
  }

  // HTML-страница сверки и подтверждения. Сама по себе сессию не выдаёт.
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
      try {
        r = await shikiFetch(SHIKI + '/api/users/whoami', { token: m[1] });
      } catch (e) {
        // После истечения кеша нужна новая проверка whoami.
        req.bearerError = 'Shikimori недоступен для проверки токена';
        return null;
      }
      if (r) {
        if (!r.ok) {
          bearerCache.delete(key);
          req.bearerError = `Shikimori не подтвердил токен (HTTP ${r.status})`;
          return null;
        }
        const me = await r.json().catch(() => null);
        const sid = normShikiId(me && me.id);
        if (!sid) {
          req.bearerError = 'Shikimori не вернул стабильный ID в whoami';
          return null;
        }
        hit = {
          uid: sid,
          nickname: me.nickname || '',
          avatar: me.avatar || (me.image && me.image.x80) || '',
          until: Date.now() + 15 * 60e3,
        };
        if (bearerCache.size > 500) bearerCache.delete(bearerCache.keys().next().value);
        bearerCache.set(key, hit);
      }
    }
    let u = users[hit.uid];
    // зашёл с телевизора раньше, чем на сайт: заводим пользователя, если ник в списке доступа
    if (!u) {
      const draft = {
        id: hit.uid,
        appearance: appearance(settings.appearance),
        nickname: hit.nickname,
        avatar: hit.avatar,
        created: Date.now(),
        anime365: '',
        video: 'default',
        traffic: {},
      };
      if (!allowedToEnter(draft)) {
        req.bearerError = `Ника ${hit.nickname} нет в списке доступа Yoru`;
        return null;
      }
      u = users[hit.uid] = draft;
      saveUsers();
    }
    if (u.blocked) {
      req.bearerError = 'Доступ для этого аккаунта закрыт администратором';
      return null;
    }
    if (!allowedToEnter(u)) {
      req.bearerError = `Ника ${u.nickname} нет в списке доступа Yoru`;
      return null;
    }
    // Учётная запись по ключу Shikimori ID (флаги провайдеров, роль) — так же, как после OAuth
    if (!accounts[hit.uid]) {
      accounts[hit.uid] = {
        id: hit.uid,
        nickname: u.nickname || hit.nickname,
        role: 'user',
        created: Date.now(),
        blocked: false,
        anime365: false,
        claim: null,
        shikimori: {
          id: hit.uid,
          nickname: u.nickname || hit.nickname,
          avatar: u.avatar || hit.avatar,
          at: Date.now(),
        },
      };
      saveAccounts();
    }
    migrateLinkedAccountData(hit.uid);
    req.bearer = true;
    req.authViaBearer = true;
    req.deviceOwnerKey = hit.uid;
    if (Date.now() - (u.lastSeen || 0) > 60000) {
      u.lastSeen = Date.now();
      saveUsers();
    }
    return u;
  }

  /* ------------------------------------------------------------- «я» */
  function meObject(u) {
    const t = traffic(u);
    const acc = accountOf(u.id);
    return {
      id: u.id,
      nickname: u.nickname,
      avatar: u.avatar,
      anime365: !!(u.anime365 && (typeof u.anime365 !== 'string' ? true : u.anime365)),
      sharedAnime365: !!SHARED_365,
      video: videoLevel(u),
      dailyCapMB: settings.dailyCapMB,
      trafficToday: t.today || 0,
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
  const authObject = (u) => ({
    configured: !!app,
    loggedIn: !!u.token,
    expired: !u.token,
    user: { id: +u.id, nickname: u.nickname, avatar: u.avatar },
    scope: (u.token && u.token.scope) || '',
    origin: SHIKI,
  });

  async function check365(tok) {
    if (!tok) return { ok: false, error: 'Токен не задан.' };
    try {
      const feed = await (
        await api365(`${SITE}/api/translations?feed=recent&limit=1`, { headers: { 'User-Agent': UA365 } })
      ).json();
      const id = feed && feed.data && feed.data[0] && feed.data[0].id;
      const j = await (
        await api365(`${SITE}/api/translations/embed/${id}?access_token=${encodeURIComponent(tok)}`, {
          headers: { 'User-Agent': UA365 },
        })
      ).json();
      if (j.error) return { ok: false, error: j.error.message, code: j.error.code };
      return { ok: true };
    } catch (e) {
      return { ok: false, error: 'Нет связи с Anime365: ' + e.message };
    }
  }

  const cleanStr = (v, n = 200) => (v == null ? '' : String(v).slice(0, n));
  function dataKey(ownerKey) {
    return account.sidDataKey(claims.sidData, String(ownerKey)) || String(ownerKey);
  }
  function historyRequest(u, op, arg, url) {
    return storage.history(
      dataKey(u.id),
      op,
      arg,
      url?.search,
      op === 'overview' ? publicDevices(u.id).length : 0,
    );
  }
  async function handleSync(req, res, url) {
    const u = req.user;
    if (req.method === 'GET') {
      if (url.searchParams.get('journal') === '1')
        return sendJson(res, 200, { sessions: await historyRequest(u, 'journal') });
      return sendJson(res, 200, await historyRequest(u, 'view', null, url));
    }
    if (req.method !== 'POST' && req.method !== 'PUT') return sendJson(res, 405, { error: 'Method not allowed' });
    if (!req.bearer && !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
    let body;
    try {
      body = JSON.parse((await readBody(req, 512 * 1024)) || '{}');
    } catch {
      return sendJson(res, 400, { error: 'Bad JSON' });
    }
    return sendJson(
      res,
      200,
      await (Array.isArray(body?.sessions)
        ? historyRequest(u, 'journalPut', body.sessions)
        : historyRequest(u, 'merge', body)),
    );
  }
  async function handleMe(req, res, url) {
    const u = req.user;
    const p = url.pathname;
    // ---- Профиль Yoru: аккаунт, привязки, сброс ----
    if (p === '/me/account') {
      if (req.method !== 'GET') return send(res, 405, 'method not allowed');
      const acc = accountOf(u.id);
      return sendJson(res, 200, {
        account: acc
          ? account.publicAccount(acc)
          : {
              id: String(u.id),
              login: null,
              role: 'user',
              providers: { shikimori: !!u.token, anime365: !!u.anime365 },
            },
        me: meObject(u),
        shikimori:
          acc && acc.shikimori
            ? {
                id: acc.shikimori.id,
                nickname: acc.shikimori.nickname,
                avatar: acc.shikimori.avatar,
                at: acc.shikimori.at,
              }
            : u.token
              ? { linked: true }
              : null,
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
      if ((!req.authViaCookie && !req.authViaDevice) || !sameOriginWrite(req))
        return sendJson(res, 403, { error: 'forbidden' });
      const b = await readJsonBody(req);
      if (!revokeOwnerDevice(u.id, b && b.id, req.deviceHash, req.sid))
        return sendJson(res, 404, { error: 'not found' });
      return finish(res, 204, NO_STORE);
    }
    if (p === '/me/stackflow') {
      const flow = require('./stackflow.js');
      if (req.method === 'GET') return sendJson(res, 200, u.stackFlow || flow.initial());
      if (req.method !== 'POST') return send(res, 405, 'method not allowed');
      if (!sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
      const body = await readJsonBody(req);
      const current = u.stackFlow || flow.initial();
      const next = flow.transition(current, body);
      if (!next) return sendJson(res, 409, current);
      u.stackFlow = next;
      saveUsers();
      await storage.flush();
      // During a batch the exclusion sets never change and may contain thousands of ids.
      if (next.deck.length) {
        const { seen, skipped, ...active } = next;
        return sendJson(res, 200, active);
      }
      return sendJson(res, 200, next);
    }
    if (p === '/me/overview') {
      if (req.method !== 'GET') return send(res, 405, 'method not allowed');
      return sendJson(res, 200, await historyRequest(u, 'overview'));
    }
    if (p === '/me/progress/forget') {
      if (req.method !== 'POST') return send(res, 405, 'method not allowed');
      if (!req.bearer && !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
      const b = await readJsonBody(req);
      const aids = (Array.isArray(b.aids) ? b.aids : [b.aid])
        .map(Number)
        .filter((x) => x > 0)
        .slice(0, 200);
      if (!b.all && !aids.length) return sendJson(res, 400, { error: 'Нужен aid' });
      return sendJson(res, 200, await historyRequest(u, 'forget', { aids, all: !!b.all }));
    }
    if (p === '/me/progress') {
      if (req.method === 'GET') return sendJson(res, 200, await historyRequest(u, 'get', null, url));
      if (req.method !== 'POST') return send(res, 405, 'method not allowed');
      if (!req.bearer && !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
      const b = await readJsonBody(req);
      return sendJson(res, 200, await historyRequest(u, 'save', b.items || [b]));
    }
    if (p === '/me/prefs') {
      if (req.method === 'GET') return sendJson(res, 200, await historyRequest(u, 'prefs'));
      if (!req.bearer && !sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
      return sendJson(res, 200, await historyRequest(u, 'prefsPut', await readJsonBody(req)));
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
        if (acc) {
          acc.anime365 = true;
          saveAccounts();
        }
      } else {
        u.anime365 = '';
        const acc = accountOf(u.id);
        if (acc) {
          acc.anime365 = false;
          saveAccounts();
        }
      }
      saveUsers();
      return sendJson(res, 200, meObject(u));
    }
    if (p === '/me/check365')
      return sendJson(res, 200, await check365(String(b.token || '').trim() || anime365Token(u)));
    sendJson(res, 404, { error: 'not found' });
  }

  /* ------------------------------------------------------------- панель администратора: /admin_panel */
  const derive = require('node:util').promisify(crypto.scrypt);
  const scrypt = async (pw, salt) => (await derive(String(pw), salt, 32)).toString('hex');
  const sameText = (a, b) => {
    const x = crypto.createHash('sha256').update(String(a)).digest(),
      y = crypto.createHash('sha256').update(String(b)).digest();
    return crypto.timingSafeEqual(x, y);
  };
  async function checkAdmin(login, pw) {
    if (adminFromEnv()) return sameText(login, ENV_ADMIN_LOGIN) & sameText(pw, ENV_ADMIN_PASSWORD) ? true : false;
    if (!adminStore.hash) return false;
    return !!(
      sameText(String(login).toLowerCase(), adminStore.login) &
      sameText(await scrypt(pw, adminStore.salt), adminStore.hash)
    );
  }
  const ADMIN_DAYS = 14;
  function currentAdmin(req) {
    const sid = cookies(req).yoru_v3_adm;
    const s = sid && adminStore.sessions[sid];
    if (!s || !adminConfigured()) return false;
    if (Date.now() - (s.seen || s.at) > ADMIN_DAYS * 86400e3 || (s.epoch || 0) !== (adminStore.epoch || 0)) {
      delete adminStore.sessions[sid];
      saveAdmin();
      return false;
    }
    if (Date.now() - (s.seen || 0) > 60e3) {
      s.seen = Date.now();
      saveAdmin();
    }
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
    return page(
      `Yoru — ${title}`,
      `<div class="logo"><img class="mark" src="/logo.svg" alt="">Yoru<small>администрирование</small></div><h1>${esc(title)}</h1>${err ? `<p class="err">${esc(err)}</p>` : ''}${form}`,
    );
  }
  const setupForm = (err) =>
    adminPage(
      'Первый запуск',
      `<p>Создайте логин и пароль администратора. Код первого запуска находится в <code>data/setup-code.txt</code>.</p>
  <form method="post" action="/admin_panel/setup">
  <label>Код первого запуска<input name="code" required autocomplete="off" autocapitalize="characters"></label>
  <label>Логин<input name="login" required autocomplete="username" minlength="3" maxlength="40"></label>
  <label>Пароль<input name="password" type="password" required autocomplete="new-password" minlength="10"></label>
  <label>Пароль ещё раз<input name="password2" type="password" required autocomplete="new-password" minlength="10"></label>
  <button class="btn">Создать администратора</button></form>
  <p class="note">Этот вход нужен только для администрирования и не связан с аккаунтами Shikimori.</p>`,
      err,
    );
  const loginForm = (err) =>
    adminPage(
      'Вход администратора',
      `<form method="post" action="/admin_panel/login">
  <label>Логин<input name="login" required autocomplete="username"></label>
  <label>Пароль<input name="password" type="password" required autocomplete="current-password"></label>
  <button class="btn">Войти</button></form>`,
      err,
    );

  function startAdminSession(req, res) {
    const sid = crypto.randomBytes(32).toString('hex');
    adminStore.sessions[sid] = {
      at: Date.now(),
      seen: Date.now(),
      epoch: adminStore.epoch || 0,
      ip: clientIp(req),
    };
    saveAdmin();
    return finish(res, 303, {
      Location: '/admin_panel',
      'Set-Cookie': `yoru_v3_adm=${sid}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${ADMIN_DAYS * 86400}${isHttps(req) ? '; Secure' : ''}`,
      ...NO_STORE,
    });
  }
  async function handleAdminPanel(req, res, url) {
    const p = url.pathname.replace(/\/+$/, '') || '/admin_panel';
    if (p === '/admin_panel/logout') {
      if (req.method === 'GET' || req.method === 'HEAD') return redirect(res, '/admin_panel');
      if (req.method !== 'POST' || !originTrusted(req) || req.headers['x-yoru'] !== '1')
        return sendJson(res, 403, { error: 'forbidden' });
      const sid = cookies(req).yoru_v3_adm;
      if (sid && adminStore.sessions[sid]) {
        delete adminStore.sessions[sid];
        saveAdmin();
      }
      return redirect(res, '/admin_panel', { 'Set-Cookie': 'yoru_v3_adm=; Path=/; Max-Age=0' });
    }
    if (req.method === 'POST') {
      if (tooMany(req))
        return send(res, 429, adminPage('Слишком много попыток', '<p>Подождите 15 минут.</p>'), HTML, NO_STORE);
      const b = new URLSearchParams(await readBody(req, 8192));
      if (p === '/admin_panel/setup') {
        if (adminConfigured()) return redirect(res, '/admin_panel');
        const code = String(b.get('code') || '')
          .trim()
          .toUpperCase();
        if (!setupCode || !sameText(code, setupCode)) {
          failed(req);
          await new Promise((r) => setTimeout(r, 800));
          return send(res, 400, setupForm('Неверный код. Проверьте data/setup-code.txt.'), HTML, NO_STORE);
        }
        const login = String(b.get('login') || '')
            .trim()
            .toLowerCase(),
          pw = String(b.get('password') || '');
        if (login.length < 3) return send(res, 400, setupForm('Логин — от 3 символов.'), HTML, NO_STORE);
        if (pw.length < 10) return send(res, 400, setupForm('Пароль — от 10 символов.'), HTML, NO_STORE);
        if (pw !== String(b.get('password2') || ''))
          return send(res, 400, setupForm('Пароли не совпадают.'), HTML, NO_STORE);
        const salt = crypto.randomBytes(16).toString('hex'),
          hash = await scrypt(pw, salt);
        if (!setupCode || adminConfigured()) return send(res, 409, 'already configured');
        Object.assign(adminStore, { login, salt, hash });
        adminStore.epoch = (adminStore.epoch || 0) + 1;
        adminStore.sessions = {};
        writeJson('admin.json', adminStore);
        setupCode = '';
        await storage.flush();
        await fs.promises.unlink(setupFile).catch(() => {});
        console.log(`  Администратор создан`);
        return startAdminSession(req, res);
      }
      if (p === '/admin_panel/login') {
        if (!(await checkAdmin(b.get('login') || '', b.get('password') || ''))) {
          failed(req);
          await new Promise((r) => setTimeout(r, 800));
          return send(res, 401, loginForm('Неверный логин или пароль.'), HTML, NO_STORE);
        }
        failedAdmin.delete(clientIp(req));
        return startAdminSession(req, res);
      }
      return send(res, 404, 'not found');
    }
    if (!adminConfigured()) return send(res, 200, setupForm(), HTML, NO_STORE);
    if (!currentAdmin(req)) return send(res, 200, loginForm(), HTML, NO_STORE);
    return await handleStatic(req, res, new URL('/admin.html', 'http://local'));
  }

  function adminState(req) {
    const list = Object.values(users)
      .map((u) => {
        const t = traffic(u);
        return {
          id: u.id,
          nickname: u.nickname,
          avatar: u.avatar,
          blocked: !!u.blocked,
          video: u.video || 'default',
          effective: videoLevel(u),
          anime365: !!u.anime365,
          shiki: !!u.token,
          lastSeen: u.lastSeen || 0,
          today: t.today || 0,
          month: t.monthBytes || 0,
          total: t.total || 0,
          sessions: Object.values(sessions).filter((s) => s.uid === u.id).length,
          allowed: allowedToEnter(u),
        };
      })
      .sort((a, b) => b.lastSeen - a.lastSeen);
    return {
      settings: {
        downloads: settings.downloads === true,
        appearance: appearance(settings.appearance),
        access: settings.access,
        allow: settings.allow,
        defaultVideo: settings.defaultVideo,
        dailyCapMB: settings.dailyCapMB,
      },
      requests: settings.requests || [],
      invites: [],
      accounts: Object.values(accounts)
        .map((a) => ({
          id: a.id,
          login: a.login,
          nickname: a.nickname,
          role: a.role,
          created: a.created,
          blocked: !!a.blocked,
          shikimori: a.shikimori ? { id: a.shikimori.id, nickname: a.shikimori.nickname } : null,
          anime365: !!a.anime365,
          claim: a.claim || null,
        }))
        .sort((a, b) => b.created - a.created),
      users: list,
      totals: { today: list.reduce((s, x) => s + x.today, 0), month: list.reduce((s, x) => s + x.month, 0) },
      app: app
        ? {
            client_id: app.client_id,
            name: app.name,
            fromEnv: !!app.fromEnv,
            scopes: app.scopes || ['user_rates'],
          }
        : null,
      redirectUri: redirectUri(req),
      shikiOrigin: SHIKI,
      tmdb: {
        configured: !!tmdbKey(),
        fromEnv: !!ENV_TMDB,
        hint: tmdbKey() ? tmdbKey().slice(0, 4) + '…' + tmdbKey().slice(-4) : '',
      },
      admin: {
        login: adminFromEnv() ? ENV_ADMIN_LOGIN : adminStore.login,
        fromEnv: adminFromEnv(),
        sessions: Object.keys(adminStore.sessions).length,
      },
    };
  }
  async function handleAdmin(req, res, url) {
    if (!currentAdmin(req)) return sendJson(res, 401, { error: 'Нужен вход администратора' });
    if (req.method === 'GET' && url.pathname === '/admin/metrics')
      return sendJson(res, 200, {
        ...metrics.snapshot(),
        storage: storage.stats(),
        cache: cache.stats(),
        art: Object.keys(artCache).length,
        og: ogBannerCache.size,
      });
    if (req.method === 'GET') return sendJson(res, 200, adminState(req));
    if (!sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
    const b = await readJsonBody(req);
    const p = url.pathname;
    const LEVELS = ['direct', 'fallback', 'proxy'];
    if (p === '/admin/settings') {
      if (typeof b.downloads === 'boolean') settings.downloads = b.downloads;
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
      const nick = String(b.nickname || '')
        .trim()
        .toLowerCase();
      if (!nick) return sendJson(res, 400, { error: 'Укажите ник' });
      if (b.remove) settings.allow = settings.allow.filter((x) => x !== nick);
      else if (!settings.allow.includes(nick)) settings.allow.push(nick);
      if (!b.remove && settings.requests)
        settings.requests = settings.requests.filter(
          (x) => String(x.nickname).toLowerCase() !== nick && x.id !== nick,
        );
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
        for (const [sid, s] of Object.entries(sessions))
          if (s.uid === key || (acc && s.uid === acc.id)) delete sessions[sid];
        revokeDevicesFor(key);
        if (acc) revokeDevicesFor(acc.id);
      }
      if (b.forget) {
        delete users[key];
        storage.removeOwner(key);
        if (acc) {
          delete accounts[key];
          saveAccounts();
        }
        for (const [sid, s] of Object.entries(sessions)) if (s.uid === key) delete sessions[sid];
        settings.allow = settings.allow.filter(
          (x) => x !== String(u ? u.nickname : '').toLowerCase() && x !== key,
        );
        saveSettings();
      }
      saveUsers();
      saveSessions();
      saveAccounts();
    } else if (p === '/admin/app') {
      if (app && app.fromEnv) return sendJson(res, 400, { error: 'Приложение задано переменными окружения' });
      const id = String(b.client_id || '').trim();
      const secret =
        String(b.client_secret || '').trim() || (app && app.client_id === id ? app.client_secret : '');
      if (!id || !secret) return sendJson(res, 400, { error: 'Нужны Client ID и Client Secret' });
      app = {
        client_id: id,
        client_secret: secret,
        name: String(b.app_name || 'Yoru').trim() || 'Yoru',
        scopes: b.messages ? ['user_rates', 'messages'] : ['user_rates'],
      };
      saveApp();
    } else if (p === '/admin/password') {
      if (adminFromEnv())
        return sendJson(res, 400, { error: 'Логин и пароль заданы переменными окружения — меняйте их там.' });
      const epoch = adminStore.epoch;
      if (!(await checkAdmin(adminStore.login, String(b.current || ''))))
        return sendJson(res, 400, { error: 'Текущий пароль неверный.' });
      const pw = String(b.password || '');
      if (pw.length < 10) return sendJson(res, 400, { error: 'Новый пароль — от 10 символов.' });
      const salt = crypto.randomBytes(16).toString('hex'),
        hash = await scrypt(pw, salt);
      if (epoch !== adminStore.epoch || !adminStore.sessions[req.adminSid])
        return send(res, 409, 'session changed');
      if (b.login) adminStore.login = String(b.login).trim().toLowerCase();
      Object.assign(adminStore, { salt, hash });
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
  const { artworkFor, tmdbCheck, episodeMetadata, handleEpisodeMetadata, handleArt } = require('./artwork')({
    artCache,
    saveArt,
    tmdbKey,
    metrics,
    cache,
    log,
    sendJson,
    ANILIST,
    KITSU,
    TMDB,
    TMDB_IMG,
    ARM,
    ANIMEAPI,
  });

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
  const ogExtraHosts = new Set(
    String(env.YORU_OG_IMG_HOSTS || '')
      .split(/[\s,]+/)
      .filter(Boolean)
      .map((h) => h.toLowerCase()),
  );
  const ogImageHostAllowed = (host) =>
    isShikiHost(host) || isArtHost(host) || ogExtraHosts.has(String(host).toLowerCase());
  const ogMeta = createMetaService({
    shikiFetch: async (target) => {
      const url = new URL(target);
      url.pathname = '/shiki/' + url.pathname.split('/api/').pop();
      const entry = await publicRest(url);
      return new Response(entry.text || null, { status: entry.status });
    },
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
  function ogBannerFor(id, episode) {
    return cache.once('ogBannerFor:' + JSON.stringify([id, episode]), () => renderBanner(id, episode));
  }
  async function renderBanner(id, episode) {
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
      const cards = await episodeMetadata({
        mal: id,
        premiere: Date.parse(meta.premiere || ''),
        from: n,
        count: n,
        cards: true,
      });
      const card = cards[n];
      if (card?.still) art = await ogMeta.fetchImage(card.still).catch(() => null);
      facts.episode = 'Серия ' + n + (card?.title ? ' · ' + card.title : '');
    }
    if (!art) art = await ogMeta.bannerArt(meta).catch(() => null);
    let buf = null;
    if (ogInflight < OG_MAX_INFLIGHT) {
      ogInflight++;
      try {
        buf = await ogBanner.render(facts, art, { fontFamily: ogFont });
      } catch (e) {
        log('warn', 'provider');
      } finally {
        ogInflight--;
      }
    }
    if (buf && buf.length) {
      if (ogBannerCache.size >= 32) ogBannerCache.delete(ogBannerCache.keys().next().value);
      ogBannerCache.set(key, { until: Date.now() + OG_BANNER_TTL, buf });
    }
    return buf;
  }

  // Подстановка head/OG в собранный index.html. Никаких секретов; данные escaped.
  async function serveAnimeHtml(req, res, id, episode) {
    let html;
    try {
      html = await readIndex();
    } catch {
      return send(res, 500, 'index not built');
    }
    let meta = null;
    try {
      meta = await Promise.race([
        ogMeta.metadata(id),
        new Promise((resolve) => setTimeout(resolve, 1500, null).unref()),
      ]);
    } catch {
      meta = null;
    }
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
    const injected =
      `<title>${esc(title)}</title>\n` +
      `<link rel="canonical" href="${esc(canonical)}">\n` +
      `<meta property="og:url" content="${esc(canonical)}">\n` +
      extra +
      '\n';
    // Callback-замена: injected — буквальный текст, даже если в названии есть $&, $1 и т.п.
    html = html.replace(/<\/head>/i, () => `${injected}</head>`);
    send(res, 200, html, 'text/html; charset=utf-8', {
      'Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
    });
  }

  // GET /anime/<id>/og.jpg — сгенерированный баннер или статический fallback.
  async function serveAnimeOgImage(req, res, id, episode) {
    let buf = null;
    try {
      buf = await ogBannerFor(id, episode);
    } catch {
      buf = null;
    }
    if (!buf || !buf.length) {
      // Явный fallback: статический брендовый баннер. Ошибка источника картинки
      // не мешает открытию и не ломает превью.
      let fallback;
      try {
        fallback = await fs.promises.readFile(path.join(BUILD_ROOT, 'brand', 'og-image.png'));
      } catch {
        try {
          fallback = await fs.promises.readFile(path.join(ROOT, 'brand', 'og-image.png'));
        } catch {
          fallback = null;
        }
      }
      if (!fallback) return send(res, 404, 'not found');
      return send(res, 200, fallback, 'image/png', {
        'Cache-Control': 'public, max-age=600',
        'X-Content-Type-Options': 'nosniff',
      });
    }
    send(res, 200, buf, 'image/jpeg', {
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
  }

  /* ------------------------------------------------------------- статика */
  // Для перехода по ссылке отдаём оболочку SPA с HTTP 404. Запросы данных
  // и ресурсов сохраняют свои форматы ответа.
  async function missingPage(req, res) {
    if (!req.headers.accept?.includes('text/html')) return send(res, 404, 'not found');
    return await handleStatic(req, res, new URL('/index.html', 'http://local'), 404);
  }

  const { serve: handleStatic, index: readIndex } = require('./assets')({
    ROOT,
    BUILD_ROOT,
    MIME,
    send,
    missingPage,
  });

  /* ------------------------------------------------------------- маршруты */
  /* ------------------------------------------------------------- гостевой доступ
   * Гость видит: главную, каталог, расписание, карточку аниме, публичное описание
   * серии, публичные картинки/арт и bootstrap. Всё, что раскрывает аккаунт,
   * провайдерские секреты, sync, личные данные и видео, гостю закрыто. */
  const serveDownloads = require('./downloads')(env.YORU_DOWNLOADS_DIR || path.join(__dirname, '..', 'downloads'), sendJson, redirect);
  function publicConfig() {
    return {
      downloads: settings.downloads === true,
      site: SITE,
      shiki: SHIKI,
      proxy: true,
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
      return [...url.searchParams].every(
        ([k, v]) =>
          (['limit', 'offset', 'seriesId', 'episodeId', 'myAnimeListId'].includes(k) && /^\d{1,8}$/.test(v)) ||
          (k === 'feed' && v === 'recent') ||
          (k === 'fields' && v === 'id,myAnimeListId,title,numberOfEpisodes'),
      );
    }
    if (p === '/' || p === '/index.html') return true;
    if (p === '/anime' || p.startsWith('/anime/')) return true;
    if (p === '/public.json') return true;
    if (p === '/art') return true;
    if (p === '/img') return true;
    if (p.startsWith('/shiki/')) {
      // публичные REST-маршруты Shikimori: календарь, жанры, studios, тайтл и связанное
      const rest = p.slice('/shiki/'.length);
      return (
        /^(calendar|genres|studios|animes|characters\/[1-9]\d{0,8}|animes\/\d+(?:\/(similar|related|franchise|roles|screenshots|videos))?)$/.test(
          rest,
        ) &&
        [...url.searchParams].every(
          ([k, v]) =>
            (['limit', 'page', 'search', 'order', 'kind', 'status', 'season', 'genre', 'score'].includes(k) ||
              (rest === 'animes' && k === 'genre_v2' && /^\d+(,\d+)*$/.test(v))) &&
            v.length <= 160,
        )
      );
    }
    if (p === '/shiki-gql') return false; // GraphQL публично не открываем гостю
    if (PUBLIC_ANIME365.test(p) && !PUBLIC_ANIME365_BLOCKED.test(p)) return true;
    return false;
  }

  async function serveGuest(req, res, url) {
    const p = url.pathname;
    if (p === '/' || p === '/index.html')
      return await handleStatic(req, res, new URL('/index.html', 'http://local'));
    const preview = OG_ROUTE.exec(p);
    if (preview) return await servePreview(req, res, preview);
    if (p === '/anime' || p.startsWith('/anime/')) return missingPage(req, res);
    if (p === '/art') return await handleArt(req, res, url);
    if (p === '/img') return await handleImg(req, res, url);
    if (p.startsWith('/api/') || p.startsWith('/shiki/')) {
      const target = p.startsWith('/shiki/') ? SHIKI + '/api/' + p.slice(7) + url.search : SITE + p + url.search;
      const cached = p.startsWith('/shiki/') ? await publicRest(url) : null;
      const metadata =
        cached ||
        (await cache.load('guest:' + target, 300000, async () => {
          const reply = await api365(target, { headers: { Accept: 'application/json', 'User-Agent': UA365 } });
          if (!reply.ok) return reply;
          const body = await reply.json();
          return Response.json(publicMetadata(body, p));
        }));
      const up = new Response(metadata.text || null, { status: metadata.status });
      if (!up.ok && /^\/shiki\/(?:animes|characters)\/\d+$/.test(p)) {
        return sendJson(res, up.status === 404 ? 404 : 502, {
          error: up.status === 404 ? 'Не найдено на Shikimori.' : 'Shikimori временно недоступен.',
        });
      }
      if (!up.ok) return sendJson(res, 200, p.startsWith('/api/') ? { data: null } : null);
      return sendJson(
        res,
        200,
        publicMetadata(await up.json(), p.startsWith('/shiki/') ? '/api/' + p.slice(7) : p),
      );
    }
    return send(res, 404, 'not found');
  }

  const { publicMetadata } = require('./metadata');

  async function route(req, res) {
    metrics.observe(req, res);
    if (!storage.ready()) return send(res, 503, 'unavailable');
    let url;
    try {
      url = new URL(req.url, 'http://local');
    } catch {
      return send(res, 400, 'invalid url');
    }
    const p = url.pathname;
    try {
      if (p === '/readyz') return send(res, 200, 'ready');
      if (p === '/healthz') return send(res, 200, 'ok');
      if (
        p.startsWith('/api/yoru/') ||
        p === '/reset' ||
        p === '/me/password' ||
        p.startsWith('/me/shikimori/') ||
        p === '/api/tv/activation/start' ||
        p === '/api/tv/pair/activate' ||
        p.startsWith('/admin/invites') ||
        p === '/admin/user/reset'
      )
        return sendJson(res, 410, { error: 'shikimori_oauth_required' });
      // ---- ТВ-привязка (публичные старт/опрос/страница + защищённые confirm/deny) ----
      if (
        p === '/api/tv/pair/start' ||
        p === '/api/tv/pair/status' ||
        p === '/api/tv/pair/peek' ||
        p === '/api/tv/pair/activate' ||
        p === '/tv/pair'
      )
        return await handleTvPair(req, res, url);
      // ---- вход Yoru, регистрация, сброс: публичные (политика проверяется сервером) ----

      // администрирование — свой вход, без аккаунта Shikimori
      if (p === '/admin_panel' || p.startsWith('/admin_panel/')) return await handleAdminPanel(req, res, url);
      if (p.startsWith('/admin/')) return await handleAdmin(req, res, url);
      if (p === '/admin.html') return send(res, 404, 'not found');
      if (p === '/api/mobile/oauth/exchange') return await handleMobileExchange(req, res);
      if (p === '/api/desktop/oauth/exchange') return await handleDesktopExchange(req, res);
      if (
        p === '/auth/mobile/shikimori' ||
        p === '/auth/desktop/shikimori' ||
        p === '/auth/shikimori/login' ||
        p === '/oauth/shikimori'
      )
        return await handleOAuth(req, res, url);
      // Статика без данных. Стили, скрипты, иконки и картинки сборки (Vite кладёт их с
      // content-hash в /assets/), SVG-спрайты и бренд-картинки — нужны и панели
      // администратора, и гостю; никаких аккаунтов/секретов/медиа здесь нет.
      if (
        /^\/(logo\.svg|favicon\.ico|yoru-icons\.svg|list-status-icons\.svg|title-info-icons\.svg|manifest\.webmanifest|sw\.js|offline\.html|brand\/[\w-]+\.png|assets\/[\w-]+\.(?:js|css|png|svg|ico|woff2?))$/.test(
          p,
        ) &&
        (req.method === 'GET' || req.method === 'HEAD')
      )
        return await handleStatic(req, res, url);
      // аватары в панели администратора
      if (p === '/img' && req.method === 'GET' && currentAdmin(req)) return await handleImg(req, res, url);
      req.user = req.headers.authorization ? deviceUser(req) : currentUser(req);
      if (!req.user && (p.startsWith('/me/') || p === '/api/sync')) req.user = await userFromBearer(req);
      if (!req.user && p === '/api/sync')
        return sendJson(res, 401, {
          error: req.bearerError || (req.headers.authorization ? 'Токен не принят' : 'Нужен вход в Yoru'),
          module: 'yoru-sync',
        });
      if (p === '/api/tv/device/revoke' && req.method === 'POST') {
        if (!req.deviceHash) return sendJson(res, 401, { error: 'Нужен токен устройства' });
        delete devices[req.deviceHash];
        saveDevices();
        return sendJson(res, 200, { ok: true });
      }
      // подтверждение/отказ конкретной заявки ТВ — нужен вход Yoru
      if (
        p === '/api/tv/activation/status' ||
        p === '/api/tv/activation/start' ||
        p === '/api/tv/pair/confirm' ||
        p === '/api/tv/pair/deny' ||
        p === '/api/tv/pair/revoke'
      )
        return await handleTvPair(req, res, url);
      if (p === '/login') {
        if (req.user) return redirect(res, '/');
        return send(res, 200, loginPage(url), HTML, NO_STORE);
      }
      if (p === '/logout') {
        if (req.method === 'GET' || req.method === 'HEAD') return redirect(res, '/login');
        if (req.method !== 'POST') return send(res, 405, 'method not allowed');
        if (!sameOriginWrite(req)) return sendJson(res, 403, { error: 'forbidden' });
        if (req.sid) {
          delete sessions[req.sid];
          saveSessions();
        }
        return redirect(res, '/login', { 'Set-Cookie': 'yoru_v3_s=; Path=/; Max-Age=0' });
      }
      // ---- гостевой доступ: публичный bootstrap и метаданные без аккаунта ----
      // Гостю доступен только фиксированный запрос справочника без пользовательских данных.
      if (p === '/genre-options' && (req.method === 'GET' || req.method === 'HEAD')) {
        const body = JSON.stringify({ query: '{ genres(entryType: Anime) { id name russian kind } }' });
        const result = await cache.load(
          'genres:' + SHIKI,
          require('./cache').ttl(new URL('/genres', 'http://local')),
          (background) => shikiFetch(SHIKI + '/api/graphql', { method: 'POST', body, background }),
        );
        const list = result.status === 200 ? JSON.parse(result.text).data?.genres : null;
        return sendJson(
          res,
          200,
          Array.isArray(list) ? list.map(({ id, name, russian, kind }) => ({ id, name, russian, kind })) : [],
        );
      }
      if (p === '/downloads' || p.startsWith('/downloads/'))
        return await serveDownloads(req, res, p, settings.downloads === true);
      if (p === '/api/bootstrap' && !req.user && req.method === 'GET') {
        return sendJson(res, 200, publicConfig());
      }
      if (p === '/public.json' && (req.method === 'GET' || req.method === 'HEAD')) {
        return sendJson(res, 200, publicConfig());
      }
      if (p === '/auth/shikimori/status') {
        if (!req.user)
          return sendJson(res, 200, {
            configured: !!app,
            loggedIn: false,
            expired: true,
            user: null,
            scope: '',
            origin: SHIKI,
          });
        return sendJson(res, 200, authObject(req.user));
      }
      // Публичный каталог/расписание/тайтл/серия: только разрешённые GET/HEAD
      if (!req.user && isGuestAllowed(req, url)) return await serveGuest(req, res, url);
      if (!req.user || !allowedToEnter(req.user)) {
        if (p === '/' || p === '/index.html') return redirect(res, '/login');
        if (
          ['GET', 'HEAD'].includes(req.method) &&
          req.headers.accept?.includes('text/html') &&
          !/^\/(?:api|shiki|shiki-gql|me|config\.json|admin|admin_panel|auth|oauth|fwd|episode-[\w-]+)(?:\/|$)/.test(
            p,
          )
        ) {
          return missingPage(req, res);
        }
        return sendJson(res, 401, { error: 'Нужен вход в Yoru' });
      }
      if (p === '/config.json' || (p === '/api/bootstrap' && req.method === 'GET')) {
        return sendJson(res, 200, {
          ...publicConfig(),
          guest: false,
          me: meObject(req.user),
          auth: authObject(req.user),
        });
      }
      if (p === '/me' || p.startsWith('/me/')) return await handleMe(req, res, url);
      if (p.startsWith('/shiki/')) return await handleShiki(req, res, url);
      if (p === '/shiki-gql' && req.method === 'POST') return await handleGql(req, res);
      if (p === '/api/sync') return await handleSync(req, res, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'method not allowed');
      if (p.startsWith('/api/')) return await handleApi365(req, res, url);
      if (p === '/img') return await handleImg(req, res, url);
      if (p === '/episode-subtitles')
        return await subtitles(req, res, url, {
          site: SITE,
          agent: UA365,
          token: anime365Token(req.user),
          send,
        });
      if (p === '/fwd') return await handleFwd(req, res, url);
      if (p === '/episode-titles' || p === '/episode-still' || p === '/episode-cards')
        return await handleEpisodeMetadata(res, url);
      if (p === '/art') return await handleArt(req, res, url);
      // Каноническая страница тайтла и её social-баннер доступны и вошедшим.
      const preview = OG_ROUTE.exec(p);
      if (preview && (req.method === 'GET' || req.method === 'HEAD')) return await servePreview(req, res, preview);
      if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/anime' || p.startsWith('/anime/')))
        return missingPage(req, res);
      return await handleStatic(req, res, url);
    } catch (e) {
      log('error', 'request', e.code || 'upstream_error');
      if (!res.headersSent)
        sendJson(res, e.code === 401 ? 401 : e.code === 500 ? 500 : 502, {
          error: e.code === 401 || e.code === 500 ? e.message : 'Нет связи с внешним сервисом',
        });
      else res.destroy();
    }
  }
  await storage.flush();
  if (setupCode) {
    await fs.promises.writeFile(setupFile, setupCode, { mode: 0o600, flag: 'wx' }).catch(async (e) => {
      if (e.code !== 'EEXIST') throw e;
      const saved = await fs.promises.readFile(setupFile, 'utf8');
      if (!/^[A-F0-9]{8}$/.test(saved)) throw Error('Invalid setup file');
      setupCode = saved;
    });
    log('info', 'setup-code.txt');
  }
  return { route, cache };
};
