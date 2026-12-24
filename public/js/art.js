import { RecentMap, metadata } from './requests.js';
// Картинки: обложки (Shikimori или AniList), горизонтальные баннеры (AniList, Kitsu, TMDB) и логотипы названий (TMDB).
import { esc, hue, imgSrc, store, state } from './core.js';

// Источник баннеров: 'all' — AniList, потом Kitsu; 'tmdb' — как на AniScroll; 'anilist'; 'kitsu'; 'none'
export const BANNER_SOURCES = [
  ['all', 'AniList, при отсутствии — Kitsu', 'Арт с названием или без, как его загрузили на AniList'],
  ['tmdb', 'TMDB, как на AniScroll', 'Чистый кадр без надписей. Если на TMDB нет — AniList, потом Kitsu'],
  ['anilist', 'Только AniList', ''],
  ['kitsu', 'Только Kitsu', ''],
  ['none', 'Не загружать', 'Вместо баннера — размытая обложка'],
];
export const COVER_SOURCES = [
  ['shikimori', 'Shikimori', 'Постеры как на Shikimori'],
  ['anilist', 'AniList, как на AniScroll', 'Обложки с AniList: часто это свежие ключевые арты сезона. Если на AniList нет — Shikimori'],
];
const tmdbReady = () => !!(state.me && state.me.tmdb);
export const bannerSource = () => {
  const s = store.get('bannerSource', tmdbReady() ? 'tmdb' : 'all');
  return s === 'tmdb' && !tmdbReady() ? 'all' : s;
};
export const coverSource = () => store.get('coverSource', 'shikimori');

// MAL id → { b, c, l }; хранится и между заходами (сервер тоже кэширует)
const cacheKey = () => `art:${bannerSource()}:${coverSource()}`;
let art = new Map();
let artKey = '';
function ensureCache() {
  if (artKey === cacheKey()) return;
  artKey = cacheKey();
  art = new RecentMap(1500);
  try {
    const saved = JSON.parse(sessionStorage.getItem('yoru.' + artKey) || '[]');
    for (const [id, v] of saved) art.set(id, v);
  } catch { /* ignore */ }
}
let persistT = 0;
const persist = () => {
  clearTimeout(persistT);
  persistT = setTimeout(() => { try { sessionStorage.setItem('yoru.' + artKey, JSON.stringify([...art].slice(-1500))); } catch { /* ignore */ } }, 500);
};

let queue = new Set(), timer = 0, waiters = [];
export function loadArt(ids) {
  ensureCache();
  if (bannerSource() === 'none' && coverSource() === 'shikimori') return Promise.resolve();
  ids.map(Number).filter((id) => id && !art.has(id)).forEach((id) => queue.add(id));
  if (!queue.size) return Promise.resolve();
  return new Promise((resolve) => {
    waiters.push(resolve);
    clearTimeout(timer);
    timer = setTimeout(flush, 25);
  });
}
export const loadBanners = loadArt;

async function flush() {
  const ids = [...queue]; queue = new Set();
  const done = waiters; waiters = [];
  const key = artKey;
  for (let i = 0; i < ids.length; i += 50) {
    const part = ids.slice(i, i + 50);
    try {
      const r = await metadata(`/art?ids=${part.join(',')}&banner=${bannerSource()}&cover=${coverSource()}`, state.me?.id, {retry:false});
      if (!r.ok) continue;
      const j = JSON.parse(r.text);
      if (key !== artKey) break;
      part.forEach((id) => art.set(id, j[id] || {}));
    } catch { /* Сетевую ошибку не сохраняем как отсутствие обложки. */ }
  }
  persist();
  done.forEach((f) => f());
  // обложки, нарисованные до ответа, меняем на месте
  if (coverSource() === 'anilist') {
    for (const id of ids) {
      const c = coverOf(id);
      if (!c) continue;
      document.querySelectorAll(`img[data-cv="${id}"]`).forEach((img) => {
        const next = imgSrc(c);
        replaceArtwork(img, next);
      });
    }
  }
  for (const id of ids) {
    const banner = bannerOf(id);
    const poster = coverOf(id);
    document.querySelectorAll(`img[data-live-banner="${id}"]`).forEach((img) => {
      if (banner) {
        replaceArtwork(img, imgSrc(banner), () => img.classList.remove('poster-right'));
      } else if (poster && img.hasAttribute('data-use-poster')) {
        replaceArtwork(img, imgSrc(poster), () => img.classList.add('poster-right'));
      }
    });
  }
}

function replaceArtwork(img, next, ready) {
  if (img.src === new URL(next, document.baseURI).href) return;
  const previous = img.src;
  const pre = new Image();
  pre.src = next;
  pre.decode().then(() => {
    if (!img.isConnected || img.src !== previous || img.closest('.poster-hover-layer')) return;
    img.src = next;
    ready?.();
  }).catch(() => {});
}
export const bannerOf = (id) => { ensureCache(); return (art.get(+id) || {}).b || null; };
export const coverOf = (id) => { ensureCache(); return coverSource() === 'anilist' ? (art.get(+id) || {}).c || null : null; };

// Обложка-портрет из AniList для мобильного фона большого блока: нужна, когда у гостя нет
// собственного постера (REST Shikimori для гостя отдаёт карточку без картинок). Узкий
// отдельный кэш — не трогает общий art-кэш, coverSource и данные постеров десктопа.
async function extraArt(path) {
  const r = await metadata(path, state.me?.id, {retry:false});
  if (!r.ok) throw new Error('Artwork HTTP ' + r.status);
  return JSON.parse(r.text);
}
const heroCovers = new RecentMap(100);
export const heroCoverOf = (id) => heroCovers.get(+id) || null;
export async function loadHeroCovers(ids) {
  const need = [...new Set(ids.map(Number))].filter((id) => id && !heroCovers.has(id));
  for (let i = 0; i < need.length; i += 50) {
    const part = need.slice(i, i + 50);
    try {
      const j = await extraArt(`/art?ids=${part.join(',')}&banner=all&cover=anilist`);
      part.forEach((id) => heroCovers.set(id, (j[id] && j[id].c) || null));
    } catch { /* Повторим при следующем открытии. */ }
  }
}

// Логотип названия (TMDB) — для плеера и большого блока. null, если TMDB не настроен или логотипа нет.
const logos = new RecentMap(500);
export const logoCached = (id) => logos.get(+id);
// Логотипы для нескольких тайтлов одним запросом
export async function logosFor(ids) {
  if (!tmdbReady()) return;
  const need = [...new Set(ids.map(Number))].filter((id) => id && !logos.has(id));
  for (let i = 0; i < need.length; i += 40) {
    const part = need.slice(i, i + 40);
    try {
      const j = await extraArt(`/art?ids=${part.join(',')}&banner=none&logo=1`);
      part.forEach((id) => logos.set(id, (j[id] && j[id].l) || null));
    } catch { /* без логотипов */ }
  }
}
export async function logoOf(id) {
  if (!tmdbReady()) return null;
  id = +id;
  if (logos.has(id)) return logos.get(id);
  try {
    const j = await extraArt(`/art?ids=${id}&banner=none&logo=1`);
    logos.set(id, (j[id] && j[id].l) || null);
  } catch { return null; }
  return logos.get(id);
}

// Прозрачный src сохраняет место для отложенной обложки. Рамку рисует CSS.
const coverPlaceholder = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%221%22 height=%221%22/%3E';
export function posterArtwork(a, big = false) {
  const own = big ? (a.posterBig || a.poster) : (a.poster || a.posterBig);
  let url = own, pending;
  if (coverSource() === 'anilist' && a.id) {
    const c = coverOf(a.id);
    if (c) url = c;
    else if (!art.has(+a.id)) { pending = +a.id; loadArt([pending]); }
  }
  return { src: url ? imgSrc(url) : coverPlaceholder, pending };
}

export function posterHTML(a, big = false) {
  const { src, pending } = posterArtwork(a, big);
  return `<img src="${esc(src)}" alt="" loading="lazy" decoding="async" data-cover${pending ? ` data-cv="${pending}"` : ''}>`;
}
// Старые записи истории могут содержать только id. Дозапрашиваем постеры одной пачкой.
const missingPosters = new Set();
function queuePoster(id) {
  if (heroCovers.has(id)) return;
  missingPosters.add(id);
  if (posterTimer) return;
  posterTimer = setTimeout(async () => {
    posterTimer = 0;
    const ids = [...missingPosters].filter(key => !bannerOf(key) && !coverOf(key));
    missingPosters.clear();
    await loadHeroCovers(ids);
    for (const key of ids) {
      const poster = heroCoverOf(key);
      if (!poster || bannerOf(key)) continue;
      document.querySelectorAll(`img[data-missing-poster="${key}"]`).forEach(img => {
        replaceArtwork(img, imgSrc(poster), () => img.classList.add('poster-right'));
      });
    }
  }, 25);
}
let posterTimer = 0;

// Кадр серии, баннер, затем постер на размытой подложке.
export function bannerHTML(a, cls = 'bn', live = false, still = '', usePoster = true) {
  const b = bannerOf(a.id);
  const p = coverOf(a.id) || a.posterBig || a.poster;
  if (live || still) {
    const id = +a.id;
    const pending = live && !still && !b && id && !art.has(id);
    const poster = usePoster && (p || heroCoverOf(id));
    const missing = usePoster && !poster && !still && !b && id;
    if (pending) loadArt([id]).then(() => { if (missing) queuePoster(id); });
    else if (missing) queuePoster(id);
    const portrait = !still && !b && poster;
    const src = still || b || poster;
    const attrs = [
      pending && usePoster && 'data-use-poster',
      missing && `data-missing-poster="${id}"`,
      still && `data-still-for="${id}"`,
      pending && `data-live-banner="${id}"`,
      poster && (still || b) && `data-backup-poster="${esc(poster)}"`,
    ].filter(Boolean).join(' ');
    return `<img class="${cls}${portrait ? ' poster-right' : ''}" src="${esc(src ? imgSrc(src) : coverPlaceholder)}" alt="" loading="lazy" decoding="async" data-cover ${attrs}>`;
  }
  if (b) return `<img class="${cls}" src="${esc(imgSrc(b))}" alt="" loading="lazy" decoding="async">`;
  if (p) return `<img class="${cls} blur" src="${esc(imgSrc(p))}" alt="" loading="lazy" decoding="async">`;
  return `<div class="${cls} ph" style="--h:${hue(a.id)}"></div>`;
}

document.addEventListener('load', ({ target }) => {
  if (target instanceof HTMLImageElement && target.hasAttribute('data-cover') && target.src !== coverPlaceholder) {
    if (target.classList.contains('poster-right')) {
      target.parentElement?.style.setProperty('--wide-poster', 'url("' + target.src + '")');
    }
    target.dataset.artReady = '';
  }
}, true);

// При ошибке сохраняем img, чтобы AniList мог подставить обложку позднее.
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img.tagName !== 'IMG') return;
  if (img.dataset.stillFor) {
    img.outerHTML = bannerHTML({id:+img.dataset.stillFor, poster:img.dataset.backupPoster}, 'bn', true);
    return;
  }
  if (img.dataset.backupPoster) {
    const poster = img.dataset.backupPoster;
    delete img.dataset.backupPoster;
    img.classList.add('poster-right');
    img.src = imgSrc(poster);
    return;
  }
  if (img.hasAttribute('data-cover')) {
    if (img.src !== coverPlaceholder) {
      delete img.dataset.artReady;
      img.classList.remove('blur');
      img.src = coverPlaceholder;
    }
  } else if (img.classList.contains('bn') || img.classList.contains('hero-bn')) {
    img.style.visibility = 'hidden';
  }
}, true);
