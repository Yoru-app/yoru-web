import { DISCOVERY_ROWS, HOME_ROWS, ROW_MODES } from '../home-options.js';
export { HOME_ROWS, ROW_MODES };
// Главная: хиро (онгоинги / новые серии из списка / досмотреть) и ряды, которые включаются в настройках.
import { gsap } from 'gsap';
import { $, $$, esc, hue, store, state, view, untilText, ICON, toast, relTime, parseDate, imgSrc } from '../core.js';
import { cardDescriptions, listAnimes, getAnime, loadRates, rates, loggedIn, canEdit, hydratePosters, recommendations, KIND, saveRate, rateOf, listLabel, getAnimesByIds } from '../shiki.js';
import { loadBanners, bannerOf, posterHTML, posterArtwork, heroCoverOf, loadHeroCovers, logosFor, logoCached } from '../art.js';
import { freshTranslations, lib, seriesByMal, sortEpisodes, epLabel, epNum } from '../api365.js';
import { isWatchedProgress, planContinue } from '../progress-target.js';
import { FITS, ALIGNS, watchFit, pendingAttr, bannerLook } from '../fitart.js';
import { animeCard, wideCard, section, row, statusLine, loadEpisodeStills } from '../components.js';
import { animeFacts, nextEpisodeFact } from '../anime-facts.js';
import { mountRowArrows } from '../hscroll.js';
import { animateMotion, reducedMotion } from '../interface-motion.js';
import { fullMotion } from '../motion-prefs.js';

const RECENT_RELEASE_DAYS = 90;


// Куда ведёт карточка «Продолжить просмотр» и что на ней написано.
// Важно: цель считаем по реальному списку серий (seriesByMal), а не по href.
//   partial — открываем ту же серию с сохранённой позицией;
//   next — ближайшая реально доступная недосмотренная серия (пропуск просмотренных);
//   finished — released-тайтл досмотрен до конца → карточку убираем.
export async function resolveContinueEntry(entry, progress = lib.progress()) {
  const p = progress[entry.eid];
  const pct = p && p.d ? Math.min(100, Math.round(p.t / p.d * 100)) : 0;
  // Свежая частичная серия приоритетнее: продолжаем её, позицию не теряем.
  if (p && !isWatchedProgress(p)) return { action: 'resume', eid: entry.eid, label: entry.ep, pct };
  if (!entry.n) return { action: 'resume', eid: entry.eid, label: entry.ep, pct };

  let episodes = null;
  try {
    const s = await seriesByMal(entry.aid);
    if (s) episodes = sortEpisodes(s.episodes).map((e) => ({ id: e.id, n: epNum(e), label: epLabel(e) }));
  } catch { /* офлайн — оставим текущую серию */ }
  if (!episodes || !episodes.length) return { action: 'resume', eid: entry.eid, label: entry.ep, pct };

  // Полный список Anime365 уже определяет доступность следующего видео.
  const plan = planContinue({ currentEid: entry.eid, episodes, progress, availableOnly:true });
  if (plan.action === 'finished') return { action: 'finished' };
  if (plan.action === 'next') {
    const ep = episodes.find((e) => e.id === plan.eid);
    return { action: 'next', eid: plan.eid, n: ep?.n, label: ep ? ep.label : entry.ep, pct: 0 };
  }
  return { action: 'resume', eid: entry.eid, label: entry.ep, pct };
}

// Карточки ряда «Продолжить»: резолвим цели и отбрасываем досмотренные до конца.
async function continueCards(limit) {
  const progress = lib.progress();
  const entries = lib.continueHistory(progress);
  const resolved = await Promise.all(entries.slice(0, limit).map(async (entry) => ({ entry, plan: await resolveContinueEntry(entry, progress).catch(() => ({ action: 'resume', eid: entry.eid, label: entry.ep, pct: 0 })) })));
  return resolved.filter(({ plan }) => plan.action !== 'finished');
}


export const HERO_SOURCES = [
  ['ongoing', 'Сейчас на экранах', 'Популярные онгоинги сезона с Shikimori'],
  ['continue', 'Продолжить просмотр', 'Последние тайтлы из вашей истории просмотра'],
  ['newEps', 'Новые серии в моём списке', 'Непросмотренные серии из «Смотрю». Нужен Shikimori'],
  ['recs', 'Рекомендации для вас', 'Рекомендации по вашему списку. Нужен Shikimori'],
  ['fresh', 'Свежие переводы на Anime365', 'Последние добавленные переводы и серии'],
  ['anons', 'Скоро выйдут', 'Популярные анонсы с Shikimori'],
  ...DISCOVERY_ROWS.map(([key, title, , recent]) => [key, title, recent
    ? `Релизы за последние ${RECENT_RELEASE_DAYS} дней, которых нет в вашем списке`
    : 'Вышедшие тайтлы с высоким рейтингом, которых нет в вашем списке']),
];
// Какой ряд повторяет большой блок: при таком источнике хиро ряд не показываем
export const HERO_DUP = Object.fromEntries(HERO_SOURCES.map(([key]) => [key, key]));
export function homePrefs() {
  const p = store.get('home', {});
  const keys = HOME_ROWS.map(([key]) => key);
  const savedOrder = Array.isArray(p.order) ? p.order : [];
  const order = [...new Set([...savedOrder.filter((key) => keys.includes(key)), ...keys])];
  const rows = {}; HOME_ROWS.forEach(([k]) => { rows[k] = !(p.rows && p.rows[k] === false); });
  const hero = HERO_SOURCES.some(([key]) => key === p.hero) ? p.hero : 'ongoing';
  return { hero, heroOn: p.heroOn !== false, metaOnHover: p.metaOnHover === true, titlesOnPoster: p.titlesOnPoster === true, rows, order };
}
export const orderedHomeRows = (prefs) => prefs.order.map((key) => HOME_ROWS.find(([id]) => id === key));
export function moveHomeRow(key, direction) {
  const order = homePrefs().order;
  const index = order.indexOf(key);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= order.length) return;
  [order[index], order[next]] = [order[next], order[index]];
  store.set('home', { ...store.get('home', {}), order });
}
// Какой ряд дублирует большой блок (если блок включён)
export const dupRow = (prefs) => (prefs.heroOn ? HERO_DUP[prefs.hero] : null);
// Как показывать ряды: прокрутка вбок / по ширине экрана со страницей ряда / по ширине с кнопкой «Развернуть»

export const rowMode = () => { const m = store.get('rowsMode', 'scroll'); return ROW_MODES.some(([k]) => k === m) ? m : 'scroll'; };
const ARROW = '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#chevron-right"/></svg>';
const CHEV_D = '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#chevron-down"/></svg>';
// Лишние карточки не должны получать фокус или попадать в слой увеличения.
function syncRow(row) {
  const section = row.closest('.section');
  if (!section) return;
  const cols = getComputedStyle(row).gridTemplateColumns.split(' ').filter(Boolean).length;
  const button = $('.row-expand', section);
  if (button) button.hidden = row.children.length <= cols;
  const expanded = section.classList.contains('is-open');
  Array.from(row.children).forEach((card, index) => {
    const hidden = !expanded && index >= cols;
    if (card.hidden !== hidden) card.hidden = hidden;
  });
  row.classList.add('row-sized');
}

export function setRowVisible(k, on) {
  const p = store.get('home', {});
  p.rows = { ...(p.rows || {}), [k]: on };
  store.set('home', p);
}
const EYE_OFF = '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#eye-off"/></svg>';

const alive = () => (window.yoruRoute && window.yoruRoute().name === 'home');

/* ---------- вид большого блока: растянуть или размыть края, логотип вместо названия ---------- */
export const HERO_FITS = FITS;
export const HERO_ALIGNS = ALIGNS;
export const heroLook = () => ({
  ...bannerLook(),
  logo: !!store.get('heroLogo', true) && !!(state.me && state.me.tmdb),
});
let unwatchHero = () => {};
function layoutHero() {
  unwatchHero();
  if (isMobileHero()) return;
  const cleanups = $$('#hero .hero-media:not(.hero-media-outgoing)').map(media =>
    watchFit(media, media.querySelector('img.hero-bn:not(.blur)'), heroLook));
  unwatchHero = () => cleanups.forEach(stop => stop());
}

/* ---------- данные ---------- */
// «Новые серии» — только у выходящих тайтлов: у вышедших всё давно доступно
const hasNew = (r) => r.anime.status === 'ongoing' && r.anime.aired > r.episodes;
const newText = (r) => (r.anime.aired - r.episodes === 1 ? `Вышла ${r.anime.aired}-я серия` : `Новых серий: ${r.anime.aired - r.episodes}, последняя ${r.anime.aired}-я`);
async function watchingWithNew() {
  await loadRates();
  const list = (rates.list || []).filter((r) => r.status === 'watching' || r.status === 'rewatching');
  await hydratePosters(list);
  return list;
}

async function heroItems(source) {
  const items = await heroSourceItems(source);
  if (items.length || source === 'ongoing') { items.src = source; return items; }
  const fallback = await heroSourceItems('ongoing');
  fallback.src = 'ongoing';
  return fallback;
}

async function heroSourceItems(source) {
  const item = (anime, kicker, options = {}) => {
    const rate = rateOf(anime.id);
    return {
      anime, kicker,
      href: `#cont-${anime.id}-${rate ? rate.episodes : 0}`,
      cta: rate && rate.episodes ? `Продолжить с ${rate.episodes + 1}-й серии` : 'Смотреть',
      ...options,
    };
  };
  const discovery = DISCOVERY_ROWS.find(([key]) => key === source);
  if (discovery) {
    const [, title, kind, recent] = discovery;
    return (await discoveryAnimes(kind, 8, recent)).map((anime) => item(anime, title));
  }
  if (source === 'continue') {
    const list = await continueCards(8);
    const animes = await getAnimesByIds(list.map(({ entry }) => entry.aid));
    const byId = new Map(animes.map((anime) => [anime.id, anime]));
    return list.map(({ entry, plan }) => item(byId.get(entry.aid) || entry.anime,
      `Продолжить просмотр · ${plan.label || entry.ep || 'Начатая серия'}`,
      { href: `#watch-${entry.aid}-${plan.eid}`, cta: 'Продолжить просмотр' }));
  }
  if (source === 'newEps' && (loggedIn() || store.get('shikiNick', ''))) {
    const list = await watchingWithNew().catch(() => []);
    const pick = list.filter(hasNew).sort((a, b) => (parseDate(b.anime.next) || 0) - (parseDate(a.anime.next) || 0) || String(b.updated).localeCompare(String(a.updated)));
    return pick.slice(0, 8).map((r) => ({
      anime: r.anime,
      usePoster: false, kicker: newText(r),
      href: `#cont-${r.anime.id}-${r.episodes}`,
      cta: `Смотреть ${r.episodes + 1}-ю серию`,
    }));
  }
  if (source === 'newEps') return [];
  if (source === 'recs') {
    if (!loggedIn() && !store.get('shikiNick', '')) return [];
    const list = await recommendations();
    return list.slice(0, 8).map((entry) => item(entry.anime,
      entry.because[0] ? `Похоже на «${entry.because[0]}»` : 'Рекомендации для вас'));
  }
  if (source === 'fresh') {
    const translations = await freshTranslations();
    const animes = await getAnimesByIds(translations.map((entry) => entry.mal));
    const byId = new Map(animes.map((anime) => [anime.id, anime]));
    const used = new Set();
    return translations.filter((entry) => {
      if (!byId.has(+entry.mal) || used.has(+entry.mal)) return false;
      used.add(+entry.mal);
      return true;
    }).slice(0, 8).map((entry) => item(byId.get(+entry.mal),
      ['Свежий перевод', entry.tr.authorsSummary].filter(Boolean).join(' · '),
      { href: entry.tr.episodeId ? `#watch-${entry.mal}-${entry.tr.episodeId}` : `#anime-${entry.mal}`, tr: entry.tr.id }));
  }
  const list = await listAnimes({ status: source === 'anons' ? 'anons' : 'ongoing', order: 'popularity', limit: 8 });
  return list.map((anime) => source === 'anons'
    ? item(anime, 'Скоро выйдут', { href: `#anime-${anime.id}`, cta: 'Подробнее' })
    : item(anime, 'Сейчас на экранах'));
}

/* ---------- хиро ---------- */
const heroMobile = matchMedia('(max-width:760px)');
const isMobileHero = () => heroMobile.matches;
// Название целиком: уменьшаем шрифт, пока текст не влезет в отведённую высоту блока
function heroTitle(a) {
  const logo = heroLook().logo ? logoCached(a.id) : null;
  if (!logo) return `<h1 class="hero-title"><span>${esc(a.title)}</span></h1>`;
  return `<h1 class="hero-title is-logo"><img class="hero-logo" src="${esc(imgSrc(logo))}" alt=""><span class="hero-name">${esc(a.title)}</span></h1>`;
}
function heroKickerHTML(kicker, a) {
  const next = kicker === 'Сейчас на экранах' ? nextEpisodeFact(a) : null;
  const label = `<span class="hero-kicker-label">${esc(kicker)}${next ? '.' : ''}</span>`;
  if (!next) return label;
  return `${label}<span class="hero-kicker-next">
    <svg viewBox="0 0 24 24" aria-hidden="true"><use href="/title-info-icons.svg#next"/></svg>
    ${next.episode}-я серия: ${esc(next.schedule)}
  </span>`;
}
function heroMetaHTML(a) {
  const english = a.name || a.english || '';
  const facts = animeFacts(a, { yearOnly: true });
  const byKey = new Map(facts.map((fact) => [fact.key, fact]));
  const values = ['kind', 'year', 'score'].map((key) => byKey.get(key)).filter(Boolean);
  const parts = [];
  if (english) parts.push(`<span class="hero-meta-title" title="${esc(english)}">${esc(english)}</span>`);
  for (const fact of values) {
    parts.push(`<span class="hero-meta-item hero-meta-${fact.key} ${fact.iconTone || ''} ${fact.tone || ''}" title="${esc(fact.label)}">
        <svg class="hero-meta-icon" viewBox="0 0 24 24" aria-hidden="true"><use href="${fact.icon}"/></svg>
        <span class="sr">${esc(fact.label)}: </span>${esc(fact.value)}
      </span>`);
  }
  return parts.join('');
}
function fitTitle(el) {
  if (!el || el.classList.contains('is-logo')) return;
  el.style.fontSize = '';
  const inner = el.firstElementChild || el;
  let size = parseFloat(getComputedStyle(el).fontSize);
  const min = innerWidth < 760 ? 22 : 26;
  for (let guard = 0; guard < 40 && inner.scrollHeight > el.clientHeight + 1 && size > min; guard++) {
    size -= 2;
    el.style.fontSize = size + 'px';
  }
}
let fitT = 0;
addEventListener('resize', () => {
  clearTimeout(fitT);
  fitT = setTimeout(() => {
    document.querySelectorAll('#hero .hero-title').forEach(fitTitle);
  }, 120);
});
let heroList = [];
let heroIndex = -1;
const heroSlides = new WeakMap();

// Фон большого блока. Десктоп: баннер (без него — размытый постер). Мобильный: сам постер,
// без баннера — постер размыт, и только если постера нет вовсе — баннер.
function heroMediaHTML(a, b) {
  const poster = a.posterBig || a.poster;
  if (isMobileHero()) {
    if (poster) { const { src } = posterArtwork(a, true); return `<img class="hero-bn hero-bn-mobile" src="${esc(src)}" alt="">`; }
    // Своего постера нет (гостевой REST Shikimori без картинок) — портретная обложка AniList.
    const cover = heroCoverOf(a.id);
    if (cover) return `<img class="hero-bn hero-bn-mobile" src="${esc(imgSrc(cover))}" alt="">`;
    // Запасной вариант — баннер, и только потом пусто.
    if (b) return `<img class="hero-bn" src="/img?u=${encodeURIComponent(b)}" alt="">`;
    return '';
  }
  if (b) return `<img class="hero-bn${pendingAttr(heroLook())}" src="/img?u=${encodeURIComponent(b)}" alt="">`;
  if (poster) return `<img class="hero-bn blur" src="/img?u=${encodeURIComponent(poster)}" alt="">`;
  return '';
}

function heroDot({ anime }, index, current) {
  return `<button class="hero-dot" type="button" aria-current="${current}" data-hero="${index}" tabindex="${current ? 0 : -1}"
    aria-label="${esc(anime.title)}" title="${esc(anime.title)}"></button>`;
}

function heroBanners(current) {
  return '<div class="hero-track">' + heroList.map(({ anime }, index) => {
    const banner = bannerOf(anime.id);
    const src = banner ? imgSrc(banner) : anime.posterBig || anime.poster ? posterArtwork(anime, true).src : '';
    return `<button class="hero-thumb" type="button" aria-current="${index === current}" data-hero="${index}"
      tabindex="${index === current ? 0 : -1}" title="${esc(anime.title)}">
      ${src ? `<img alt="" src="${esc(src)}" loading="lazy">` : ''}
      <span>${esc(anime.title)}</span></button>`;
  }).join('') + '</div>';
}

function bindHeroSwipe(el) {
  if (!el) return () => {};
  let origin, drag, timer;
  function reset() {
    clearTimeout(timer);
    origin = null;
    if (!drag) return;
    for (const node of drag.current) node.style.removeProperty('translate');
    for (const node of drag.neighbor) node.remove();
    el.classList.remove('hero-dragging','hero-settling');
    drag = null;
  }
  function finish() {
    const next = drag?.target;
    const valid = drag?.current[0].parentNode === el && isMobileHero();
    reset();
    if (valid && next != null) {
      drawHero(next, true);
      el.querySelectorAll('.hero-media img,.hero-inner,.hero-logo').forEach(n => n.style.animation = 'none');
    }
  }
  function begin(event) {
    if (drag && !origin) finish();
    reset();
    if (isMobileHero() && heroList.length > 1 && event.touches.length === 1 &&
        !event.target.closest('.hero-actions,.hero-pagination')) origin = event.touches[0];
  }
  function position(dx) {
    for (const node of drag.current) node.style.translate = dx + 'px';
    for (const node of drag.neighbor) node.style.translate = (dx + drag.step * drag.width) + 'px';
  }
  function move(event) {
    if (!origin) return;
    const finger = event.touches[0];
    const dx = finger.clientX - origin.clientX, dy = finger.clientY - origin.clientY;
    if (!drag && Math.max(Math.abs(dx),Math.abs(dy)) < 6) return;
    if (!drag && Math.abs(dx) < 1.2 * Math.abs(dy)) return reset();
    const step = dx < 0 ? 1 : -1;
    if (drag?.step !== step) {
      drag?.neighbor.forEach(n => n.remove());
      const media = $('.hero-media',el), inner = $('.hero-inner',el);
      if (!media || !inner || !isMobileHero() || heroSlides.has(el)) return reset();
      const index = (heroIndex + step + heroList.length) % heroList.length;
      const template = document.createElement('template');
      template.innerHTML = slideHTML(heroList[index], true);
      const neighbor = [...template.content.children];
      for (const node of neighbor) {
        node.inert = true;
        node.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
      }
      Object.assign(neighbor[1].style, { position:'absolute', left:inner.offsetLeft+'px',
        top:inner.offsetTop+'px', width:inner.offsetWidth+'px', height:inner.offsetHeight+'px', margin:'0' });
      drag = { current:[media,inner], neighbor, index, step, width:el.clientWidth };
      el.classList.add('hero-dragging');
      el.append(...neighbor);
      fitTitle($('.hero-title',neighbor[1]));
    }
    drag.dx = Math.max(-drag.width,Math.min(drag.width,dx));
    position(drag.dx);
  }
  function end(event) {
    if (!origin) return;
    origin = null;
    if (!drag) return;
    if (event.type === 'touchend' && Math.abs(drag.dx) >= Math.min(60,drag.width*.15)) drag.target = drag.index;
    if (!fullMotion()) return finish();
    el.classList.add('hero-settling');
    position(drag.target == null ? 0 : -drag.step * drag.width);
    timer = setTimeout(finish, 225);
  }
  const events = { touchstart:begin, touchmove:move, touchend:end, touchcancel:end };
  for (const [type, handler] of Object.entries(events)) el.addEventListener(type, handler, { passive:true });
  return () => {
    reset();
    for (const [type, handler] of Object.entries(events)) el.removeEventListener(type, handler);
  };
}

function bindPagination(el) {
  const bar = $('.hero-pagination', el);
  if (!bar) return;
  bar.onclick = (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const next = button.dataset.step
      ? (heroIndex + Number(button.dataset.step) + heroList.length) % heroList.length
      : Number(button.dataset.hero);
    if (next !== heroIndex) drawHero(next, false, Number(button.dataset.step));
  };
  bar.onkeydown = (event) => {
    const count = heroList.length;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const index = Number(event.target.dataset.hero ?? heroIndex);
    const next = { ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count,
      Home: 0, End: count - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    bar.querySelector(`[data-hero="${next}"]`).focus({ preventScroll: true });
    if (next !== heroIndex) drawHero(next, false, { ArrowLeft: -1, ArrowRight: 1 }[event.key]);
  };
}

function frameHero(el) {
  const stage = document.createElement('div');
  stage.className = 'hero-stage';
  const belt = document.createElement('div');
  belt.className = 'hero-belt';
  el.prepend(belt);
  belt.append(stage);
  stage.append($('.hero-media', el), $('.hero-inner', el));
  if (heroList.length < 2) return;
  for (const step of [-1, 1]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hero-neighbor ' + (step < 0 ? 'prev' : 'next');
    button.onclick = () => drawHero((heroIndex + step + heroList.length) % heroList.length, false, step);
    belt.append(button);
  }
}

function heroCopy({ anime: a, kicker, details }, active = false) {
  return `
        <p class="hero-kicker">${heroKickerHTML(kicker, details || a)}</p>
        ${heroTitle(a)}
        <p class="hero-meta-line"${active ? ' id="heroMeta"' : ''}>${heroMetaHTML(details || a)}</p>
        <p class="hero-desc"${active ? ' id="heroDesc"' : ''}>${esc(details?.description || a.description || '')}</p>
  `;
}

// Visual labels only: the neighbour itself is the sole focusable button.
function previewActions({ anime, cta }) {
  const rate = rateOf(anime.id);
  const list = rate ? esc(listLabel(rate.status)) : canEdit() ? ICON.plus + 'Запланировать' : '';
  return `<div class="hero-actions">
    <span class="btn primary hero-play">${ICON.play}<span class="hero-play-text">${esc(cta)}</span></span>
    <span class="btn ghost">Подробнее</span>
    ${loggedIn() && list ? `<span class="btn ghost">${list}</span>` : ''}
  </div>`;
}

function updateNeighbors(el, index) {
  for (const button of el.querySelectorAll('.hero-neighbor')) {
    const step = button.classList.contains('prev') ? -1 : 1;
    const entry = heroList[(index + step + heroList.length) % heroList.length];
    const { anime } = entry;
    button.setAttribute('aria-label', (step < 0 ? 'Предыдущий' : 'Следующий') + ' тайтл — ' + anime.title);
    if (!button.firstElementChild) {
      button.innerHTML = `<span class="hero-media">${heroMediaHTML(anime, bannerOf(anime.id))}</span>`;
    }
    if (!button.querySelector('.hero-preview')) {
      button.insertAdjacentHTML('beforeend', `<div class="hero-preview" aria-hidden="true" inert>
        <div class="hero-text">${heroCopy(entry)}${previewActions(entry)}</div>
        ${!bannerOf(anime.id) ? `<div class="hero-poster">${posterHTML(anime, true)}</div>` : ''}
      </div>`);
      fitTitle(button.querySelector('.hero-title'));
    }
  }
}

// Move one strip. The previous centre becomes the side preview, retaining its fitted image.
const rotations = new WeakMap();
function rotateHero(el, content, previous, index, step, oldText) {
  const belt = $('.hero-belt', el);
  const stage = $('.hero-stage', belt);
  const forward = (index - previous + heroList.length) % heroList.length;
  const dir = step || (forward <= heroList.length / 2 ? 1 : -1);
  const entering = $(dir > 0 ? '.next' : '.prev', belt);
  const leaving = $(dir > 0 ? '.prev' : '.next', belt);
  const tail = document.createElement('div');
  tail.className = 'hero-tail ' + (dir > 0 ? 'prev' : 'next');
  tail.setAttribute('aria-hidden', 'true');
  tail.append(...leaving.children);
  belt.append(tail);
  leaving.append($('.hero-media', stage));
  const adjacent = (previous + dir + heroList.length) % heroList.length === index;
  const media = adjacent ? entering.firstElementChild : $('.hero-media', content);
  // Keep the decoded title artwork attached to its slide in both directions.
  if (adjacent) $('.hero-title', stage).replaceWith($('.hero-title', entering));
  entering.replaceChildren();
  stage.prepend(media);
  updateNeighbors(el, index);
  $('.hero-title', leaving).replaceWith($('.hero-title', oldText));
  function settle() {
    tail.remove();

    // A direct jump via a dot can skip titles. Restore the actual neighbour.
    if (!adjacent) {
      leaving.replaceChildren();
      updateNeighbors(el, index);
      layoutHero();
    }
  }
  if (reducedMotion.matches || !belt.animate) { settle(); return; }

  animateMotion($('.hero-actions', stage), [{ opacity: .46 }, { opacity: 1 }], 180, { delay: 240, fill: 'both' });

  const offset = dir > 0 ? 'calc(100% + var(--slide-gap))' : 'calc(-100% - var(--slide-gap))';
  const rotation = { next: null };
  rotations.set(el, rotation);
  const slide = animateMotion(belt, [{ translate: offset }, { translate: '0px' }], 480, {
    easing: 'cubic-bezier(.32,0,.18,1)',
    done: () => {
      settle();
      rotations.delete(el);
      heroSlides.delete(el);
      if (rotation.next && el.isConnected) drawHero(...rotation.next);
    },
  });
  rotation.slide = slide;
  heroSlides.set(el, () => {
    rotation.next = null;
    slide.cancel();
    tail.remove();
    rotations.delete(el);
  });
}

function slideHTML(entry, mobile) {
  const { anime:a, href, cta } = entry;
  const b = bannerOf(a.id), r = rateOf(a.id);
  return `
    <div class="hero-media">${heroMediaHTML(a, b).replace('<img ', '<img fetchpriority="high" ')}</div>
    <div class="hero-inner hero-swap">
      <div class="hero-text">
        ${heroCopy(entry, true)}
        <div class="hero-actions">
          <a class="btn primary hero-play" href="${href}" aria-label="${esc(cta)}">${ICON.play}<span class="hero-play-text">${esc(cta)}</span></a>
          <a class="btn ghost" href="#anime-${a.id}">Подробнее</a>
          ${loggedIn() ? (r ? `<a class="btn ghost" href="#anime-${a.id}">${esc(listLabel(r.status))}</a>` : canEdit() ? `<button class="btn ghost" type="button" id="heroPlan">${ICON.plus}Запланировать</button>` : '') : ''}
        </div>
      </div>
      ${!mobile && !b ? `<a class="hero-poster" href="#anime-${a.id}" aria-label="${esc(a.title)}" aria-keyshortcuts="Shift+F10" data-poster-id="${+a.id}" data-poster-title="${esc(a.title)}">${posterHTML(a, true)}</a>` : ''}
    </div>
`;
}

function drawHero(i, instant = false, step = 0) {
  const el = $('#hero');
  if (!el || !heroList[i]) return;
  const rotation = rotations.get(el);
  if (rotation && !instant && i !== heroIndex) {
    // Finish the current step before moving the belt again on rapid clicks.
    const target = step && rotation.next
      ? (rotation.next[0] + step + heroList.length) % heroList.length : i;
    rotation.next = [target, false, step];
    rotation.slide.playbackRate = 2.5;
    return;
  }
  const banners = !isMobileHero() && store.get('heroPicker', 'dots') === 'banners';
  const entry = heroList[i];
  const { anime: a, details, kicker } = entry;
  const b = bannerOf(a.id);
  const poster = a.posterBig || a.poster;
  const mobile = isMobileHero();
  // На мобильном фон — портрет: свой постер или (для гостя) обложка AniList.
  const framed = !mobile && store.get('titleCover', 'card') === 'card';
  if (framed !== el.classList.contains('hero-framed')) instant = true;
  el.classList.toggle('hero-framed', framed);
  const portraitBg = mobile && !!(poster || heroCoverOf(a.id));
  const previous = heroIndex;
  const sliding = fullMotion() && !instant;
  heroIndex = i;
  // «has-banner» управляет затемнением: на мобильном портрет — усиленный градиент снизу
  el.classList.toggle('has-banner', mobile ? !!(b && !portraitBg) : !!b);
  el.classList.toggle('has-poster-bg', portraitBg);
  const content = document.createElement('template');
  content.innerHTML = `
    ${slideHTML(entry, mobile)}
    ${heroList.length > 1 ? `<div class="hero-pagination ${banners ? 'with-banners' : ''}" role="group" aria-label="Другие тайтлы">
      <button class="hero-arrow" type="button" aria-label="Предыдущий тайтл" data-step="-1">${CHEV_D}</button>
      ${banners ? heroBanners(i) : heroList.map((h, j) => heroDot(h, j, j === i)).join('')}
      <button class="hero-arrow" type="button" aria-label="Следующий тайтл" data-step="1">${CHEV_D}</button>
    </div>` : ''}`;
  const picker = $('.hero-pagination', el);
  if (instant) {
    // Смена брейкпоинта: переодеть фон и миниатюры сразу, без анимации перелистывания.
    heroSlides.get(el)?.();
    heroSlides.delete(el);
    $('.hero-media-outgoing', el)?.remove();
    el.replaceChildren(content.content);
    bindPagination(el);
  } else if (picker) {
    // Меняем только большой баннер и текст. Лента сохраняет DOM, фокус и scrollLeft.
    const incoming = content.content.querySelector('.hero-inner');
    incoming.classList.remove('hero-swap');
    const oldText = $('.hero-inner', el);
    oldText.replaceWith(incoming);
    if (framed && i !== previous) {
      rotateHero(el, content.content, previous, i, step, oldText);
    } else if (i !== previous) {
      heroSlides.get(el)?.();
      heroSlides.delete(el);
      $('.hero-media-outgoing', el)?.remove();
      const outgoing = $('.hero-media', el);
      const media = content.content.querySelector('.hero-media');
      if (instant || reducedMotion.matches) outgoing.replaceWith(media);
      else {
        outgoing.classList.add('hero-media-outgoing');
        outgoing.before(media);
        const direction = step || Math.sign(i - previous);
        if (sliding) {
          media.classList.add('hero-media-sliding');
          outgoing.classList.add('hero-media-sliding');
          const enter = animateMotion(media, [{ translate: `${direction * 100}% 0` }, { translate: '0 0' }], 540);
          const exit = animateMotion(outgoing, [{ translate: '0 0' }, { translate: `${direction * -100}% 0` }], 540, {
            done: () => { outgoing.remove(); heroSlides.delete(el); },
          });
          heroSlides.set(el, () => { enter?.cancel(); exit?.cancel(); outgoing.remove(); });
        } else animateMotion(outgoing, [{ opacity: 1 }, { opacity: 0 }], 360, {
          fill: 'both', done: () => outgoing.remove(),
        });
        animateMotion(incoming, [
          { opacity: .25, translate: `${direction * 16}px 0` },
          { opacity: 1, translate: '0 0' },
        ], 310);
      }
    }
    $$('[data-hero]', picker).forEach((button) => {
      button.setAttribute('aria-current', String(+button.dataset.hero === i));
      button.tabIndex = +button.dataset.hero === i ? 0 : -1;
    });
  } else {
    el.replaceChildren(content.content);
    bindPagination(el);
  }
  if (framed) {
    if (!$('.hero-stage', el)) frameHero(el);
    updateNeighbors(el, i);
  }
  const track = $('.hero-track', el);
  if (track) {
    const active = track.children[i];
    const delta = active.getBoundingClientRect().left - track.getBoundingClientRect().left;
    if (delta < 4 || delta + active.offsetWidth > track.clientWidth - 4) {
      track.scrollBy({ left: delta - (track.clientWidth - active.offsetWidth) / 2,
        behavior: instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  }
  fitTitle($('.hero-title', el));
  layoutHero();
  const logo = $('.hero-logo', el);
  // логотип не загрузился — обычное большое название
  if (logo) logo.onerror = () => {
    const title = logo.closest('.hero-title');
    if (!title) return;
    title.classList.remove('is-logo');
    const label = document.createElement('span');
    label.textContent = a.title;
    title.replaceChildren(label);
    fitTitle(title);
  };
  const plan = $('#heroPlan');
  const watch = $('.hero-actions .btn.primary', el);
  if (watch && heroList[i].tr) watch.onclick = () => { state.pendingTr = heroList[i].tr; };
  if (plan) plan.onclick = async () => {
    plan.disabled = true;
    try { await saveRate(a, { status: 'planned' }); toast('Добавлено в «Запланировано»'); drawHero(i); }
    catch (e) { toast(e.message); plan.disabled = false; }
  };
  if (!details) getAnime(a.id).then((full) => {
    entry.details = full;
    if (!el.isConnected || heroIndex !== i || heroList[i] !== entry) return;
    $('.hero-kicker', el).innerHTML = heroKickerHTML(kicker, full);
    $('#heroMeta', el).innerHTML = heroMetaHTML(full);
    $('#heroDesc', el).textContent = full.description;
  }).catch(() => {});
}

async function discoveryAnimes(kind, count, recent) {
  const list = await loadRates();
  if (!list) return [];
  const inList = new Set(list.map(({ anime }) => anime.id));
  const matches = [];
  const seen = new Set();
  const limit = 50;
  const today = Date.parse(new Date().toISOString().slice(0, 10));
  const cutoff = today - RECENT_RELEASE_DAYS * 86400000;
  const releaseDate = (anime) => Date.parse(anime.releasedOn || anime.airedOn);
  for (let page = 1; page <= 12 && (recent || matches.length < count); page++) {
    const batch = await listAnimes({ kind, status: 'released', order: recent ? 'aired_on' : 'ranked', limit, page });
    const fresh = batch.filter(({ id }) => !seen.has(id));
    if (!fresh.length) break;
    for (const anime of fresh) {
      seen.add(anime.id);
      if (anime.kind !== kind || anime.status !== 'released' || inList.has(anime.id)) continue;
      if (recent) {
        const date = releaseDate(anime);
        if (!(date >= cutoff && date <= today)) continue;
      }
      matches.push(anime);
    }
    // Дата премьеры и дата завершения могут отличаться на несколько сезонов.
    if (batch.length < limit) break;
  }
  if (recent) matches.sort((a, b) => b.score - a.score || releaseDate(b) - releaseDate(a));
  return matches.slice(0, count);
}

/* ---------- ряды ---------- */
const ROWS = {
  ...Object.fromEntries(DISCOVERY_ROWS.map(([key, title, kind, recent]) => [key, async (_, full) => {
    const list = await discoveryAnimes(kind, full ? 50 : 20, recent);
    if (!list.length) return '';
    const descriptions = await cardDescriptions(list);
    return section(title, row(list.map(anime => animeCard(anime, {
      meta: descriptions.get(anime.id), description: true,
    }))));
  }])),
  async continue(hero, full) {
    const list = await continueCards(full ? 40 : 12);
    if (!list.length) return '';
    return section('Продолжить просмотр', row(list.map(({ entry: x, plan }) => {
      const p = plan.pct || 0;
      const sub = plan.action === 'next' ? 'Следующая серия' : p ? `Просмотрено ${p}%` : relTime(new Date(x.at).toISOString());
      const n = Number(plan.action === 'next' ? plan.n : x.n);
      return wideCard(x.anime, { href: `#watch-${x.aid}-${plan.eid}`, kicker: plan.label || x.ep, sub,
        progress: p, action: true, episode: !full && Number.isInteger(n) && n > 0 ? n : null });
    }), true));
  },
  async newEps(hero, full) {
    if (!loggedIn() && !store.get('shikiNick', '')) return '';
    const list = (await watchingWithNew()).filter(hasNew);
    if (!list.length) return '';
    return section('Новые серии в моём списке', row(list.slice(0, full ? 60 : 16).map((r) => wideCard(r.anime, {
      href: `#cont-${r.anime.id}-${r.episodes}`,
      kicker: newText(r),
      sub: `Вы посмотрели ${r.episodes} из ${r.anime.episodes || '?'}`,
      action: true,
    })), true), '<a class="section-link" href="#library/watching">Весь список</a>', 'newEpisodesRow');
  },
  async ongoing(hero, full) {
    const shown = hero && hero.src === 'ongoing' ? new Set(hero.map((x) => x.anime.id)) : new Set();
    const list = (await listAnimes({ status: 'ongoing', order: 'popularity', limit: full ? 50 : 24 })).filter((a) => !shown.has(a.id));
    return section('Сейчас на экранах', row(list.map((a) => animeCard(a, { meta: a.next ? `${a.aired + 1}-я ${untilText(a.next)}` : statusLine(a) }))),
      '<a class="section-link" href="#schedule">Расписание</a>');
  },
  async recs(hero, full) {
    if (!loggedIn() && !store.get('shikiNick', '')) return '';
    const list = await recommendations();
    if (!list.length) return '';
    return section('Рекомендации для вас', row(list.slice(0, full ? 60 : 20).map((x) => animeCard(x.anime, { meta: x.because[0] ? `Похоже на «${x.because[0]}»` : '' }))));
  },
  async fresh() {
    const items = await freshTranslations();
    const animes = await getAnimesByIds(items.map((x) => x.mal));
    const by = new Map(animes.map((a) => [a.id, a]));
    const cards = items.filter((x) => by.has(+x.mal)).map((x) => {
      const ep = x.tr.episode || {};
      return animeCard(by.get(+x.mal), {
        badge: ep.episodeInt ? `Серия ${ep.episodeInt}` : 'Новое',
        meta: [x.tr.authorsSummary, relTime(x.tr.addedDateTime || x.tr.activeDateTime)].filter(Boolean).join(', '),
      });
    });
    return cards.length ? section('Свежие переводы на Anime365', row(cards)) : '';
  },
  async anons(hero, full) {
    const list = await listAnimes({ status: 'anons', order: 'popularity', limit: full ? 50 : 18 });
    return section('Скоро выйдут', row(list.map((a) => animeCard(a, { meta: [KIND[a.kind], a.airedOn ? String(a.airedOn).slice(0, 7).split('-').reverse().join('.') : a.year].filter(Boolean).join(', ') }))));
  },
};

// Vue владеет каркасом страницы, эти функции наполняют отдельные блоки.
function observeRowEntrances() {
  const running = new Set();
  const pending = new Map();
  const observer = new IntersectionObserver((entries) => {
    const batches = [];
    for (const { target: row, isIntersecting, intersectionRatio } of entries) {
      if (!isIntersecting || !intersectionRatio) continue;
      observer.unobserve(row);
      const side = pending.get(row);
      pending.delete(row);
      delete row.dataset.entrancePending;
      if (reducedMotion.matches || row.matches(':focus-within')) continue;

      const bounds = row.getBoundingClientRect();
      const cards = Array.from(row.querySelectorAll(':scope > a:is(.card, .wcard)')).filter((card) => {
        const rect = card.getBoundingClientRect();
        return rect.right > Math.max(0, bounds.left) &&
          rect.left < Math.min(document.documentElement.clientWidth, bounds.right) &&
          rect.top < bounds.bottom - 4;
      });
      if (cards.length) batches.push({ cards, side });
    }

    for (const { cards, side } of batches) {
      const step = Math.min(.1, .32 / Math.max(1, Math.floor((cards.length - 1) / 2)));
      const axis = side ? '--home-card-slide' : '--home-card-rise';
      const start = side ? (index, card) => {
        const rect = card.getBoundingClientRect();
        const edge = card.parentElement.getBoundingClientRect().left;
        return `-${Math.min(rect.right - edge + 8, rect.width * .8)}px`;
      } : '22px';
      const tween = gsap.fromTo(cards, { autoAlpha: 0, [axis]: start }, {
        autoAlpha: 1,
        [axis]: '0px',
        duration: side ? .62 : .38,
        ease: side ? 'back.out(.45)' : 'power3.out',
        stagger: side
          ? (index) => Math.min(.26, index * .055 + (index % 3 === 1 ? .065 : 0))
          : (index) => Math.min(index, cards.length - 1 - index) * step,
        clearProps: `opacity,visibility,${axis}`,
        onComplete: () => running.delete(tween),
      });
      running.add(tween);
    }
  }, { threshold: [0, .01] });

  function onMotionPreference({ matches }) {
    if (!matches) return;
    for (const tween of running) tween.progress(1);
    for (const row of pending.keys()) {
      observer.unobserve(row);
      delete row.dataset.entrancePending;
    }
    pending.clear();
  }
  reducedMotion.addEventListener('change', onMotionPreference);

  return {
    observe(row, key) {
      if (!fullMotion()) return;
      pending.set(row, key === 'continue' || key === 'newEps');
      row.dataset.entrancePending = '';
      observer.observe(row);
    },
    dispose() {
      observer.disconnect();
      for (const row of pending.keys()) delete row.dataset.entrancePending;
      pending.clear();
      reducedMotion.removeEventListener('change', onMotionPreference);
      for (const tween of running) tween.revert();
      running.clear();
    },
  };
}

export function mountHome(host, prefs, refresh) {
  let active = true;
  const rowCleanups = [];
  const rowSizes = new ResizeObserver(entries => {
    for (const {target} of entries) if (target.isConnected) syncRow(target);
  });
  const entrances = observeRowEntrances();
  const isCurrent = () => active && alive() && view() === host;
  heroList = [];

  // хиро
  const heroP = prefs.heroOn ? heroItems(prefs.hero).catch(() => []) : Promise.resolve(null);
  if (prefs.heroOn) heroP.then(async (items) => {
    // Постеры нужны для мобильного фона и при отсутствии баннера: гостевой список с Shikimori
    // (REST) приходит без картинок — догружаем их по id.
    await Promise.all([
      loadBanners(items.map((x) => x.anime.id)),
      items.some((x) => !x.anime.poster && !x.anime.posterBig) ? hydratePosters(items).catch(() => {}) : null,
      heroLook().logo ? logosFor(items.map((x) => x.anime.id)) : null,
    ]);
    // На телефоне фон — портрет. Если постер так и не нашёлся (гостевой REST без картинок),
    // отдельно берём публичную портретную обложку AniList. Только мобильный хиро.
    if (isMobileHero()) {
      const noPortrait = items.filter((x) => !x.anime.poster && !x.anime.posterBig).map((x) => x.anime.id);
      if (noPortrait.length) await loadHeroCovers(noPortrait).catch(() => {});
    }
    if (!isCurrent()) return;
    heroList = items;
    if (items.length) drawHero(0, true); else $('#hero', host).hidden = true;
  }).catch((e) => {
    const hero = $('#hero', host);
    if (isCurrent() && hero) hero.innerHTML = `<div class="hero-inner"><div class="hero-text"><p class="hero-kicker">Не удалось загрузить</p><p class="hero-sub">${esc(e.message)}</p></div></div>`;
  });

  // Скелетоны уже занимают место. Дальние ряды запрашиваем при приближении.
  const connection = navigator.connection;
  const margin = connection?.saveData || /2g/.test(connection?.effectiveType) ? 0 : 500;
  const nearby = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting || !isCurrent()) continue;
      nearby.unobserve(target);
      loadRow(target.dataset.row);
    }
  }, {rootMargin: margin + 'px 0px'});
  for (const [k] of orderedHomeRows(prefs)) {
    if (!prefs.rows[k]) continue;
    const box = $(`[data-row="${k}"]`, host);
    if (k === 'continue' || !box?.firstElementChild) loadRow(k);
    else nearby.observe(box);
  }
  function loadRow(k) {
    // ряды, которые зависят от хиро, ждут его: дубль скрываем, из онгоингов убираем показанное наверху
    const needHero = dupRow(prefs) === k || k === 'ongoing';
    (needHero ? heroP : Promise.resolve(null)).then((hero) => {
      if (!isCurrent() || (hero?.length && dupRow(prefs) === k && hero.src === prefs.hero)) return '';
      return ROWS[k](hero);
    }).then((html) => {
      if (!isCurrent()) return;
      const box = $(`[data-row="${k}"]`, host); if (!box) return;
      box.innerHTML = html;
      if (k === 'continue' && state.me?.tmdb) void loadEpisodeStills(box);
      for (const card of $$('a.card', box)) {
        card.setAttribute('aria-keyshortcuts', 'Shift+F10');
        if (prefs.metaOnHover && matchMedia('(hover: hover)').matches) {
          const meta = $('.card-meta', card);
          if (meta) $('.poster', card)?.append(meta);
        }
        if (prefs.titlesOnPoster) {
          const caption = $('.card-title', card);
          if (caption) $('.poster', card)?.append(caption);
        }
      }
      // «скрыть ряд» прямо на главной; вернуть — из сообщения или в настройках
      const head = $('.section-head', box);
      const mode = rowMode();
      if (head && mode === 'page') {
        const t = $('.section-title', head);
        t.innerHTML = `<a class="section-open" href="#row-${k}">${t.innerHTML}${ARROW}</a>`;
      }
      if (head && mode === 'expand') {
        $('.section-title', head).insertAdjacentHTML('afterend', `<button class="row-expand" type="button" hidden><span>Развернуть</span>${CHEV_D}</button>`);
        const btn = $('.row-expand', head), sec = $('.section', box);
        btn.onclick = () => {
          const open = sec.classList.toggle('is-open');
          btn.querySelector('span').textContent = open ? 'Свернуть' : 'Развернуть';
          btn.classList.toggle('open', open);
          syncRow($('.row', sec));
          if (!open) sec.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        };
      }
      if (head) {
        const title = HOME_ROWS.find((x) => x[0] === k)[1];
        head.insertAdjacentHTML('beforeend', `<button class="row-hide" type="button" title="Скрыть ряд" aria-label="Скрыть ряд «${esc(title)}»">${EYE_OFF}</button>`);
        const scroller = $('.row', box);
        if (scroller && mode !== 'scroll') {
          syncRow(scroller);
          rowSizes.observe(scroller);
        }
        if (scroller) entrances.observe(scroller, k);
        if (mode === 'scroll' && scroller) rowCleanups.push(mountRowArrows(scroller, $('.row-hide', head)));
        $('.row-hide', head).onclick = () => {
          setRowVisible(k, false);
          refresh();
          toast(`Ряд «${title}» скрыт`, { label: 'Вернуть', run: () => { setRowVisible(k, true); if (alive() && view() === host) refresh(); } });
        };
      }
    }).catch((e) => {
      console.warn('[yoru] row', k, e);
      const box = isCurrent() && $(`[data-row="${k}"]`, host);
      if (box) box.innerHTML = k === 'continue' ? '' : section(HOME_ROWS.find((x) => x[0] === k)[1], `<p class="row-err">Не загрузилось: ${esc(e.message)}</p>`);
    });
  }
  const onRates = () => { if (isCurrent() && heroIndex >= 0) drawHero(heroIndex); };
  window.addEventListener('yoru:rates', onRates);
  // Переход через брейкпоинт 760px на живом экране: мобильный и десктопный вид хиро
  // используют разные картинки, поэтому переодеваем блок на месте.
  const onHeroBreakpoint = () => {
    if (!isCurrent() || !heroList.length || !$('#hero', host)) return;
    const mobile = isMobileHero();
    const noPortrait = mobile ? heroList.filter((x) => !x.anime.poster && !x.anime.posterBig && !heroCoverOf(x.anime.id)).map((x) => x.anime.id) : [];
    drawHero(Math.max(0, heroIndex), true);
    if (noPortrait.length) loadHeroCovers(noPortrait).catch(() => {}).then(() => {
      // Пока грузились обложки, могли листнуть слайд или вернуться на десктоп:
      // перерисовываем только текущую страницу/режим и текущий слайд, не откатывая назад.
      if (isCurrent() && isMobileHero() && heroList.length) drawHero(Math.max(0, heroIndex), true);
    });
  };
  const onHeroSettings = event => {
    if (!event.key || /\.(titleCover|heroPicker)$/.test(event.key)) onHeroBreakpoint();
  };
  const unbindSwipe = bindHeroSwipe($('#hero', host));
  window.addEventListener('storage', onHeroSettings);
  heroMobile.addEventListener('change', onHeroBreakpoint);
  const dispose = () => {
    active = false;
    nearby.disconnect();
    rowSizes.disconnect();
    const hero = $('#hero', host);
    heroSlides.get(hero)?.();
    entrances.dispose();
    rowCleanups.forEach((cleanup) => cleanup());
    window.removeEventListener('yoru:rates', onRates);
    window.removeEventListener('storage', onHeroSettings);
    heroMobile.removeEventListener('change', onHeroBreakpoint);
    unbindSwipe();
    unwatchHero();
  };
  return dispose;
}

/* ---------- страница одного ряда: #row-<ряд> ---------- */
export const loadHomeRow = (key) => ROWS[key](null, true);
