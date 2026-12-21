'use strict';
/*
 * Yoru Account — серверные примитивы учётной записи, шифрованного хранилища
 * провайдерских секретов и одноразового ТВ-входа. Единственный вход
 * пользователя — Shikimori OAuth; ключ пользователя — стабильный
 * нормализованный Shikimori ID из whoami. Собственных паролей, приглашений,
 * сброса и привязки в Yoru больше нет.
 *
 * Модуль не знает про HTTP: server.js передаёт ему общий слой данных
 * (readJson/writeJson/saveLater) и вызывает экспортированные функции.
 * Все секреты (device-секреты, сессии) хранятся только как хеш.
 * Провайдерский секрет Anime365 шифруется AES-256-GCM.
 */

const crypto = require('crypto');

const DAY = 86400e3;

/* --------------------------------------------------------------- утилиты */
const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const randHex = (bytes = 16) => crypto.randomBytes(bytes).toString('hex');
function timingEq(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
// Человекочитаемый короткий код: без похожих символов (0/O, 1/I/L).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function userCode(len = 8) {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}
// Нормализация короткого кода: убираем разделители, верхний регистр.
const normalizeCode = (s) => String(s || '').replace(/[\s-]/g, '').toUpperCase();

/* -------------------------------------------------- идентичность Shikimori */
// Ключ пользователя — стабильный нормализованный Shikimori ID из whoami:
// положительное безопасное целое без пробелов, иначе пустая строка (не годен).
function normalizeShikimoriId(raw) {
  const s = String(raw ?? '').trim();
  return /^\d+$/.test(s) && Number.isSafeInteger(Number(s)) && Number(s) > 0 ? String(Number(s)) : '';
}
const isShikimoriId = (id) => normalizeShikimoriId(id) !== '' && String(id) === normalizeShikimoriId(id);

/* ------------------------------------- реестр переноса уже занятого dataKey */
// Старые входы жили по ключу Shikimori ID напрямую; нативные Yoru-аккаунты —
// по accountId ('a…'). После подтверждённого входа с тем же Shikimori ID
// прежние привязанные записи должны стать доступны по Shikimori ID без
// копирования файлов. Реестр фиксирует соответствие Shikimori ID → dataKey:
//   { [sid]: { dataKey, accountId, at } }
// Уникальность: один sid → один dataKey; конфликт оставляет данные на месте.
function sidDataKey(registry, sid) {
  const rec = registry && registry[String(sid)];
  return rec && rec.dataKey ? String(rec.dataKey) : null;
}
function recordSidData(registry, sid, { dataKey, accountId }) {
  registry[String(sid)] = { dataKey: String(dataKey), accountId: accountId ? String(accountId) : null, at: Date.now() };
  return registry[String(sid)];
}

/* ----------------------------------------------------- ограничение нагрузки */
// Ключ AES-256-GCM: из YORU_VAULT_KEY (base64, 32 байта) либо из файла
// vault.key в каталоге данных с правами 600. В логах и ответах ключ не появляется.
function loadVaultKey({ envKey, keyFile, fs }) {
  if (envKey) {
    let buf = Buffer.from(String(envKey).trim(), 'base64');
    if (buf.length >= 32) return buf.subarray(0, 32);
    // принимаем и hex
    buf = Buffer.from(String(envKey).trim(), 'hex');
    if (buf.length >= 32) return buf.subarray(0, 32);
    throw new Error('YORU_VAULT_KEY должен быть 32-байтным ключом в base64 или hex');
  }
  try {
    const raw = fs.readFileSync(keyFile, 'utf8').trim();
    const buf = Buffer.from(raw, 'base64');
    if (buf.length >= 32) return buf.subarray(0, 32);
  } catch { /* создадим ниже */ }
  const key = crypto.randomBytes(32);
  try {
    fs.writeFileSync(keyFile, key.toString('base64'), { mode: 0o600, flag:'wx' });
  } catch (e) {
    throw new Error('Не удалось сохранить ключ хранилища: ' + e.message);
  }
  return key;
}

function encryptSecret(key, plaintext) {
  if (plaintext == null || plaintext === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { v: 1, iv: iv.toString('base64'), tag: tag.toString('base64'), ct: enc.toString('base64') };
}

function decryptSecret(key, box) {
  if (!box || box.v !== 1) return '';
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(box.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(box.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(box.ct, 'base64')), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

/* ----------------------------------------------------- ограничение нагрузки */
// Скользящее окно: не больше max событий за windowMs для заданного ключа.
class RateLimiter {
  constructor({ max, windowMs, maxKeys = 5000 }) {
    this.max = max;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
    this.map = new Map();
  }
  // Возвращает true, если действие разрешено (и учитывает его).
  hit(key) {
    const now = Date.now();
    const arr = (this.map.get(key) || []).filter((t) => now - t < this.windowMs);
    if (arr.length >= this.max) { this.map.set(key, arr); return false; }
    arr.push(now);
    this.map.set(key, arr);
    if (this.map.size > this.maxKeys) this.map.delete(this.map.keys().next().value);
    return true;
  }
  // Осталось ли ещё попыток, без учёта.
  allow(key) {
    const now = Date.now();
    const arr = (this.map.get(key) || []).filter((t) => now - t < this.windowMs);
    return arr.length < this.max;
  }
  reset(key) { this.map.delete(key); }
}

/* ------------------------------------------------------------- ТВ-состояния */
// RFC 8628-подобный device flow. deviceCode — высокоэнтропийный секрет
// конкретного ТВ (в памяти, с TTL), userCode — публичный короткий код.
const TV_STATES = ['pending', 'approved', 'denied', 'expired', 'consumed'];
const TV_TTL = 10 * 60e3;        // срок заявки
const TV_INTERVAL = 5;           // секунды между опросами (RFC 8628 §3.5)
const TV_MAX_ATTEMPTS = 20;      // сколько раз можно сверить/подтвердить код
const TV_ACTIVATION_TTL = 2 * 60e3; // срок короткого кода активации (ручной ввод на пульте)
const TV_DEVICE_TTL = 90 * DAY;    // срок сессии устройства (проверяется при каждом использовании)

class TvPairings {
  constructor({ now = Date.now, maxEntries = 500 } = {}) {
    this.now = now;
    this.maxEntries = maxEntries;
    this.byDevice = new Map();   // deviceCode(hash) → заявка
    this.byUserCode = new Map(); // userCode → deviceCode(hash)
  }
  clean() {
    const now = this.now();
    for (const [k, p] of this.byDevice) {
      if (p.expires <= now && p.status !== 'consumed' && p.status !== 'denied') {
        p.status = 'expired';
        this.byUserCode.delete(p.userCode);
      }
      if (sinceExpired(p, now) > 60e3 || p.status === 'consumed' && now - p.consumedAt > 60e3) this.byDevice.delete(k);
    }
  }
  start({ name = 'Yoru TV', origin = '', model = '' } = {}) {
    this.clean();
    if (this.byDevice.size >= this.maxEntries) {
      this.byDevice.delete(this.byDevice.keys().next().value);
    }
    // Секрет устройства храним только как хеш; сам секрет вернётся клиенту.
    const deviceSecret = randomToken(32);
    const deviceCode = sha256(deviceSecret);
    let code;
    do { code = userCode(8); } while (this.byUserCode.has(code));
    const now = this.now();
    const cleanModel = modelLabel(model);
    const p = {
      deviceCode,
      userCode: code,
      name: String(name).slice(0, 80) || 'Yoru TV',
      origin: String(origin || '').slice(0, 200), // доверенный origin для QR/страницы
      model: cleanModel,          // необязательная модель; пусто у старых клиентов
      created: now,
      expires: now + TV_TTL,
      status: 'pending',
      attempts: 0,
      ownerAccountId: null,      // пред-привязка по коду активации (ручной ввод)
      approvedBy: null,          // accountId подтвердившего (cookie-сессия)
      deviceToken: null,         // выдаётся один раз при обмене
      consumedAt: 0,
    };
    this.byDevice.set(deviceCode, p);
    this.byUserCode.set(code, deviceCode);
    return { deviceSecret, userCode: code, expiresIn: Math.floor(TV_TTL / 1000), interval: TV_INTERVAL };
  }
  getBySecret(deviceSecret) {
    return this.byDevice.get(sha256(String(deviceSecret || ''))) || null;
  }
  getByUserCode(code) {
    const dc = this.byUserCode.get(normalizeCode(code));
    return dc ? this.byDevice.get(dc) || null : null;
  }
  // Публичный peek: только статус и срок. Ни кода устройства, ни имени, ни владельца.
  peek(code) {
    this.clean();
    const p = this.getByUserCode(code);
    if (!p) return null;
    if (p.expires <= this.now() && p.status !== 'consumed' && p.status !== 'denied') p.status = 'expired';
    return { status: p.status, expiresIn: Math.max(0, Math.floor((p.expires - this.now()) / 1000)) };
  }
  // Для защищённой страницы сверки: имя устройства и код (только вошедшему владельцу).
  pageView(code) {
    this.clean();
    const p = this.getByUserCode(code);
    if (!p) return null;
    if (p.expires <= this.now() && p.status !== 'consumed' && p.status !== 'denied') p.status = 'expired';
    return {
      userCode: p.userCode,
      status: p.status,
      deviceName: p.name,
      expiresIn: Math.max(0, Math.floor((p.expires - this.now()) / 1000)),
    };
  }
  // Ручной режим: ТВ связывает свой секрет с кодом активации, выданным аккаунтом.
  // Само по себе это не подтверждает вход — владелец ещё подтверждает конкретное ТВ.
  claimByActivation(deviceSecret, accountId) {
    this.clean();
    const p = this.getBySecret(deviceSecret);
    if (!p) return { error: 'expired' };
    if (p.status !== 'pending') return { error: p.status === 'consumed' ? 'consumed' : 'not_pending' };
    if (p.ownerAccountId && p.ownerAccountId !== accountId) return { error: 'owner_conflict' };
    p.ownerAccountId = accountId;
    return { ok: true, pair: this.pageView(p.userCode) };
  }
  // Подтверждение из cookie-сессии конкретного аккаунта. Если заявка пред-привязана
  // к аккаунту (ручной режим), подтвердить её может только он — без чужого/device-полномочия.
  approveByCode(code, accountId) {
    this.clean();
    const p = this.getByUserCode(code);
    if (!p) return { error: 'expired' };
    if (p.status === 'expired' || p.expires <= this.now()) { p.status = 'expired'; return { error: 'expired' }; }
    if (p.status === 'denied') return { error: 'denied' };
    if (p.status === 'consumed') return { error: 'consumed' };
    if (p.ownerAccountId && p.ownerAccountId !== accountId) return { error: 'not_owner' };
    if (p.attempts >= TV_MAX_ATTEMPTS) return { error: 'too_many' };
    p.attempts++;
    p.status = 'approved';
    p.approvedBy = accountId;
    p.ownerAccountId = p.ownerAccountId || accountId;
    return { ok: true, pair: this.pageView(p.userCode) };
  }
  denyByCode(code, accountId) {
    this.clean();
    const p = this.getByUserCode(code);
    if (!p) return { error: 'expired' };
    if (p.expires <= this.now() || p.status === 'expired') return { error: 'expired' };
    if (p.status === 'consumed') return { error: 'consumed' };
    if (p.ownerAccountId && p.ownerAccountId !== accountId) return { error: 'not_owner' };
    p.status = 'denied';
    p.approvedBy = p.approvedBy || accountId;
    p.ownerAccountId = p.ownerAccountId || accountId;
    return { ok: true, pair: this.pageView(p.userCode) };
  }
  // Обмен device-секрета на сессию. Атомарно: ровно один вызов погасит заявку.
  poll(deviceSecret) {
    this.clean();
    const p = this.getBySecret(deviceSecret);
    if (!p) return { status: 'expired' };
    if (p.expires <= this.now() && p.status !== 'consumed' && p.status !== 'denied') p.status = 'expired';
    if (p.status === 'pending') return { status: 'pending', interval: TV_INTERVAL, expiresIn: Math.max(0, Math.floor((p.expires - this.now()) / 1000)) };
    if (p.status === 'denied') return { status: 'denied' };
    if (p.status === 'expired') return { status: 'expired' };
    if (p.status === 'consumed') return { status: 'consumed' };
    if (p.status === 'approved') {
      // однократная выдача: помечаем consumed ДО любого await у вызывающего
      p.status = 'consumed';
      p.consumedAt = this.now();
      p.deviceToken = randomToken(32);
      return { status: 'approved', accountId: p.approvedBy, deviceToken: p.deviceToken, deviceName: p.name, deviceModel: p.model || '' };
    }
    return { status: p.status };
  }
  // Отзыв заявки: только владелец. Возвращает false, если нет/не владелец.
  revokeByUserCode(code, accountId) {
    this.clean();
    const p = this.getByUserCode(code);
    if (!p) return false;
    if (p.status === 'consumed' || p.status === 'expired' || p.expires <= this.now()) return false;
    if (accountId && p.ownerAccountId && p.ownerAccountId !== accountId) return false;
    this.byUserCode.delete(p.userCode);
    this.byDevice.delete(p.deviceCode);
    return true;
  }
}

function sinceExpired(p, now) {
  return p && p.expires < now ? now - p.expires : 0;
}


/* ------------------------------------------------------------- аккаунт */
// Внутренняя запись учётной записи (accounts.json), ключ — Shikimori ID.
// Публичное представление никогда не содержит провайдерских секретов.
function publicAccount(acc) {
  if (!acc) return null;
  const sid = normalizeShikimoriId(acc.id);
  return {
    id: String(acc.id),
    shikimori: sid,
    nickname: acc.nickname || '',
    role: acc.role || 'user',
    created: acc.created,
    blocked: !!acc.blocked,
    providers: {
      shikimori: !!sid,
      anime365: !!acc.anime365,
    },
  };
}

// App handoff codes carry no provider/session authority without the S256 proof.
// In-memory only: restart invalidates them; synchronous consume is atomic in this process.
const mobileDigest = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)
  && Buffer.from(v, 'base64url').toString('base64url') === v;
class OAuthGrantCodes {
  constructor({ now = Date.now, max = 2048 } = {}) {
    this.now = now; this.max = max; this.codes = new Map();
  }
  prune() { for (const [k,v] of this.codes) if (this.now() >= v.expires) this.codes.delete(k); }
  // meta (e.g. the source session sid) is held only in memory and never returned to callers
  // that only need the uid; it is exposed solely through redeem() for callers that must
  // recheck the originating session at redemption.
  issue(uid, challenge, state, meta) {
    this.prune();
    if (!isShikimoriId(uid) || !mobileDigest(challenge) || !mobileDigest(state) || this.codes.size >= this.max) return null;
    const code = randomToken();
    const rec = { uid, challenge, state, expires: this.now() + 60000 };
    if (meta && typeof meta === 'object') Object.assign(rec, meta);
    this.codes.set(sha256(code), rec);
    return code;
  }
  // Redeem while consuming: returns the full bound record (or null on any mismatch/expiry).
  redeem(code, verifier, state) {
    this.prune();
    if (!mobileDigest(code) || !mobileDigest(state) || typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) return null;
    const key = sha256(code), v = this.codes.get(key);
    const challenge = crypto.createHash('sha256').update(verifier, 'ascii').digest('base64url');
    if (!v || !timingEq(v.challenge, challenge) || !timingEq(v.state, state)) return null;
    this.codes.delete(key);
    return v;
  }
  consume(code, verifier, state) {
    const v = this.redeem(code, verifier, state);
    return v ? v.uid : null;
  }
}
// Mobile (native app) and Desktop (default browser handoff) keep separate grant stores so
// one client's codes can never be redeemed by the other. Behavior per store is identical.
class MobileOAuthCodes extends OAuthGrantCodes {}
class DesktopOAuthCodes extends OAuthGrantCodes {}

/* ------------------------------------------------- связанные устройства */
// Публичный идентификатор устройства — непрозрачный, стабильный и не
// раскрывающий ни хеш токена, ни sid сессии. Домен отделяет пространство
// идентификаторов устройств от любых других digest'ов сервера.
const DEVICE_ID_DOMAIN = 'yoru/device-id/v1';
function devicePublicId(secretMaterial) {
  return crypto.createHash('sha256').update(DEVICE_ID_DOMAIN + ':' + String(secretMaterial)).digest('hex');
}

// Modern Desktop OAuth-сессии отмечаются явным полем (desktop:true) на новых
// записях. Старые записи без поля определяются по серверному ua. Обычный
// браузер (любой ua) — самостоятельная запись списка устройств.
const DESKTOP_UA = 'Yoru Desktop';
const isDesktopSession = (s) => !!(s && (s.desktop === true || (s.desktop === undefined && s.ua === DESKTOP_UA)));

/* --------------------------------------- человекочитаемые подписи устройств */
// Публичные не-секретные подписи для списка устройств: название клиента и
// ОС/категория. Строятся ТОЛЬКО из уже сохранённого серверного ua и/или
// известного имени нативного клиента. Сырой UA, токены и IP никогда не
// возвращаются; при нехватке метаданных честно отдаём «Неизвестно» вместо
// выдуманной модели/версии. Значения ограничены по длине.
const UNKNOWN_CLIENT = 'Неизвестный клиент';
const UNKNOWN_DEVICE = 'Неизвестное устройство';

// osGuess по строке UA: возвращает { os, category } без выдуманных деталей.
function osFromUserAgent(ua) {
  const s = String(ua || '');
  if (/Windows NT|Windows Phone/i.test(s)) {
    return /Windows Phone/i.test(s) ? { os: 'Windows Phone', category: 'телефон' } : { os: 'Windows', category: 'компьютер' };
  }
  if (/Android/i.test(s)) {
    // Android без Mobile — обычно планшет; не утверждаем модель.
    return { os: 'Android', category: /Mobile/i.test(s) ? 'телефон' : 'планшет' };
  }
  if (/iPhone/i.test(s)) return { os: 'iOS', category: 'телефон' };
  if (/iPad/i.test(s)) return { os: 'iPadOS', category: 'планшет' };
  if (/iPod/i.test(s)) return { os: 'iOS', category: 'плеер' };
  if (/CrOS/i.test(s)) return { os: 'ChromeOS', category: 'компьютер' };
  if (/Mac OS X|Macintosh/i.test(s)) return { os: 'macOS', category: 'компьютер' };
  if (/Linux/i.test(s)) return { os: 'Linux', category: 'компьютер' };
  return null;
}

// clientName по строке UA: только консервативные, широко узнаваемые движки.
// Важно: старые сессии хранили UA обрезанным до 120 байт и теряли хвостовой
// бренд (Safari/…, Edg/…, SamsungBrowser). Поэтому «голый» Chrome/… без
// завершающего Safari/ — это, вероятно, усечённый Edge/Samsung/Chrome, и мы
// честно отдаём пустую строку (общий «Браузер»), а не врём про Chrome.
function clientFromUserAgent(ua) {
  const s = String(ua || '');
  if (!s.trim()) return '';
  if (/Yoru Desktop/i.test(s)) return DESKTOP_UA;
  if (/Edg(?:e|A|iOS)?\//i.test(s)) return 'Edge';
  if (/SamsungBrowser\//i.test(s)) return 'Samsung Internet';
  if (/OPR\/|Opera/i.test(s)) return 'Opera';
  if (/FxiOS/i.test(s) || /Firefox\//i.test(s)) return 'Firefox';
  if (/CriOS/i.test(s)) return 'Chrome';
  if (/Chrome\//i.test(s)) {
    // Полный Chrome UA оканчивается на Safari/537.36; без него — не гадаем.
    return /Safari\/\d/.test(s) ? 'Chrome' : '';
  }
  if (/Safari\//i.test(s) && /Version\//i.test(s)) return 'Safari';
  return '';
}

// Имя нативного клиента, если оно однозначно опознаётся (ТВ/mobile/Desktop).
function nativeClientFromName(name) {
  const n = String(name || '').toLowerCase();
  if (!n) return null;
  // Опознанные first-party клиенты дают честную категорию даже без UA/OS:
  // Desktop -> Компьютер, TV -> Телевизор, mobile ---> Android · мобильное устройство.
  if (n.includes('desktop') || n === 'yoru desktop') return { client: DESKTOP_UA, os: '', category: 'Компьютер' };
  if (n.includes('android') || n.includes('mobile') || n === 'yoru mobile') {
    return { client: 'Yoru Mobile', os: 'Android', category: 'мобильное устройство' };
  }
  if (n.includes('ios') || n.includes('iphone')) {
    return { client: 'Yoru Mobile', os: 'iOS', category: 'мобильное устройство' };
  }
  if (n === 'tv' || n.includes('television') || n.includes('телевизор') || n.includes('yoru tv')) {
    return { client: 'Yoru TV', os: '', category: 'Телевизор' };
  }
  return null;
}

// Дисплейные поля записи устройства. kind: 'device' | 'session'. Для сессий
// Desktop клиент известен точно; для прочих сессий — по сохранённому ua.
// model — необязательная модель устройства (только для опознанного Android-
// клиента, см. parseDeviceModel); display — необязательная подсказка категории.
function describeClient({ kind, ua, name, desktop, model, display } = {}) {
  let client = '', os = '', category = '';
  const native = nativeClientFromName(name);
  if (kind === 'session' && desktop) {
    client = DESKTOP_UA;
    category = 'Компьютер';
  } else {
    const fromUA = clientFromUserAgent(ua);
    client = fromUA || (native && native.client) || '';
    if (!client) client = UNKNOWN_CLIENT;
  }
  if (display && typeof display === 'object') {
    if (typeof display.os === 'string') os = display.os;
    if (typeof display.category === 'string') category = display.category;
  }
  if (!os) {
    const uaOs = osFromUserAgent(ua);
    if (uaOs) { os = uaOs.os; category = category || uaOs.category; }
  }
  if (!os && native) {
    if (native.os) { os = native.os; category = category || native.category; }
    else if (!category && native.category) category = native.category;
  }
  let device = os ? (category ? `${os} · ${category}` : os) : (category || UNKNOWN_DEVICE);
  // Модель показываем только для опознанного нативного Android-клиента; для
  // браузера, ТВ и старых записей модель не угадываем.
  const nativeAndroid = os === 'Android' && client === 'Yoru Mobile';
  const cleanModel = nativeAndroid ? modelLabel(model) : '';
  if (cleanModel) device = `${device} · ${cleanModel}`;
  // Ограничиваем длину; это уже человекочитаемые, не сырые данные.
  return { client: client.slice(0, 40), device: device.slice(0, 100) };
}

// Необязательная модель устройства из заголовка X-Yoru-Device-Model
// (percent-encoded UTF-8). Возвращает '' при отсутствии/мусоре. Ограничена
// длиной, управляющие символы вырезаны; серии/имена и сырой заголовок наружу
// не попадают. Это только отображаемая метка, не влияет на авторизацию.
function parseDeviceModel(raw) {
  if (typeof raw !== 'string' || raw.length > 768) return '';
  try { return modelLabel(decodeURIComponent(raw)); } catch { return ''; }
}

function modelLabel(model) {
  if (typeof model !== 'string') return '';
  const clean = model.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(clean).slice(0, 48).join('');
}

// Календарный месяц UTC (YYYY-MM) для метки времени в мс.
function utcMonth(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
// Список из count месяцев, заканчивающийся месяцем anchor, от старого к новому.
function monthRange(anchorMs, count = 12) {
  const d = new Date(anchorMs);
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    out.push(utcMonth(m.getTime()));
  }
  return out;
}

module.exports = {
  OAuthGrantCodes,
  MobileOAuthCodes,
  DesktopOAuthCodes,
  mobileDigest,
  DAY,
  randomToken,
  sha256,
  randHex,
  timingEq,
  userCode,
  normalizeCode,
  CODE_ALPHABET,
  normalizeShikimoriId,
  isShikimoriId,
  sidDataKey,
  recordSidData,
  loadVaultKey,
  encryptSecret,
  decryptSecret,
  RateLimiter,
  TV_STATES,
  TV_TTL,
  TV_INTERVAL,
  TV_MAX_ATTEMPTS,
  TV_ACTIVATION_TTL,
  TV_DEVICE_TTL,
  TvPairings,
  publicAccount,
  DEVICE_ID_DOMAIN,
  devicePublicId,
  DESKTOP_UA,
  isDesktopSession,
  UNKNOWN_CLIENT,
  UNKNOWN_DEVICE,
  clientFromUserAgent,
  osFromUserAgent,
  nativeClientFromName,
  describeClient,
  parseDeviceModel,
  utcMonth,
  monthRange,
};