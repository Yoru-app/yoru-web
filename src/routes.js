// Маршрутизация SPA. Hash-роуты (`#anime-12`, `#catalog` …) остаются рабочими,
// но канонический публичный адрес тайтла — `/anime/12`: на тайтле адресная строка
// показывает именно его (по нему сервер отдаёт Open Graph). Переход по старому
// `#anime-12` и прямой вход по пути сходятся к `/anime/12` через replaceState,
// без лишних записей истории (Back продолжает работать). Все прочие экраны
// остаются на `/#hash`.
const PATH_ANIME = /^\/anime\/([1-9]\d{0,8})\/?$/;

function readPath() {
  try {
    const episode = location.pathname.match(/^\/anime\/([1-9]\d{0,8})\/watch\/([1-9]\d{0,11})\/[1-9]\d{0,3}\/?$/);
    if (episode) return { name: 'watch', aid: +episode[1], eid: +episode[2] };
    const m = location.pathname.match(PATH_ANIME);
    return m ? { name: 'anime', id: +m[1] } : null;
  } catch { return null; }
}

export function readRoute() {
  let hash;
  try { hash = decodeURIComponent(location.hash.slice(1)); }
  catch { return { name: 'missing' }; }

  let match;
  if ((match = hash.match(/^anime-(\d+)$/))) return { name: 'anime', id: +match[1] };
  if ((match = hash.match(/^character-(\d+)$/))) return { name: 'character', id: +match[1] };
  if ((match = hash.match(/^watch-(\d+)-(\d+)$/))) return { name: 'watch', aid: +match[1], eid: +match[2] };
  if ((match = hash.match(/^cont-(\d+)-(\d+)$/))) return { name: 'cont', aid: +match[1], n: +match[2] };
  if ((match = hash.match(/^settings\/(\w+)$/))) return { name: 'settings', sec: match[1] };
  if ((match = hash.match(/^library\/(\w+)$/))) return { name: 'library', tab: match[1] };
  if ((match = hash.match(/^row-(\w+)$/))) return { name: 'row', row: match[1] };
  if (['catalog', 'schedule', 'library', 'notifications', 'profile', 'settings', 'stackflow', 'downloads'].includes(hash)) return { name: hash };
  // Канонический путь /anime/<id> без hash — открывает ту же страницу тайтла.
  if (!hash && !location.href.endsWith('#')) { const path = readPath(); if (path) return path; }
  if (hash && hash !== 'home') return { name: 'missing' };
  if (!hash && !location.href.endsWith('#') && !['/', '/index.html'].includes(location.pathname)) {
    return { name: 'missing' };
  }
  return { name: 'home' };
}

// Публичная каноническая ссылка тайтла (то, что копируется и шарится).
export const animeUrl = (id) => `/anime/${id}`;

// Короткий рабочий адрес внутри SPA для тайтла (используется при кликах по карточкам).
export const animeHash = (id) => `#anime-${id}`;

// Приводим адресную строку к каноническому виду через replaceState (без лишних
// записей истории, Back продолжает работать):
//  • тайтл  → /anime/<id> (путь, без hash) — так адрес копируется «обычным копированием»;
//  • иной экран с путём /anime/* → /#hash (короткий hash-маршрут);
//  • висячий завершающий `#` (href="#", пустой hash) → / (Главная).
export function normalizeLocation(route = readRoute()) {
  if (route.name === 'anime') {
    const canonical = animeUrl(route.id);
    if (location.pathname === canonical && !location.hash) return false;
    history.replaceState(history.state, '', canonical);
    return true;
  }
  if (route.name === 'watch' && !location.hash && readPath()?.name === 'watch') return false;
  // Не-тайтл: канонический путь не нужен.
  if (readPath() || (route.name !== 'missing' && !['/', '/index.html'].includes(location.pathname))) {
    history.replaceState(history.state, '', '/' + location.hash);
    return true;
  }
  // Пустой хвостовой «#» на корне означает Главную — убираем его.
  if (location.pathname === '/' && !location.hash && location.href.endsWith('#')) {
    history.replaceState(history.state, '', '/');
    return true;
  }
  return false;
}

export const routeKey = (route) => JSON.stringify(route);
// Подраздел меняет только правую панель, экземпляр страницы настроек остаётся тем же.
export const pageKey = (route) => ['settings', 'library'].includes(route.name) ? route.name : route.name === 'watch' ? 'watch-' + route.aid : routeKey(route);

// Старые экраны используют это для отбрасывания запоздавших ответов.
window.yoruRoute = readRoute;
