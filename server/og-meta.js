'use strict';
// Публичные метаданные тайтла для social preview (Open Graph / Twitter Card).
// Метаданные — публичный Shikimori REST, арт — из общего выбора обложек сайта.
// Никаких пользовательских токенов, cookies и произвольных URL.
// Картинка берётся с заранее разрешённых CDN, ответ ре-валидируется по типу и
// размеру. Все сетевые сбои глушатся: карточка всё равно отдаёт данные в title и
// description, а баннер откатывается к статическому fallback.
const OG_CACHE_TTL = 10 * 60e3;   // 10 минут на метаданные
const ART_TTL = 6 * 60e3;          // свежий баннер/постер кешируем ненадолго

const KIND_LABEL = { tv: 'ТВ', movie: 'Фильм', ova: 'OVA', ona: 'ONA', special: 'Спешл', tv_special: 'ТВ-спешл', music: 'Клип', pv: 'Проморолик', cm: 'Реклама' };
const STUB = { g: 'G', pg: 'PG', pg_13: 'PG-13', r: 'R-17', r_plus: 'R+', rx: 'Rx' };

function createMetaService({ shikiFetch, shikiBase, artworkCandidates = async () => [], allowedImageHost, allowHttpHost = () => false, ttl = OG_CACHE_TTL } = {}) {
  const cache = new Map(); // mal -> { until, data }
  const artCache = new Map(); // mal -> { until, buf }

  // Публичный Shikimori REST: без пользователя, через общий троттлер.
  async function shikiJson(path) {
    const r = await shikiFetch(shikiBase + '/api/' + path);
    if (r.status === 404) return null;
    if (!r.ok) throw Error('Unavailable metadata');
    return r.json();
  }

  function normalize(a) {
    if (!a || !a.id) return null;
    const title = a.russian || a.name || 'Без названия';
    const episodes = Number(a.episodes) || 0;
    const aired = Number(a.episodes_aired ?? a.episodesAired) || 0;
    return {
      id: Number(a.id),
      title,
      name: a.name || '',
      english: Array.isArray(a.english) ? a.english[0] : (a.english || ''),
      japanese: Array.isArray(a.japanese) ? a.japanese[0] : (a.japanese || ''),
      score: parseFloat(a.score) || 0,
      kind: a.kind || '',
      status: a.status || '',
      episodes,
      aired,
      premiere: a.aired_on || a.airedOn?.date || null,
      description: stripHtml(a.description_html || a.descriptionHtml || a.description || ''),
      image: imageUrl(a),
    };
  }

  function imageUrl(a) {
    const raw = (a.image && (a.image.original || a.image.preview)) || (a.poster && (a.poster.originalUrl || a.poster.mainUrl));
    if (!raw) return '';
    // Относительный путь (/system/...) резолвим от проверенной базы Shikimori,
    // а не от Host запроса.
    try { return new URL(String(raw), shikiBase + '/').href; } catch { return ''; }
  }

  async function metadata(id) {
    const hit = cache.get(id);
    if (hit && Date.now() < hit.until) return hit.data;
    let data = null;
    try {
      const raw = await shikiJson(`animes/${id}`);
      data = normalize(raw);
    } catch { return null; }
    // Не кешируем отрицательный результат надолго: возможно, временный сбой upstream.
    cache.set(id, { until: Date.now() + (data ? ttl : 30e3), data });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return data;
  }

  // Проверка, что URL можно запрашивать: разрешённый протокол и хост.
  function urlAllowed(raw) {
    let u;
    try { u = new URL(raw); } catch { return null; }
    const protoOk = u.protocol === 'https:' || (u.protocol === 'http:' && allowHttpHost(u.hostname));
    if (!protoOk) return null;
    if (!allowedImageHost(u.hostname)) return null;
    return u;
  }

  // Загрузка картинки с жёсткими лимитами: фиксированный whitelist хостов,
  // https (кроме явно доверенных), лимит байтов, проверка типа, таймаут.
  // Редиректы НЕ следуем автоматически: каждый переход валидируется ДО запроса,
  // чтобы нельзя было уехать на закрытый адрес (ssrf), и число прыжков ограничено.
  async function fetchImage(url, { maxBytes = 6 * 1024 * 1024, timeout = 6000, maxRedirects = 3 } = {}) {
    let current = urlAllowed(url);
    if (!current) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      let r;
      for (let hop = 0; ; hop++) {
        r = await fetch(current.href, { headers: { Accept: 'image/*' }, redirect: 'manual', signal: ctrl.signal });
        if (r.status >= 300 && r.status < 400) {
          const loc = r.headers.get('location');
          try { await r.body?.cancel(); } catch { /* */ }
          if (!loc || hop >= maxRedirects) return null;
          let next;
          try { next = new URL(loc, current); } catch { return null; }
          current = urlAllowed(next.href); // валидируем ДО запроса
          if (!current) return null;
          continue;
        }
        break;
      }
      if (!r.ok) return null;
      const type = (r.headers.get('content-type') || '').toLowerCase();
      if (!type.startsWith('image/')) return null;
      const len = Number(r.headers.get('content-length')) || 0;
      if (len && len > maxBytes) return null;
      const chunks = [];
      let total = 0;
      const reader = r.body && r.body.getReader ? r.body.getReader() : null;
      if (!reader) {
        const buf = Buffer.from(await r.arrayBuffer());
        return buf.length <= maxBytes ? buf : null;
      }
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > maxBytes) { try { await reader.cancel(); } catch { /* */ } return null; }
        chunks.push(Buffer.from(value));
      }
      return Buffer.concat(chunks);
    } catch { return null; }
    finally { clearTimeout(timer); }
  }

  async function bannerArt(meta) {
    const key = 'art:' + meta.id;
    const hit = artCache.get(key);
    if (hit && Date.now() < hit.until) return hit.buf;
    const art = await artworkCandidates(meta.id).catch(() => []);
    const urls = new Set([...art, meta.image].filter(Boolean));
    for (const url of urls) {
      const buf = await fetchImage(url);
      if (buf && buf.length) {
        artCache.set(key, { until: Date.now() + ART_TTL, buf });
        let bytes = 0;
        for (const entry of artCache.values()) bytes += entry.buf.length;
        while (bytes > 16 * 1024 * 1024 || artCache.size > 64) {
          const first = artCache.keys().next().value;
          bytes -= artCache.get(first).buf.length;
          artCache.delete(first);
        }
        return buf;
      }
    }
    return null;
  }

  return { metadata, bannerArt, fetchImage, normalize, cache };
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// Описание для превью: одна-две строки, без разметки и «[→]».
function previewText(meta, limit = 240) {
  const base = (meta && meta.description ? meta.description : '').replace(/\s+/g, ' ').trim();
  if (!base) return `${meta ? meta.title : 'Тайтл'} — аниме на Yoru. Описание, оценка, типы и серии.`;
  return base.length > limit ? base.slice(0, limit - 1).replace(/[\s,;:.-]+$/, '') + '…' : base;
}

// Фактические данные для наложения на баннер. Никаких подмен: неизвестное — «?».
function bannerFacts(meta) {
  const kind = KIND_LABEL[meta.kind] || meta.kind || '';
  return {
    title: meta.title, name: meta.name, english: meta.english, japanese: meta.japanese,
    score: meta.score, aired: meta.aired, episodes: meta.episodes, status: meta.status, kind,
  };
}

module.exports = { createMetaService, stripHtml, previewText, bannerFacts, KIND_LABEL, STUB };