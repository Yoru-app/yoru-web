// Синтетический harness для #32: изолированно проверяет, что WatchPage сохраняет fullscreen-owner
// при смене серии того же тайтла и что панель серий доступна ВНУТРИ полноэкранного элемента.
// Запускается под `vite` (dev), поэтому .vue скомпилируется плагином. Не входит в production build
// (build входит только index.html и admin.html).
import { createApp, h as vh, reactive, watch as vwatch, nextTick } from 'vue';
import WatchPage from '../../src/WatchPage.vue';
import { store } from '../../public/js/core.js';
import '../../public/js/player.js';

window.addEventListener('error', (e) => { window.__fxLastError = String(e.message || e.error); });
window.addEventListener('unhandledrejection', (e) => { window.__fxLastError = String((e.reason && (e.reason.stack || e.reason.message)) || e.reason); });

/* ---------- Синтетические данные (формы Anime365/Shikimori) ---------- */
function tr(id, typeKind, lang, height, author) {
  return { id, typeKind, type: typeKind + '_' + lang, typeLang: lang, height, isActive: 1, authorsSummary: author, url: '/synthetic-tr-' + id };
}
function ep(id, int, title) {
  return {
    id, episodeInt: int, episodeFull: int + ' серия', episodeTitle: title, episodeType: 'tv', isActive: 1,
    translations: [tr(id * 10 + 1, 'voice', 'ru', 1080, 'Synthetic Voice'), tr(id * 10 + 2, 'sub', 'ru', 1080, 'Synthetic Subs')],
  };
}
// Отдельный «длинный» тайтл (4510) для адаптивной строки типов: три типа озвучки с длинными
// названиями подписывают тестовая кнопка «Длинные типы». Короткие имена не помещаются на 393px,
// а «Дуб/Суб/Ориг» — обязательный фолбэк.
function longTr(id, typeKind, height, author) {
  return { id, typeKind, type: typeKind + '_ru', typeLang: 'ru', height, isActive: 1, authorsSummary: author, url: '/synthetic-tr-' + id };
}
function longEp(id, int, title) {
  return {
    id, episodeInt: int, episodeFull: int + ' серия', episodeTitle: title, episodeType: 'tv', isActive: 1,
    translations: [
      longTr(id * 10 + 1, 'voice', 1080, 'AniStudio Long Voice'),
      longTr(id * 10 + 2, 'sub', 1080, 'AniLibria Subtitles'),
      longTr(id * 10 + 3, 'raw', 720, 'Studia Original'),
    ],
  };
}
const SERIES = {
  4501: { id: 4501, myAnimeListId: 4501, title: 'Synthetic Show', url: '/synthetic-4501',
    episodes: [ep(45, '1', 'Пилот'), ep(46, '2', 'Сигнал'), ep(47, '3', 'Тишина'), ep(48, '4', 'Финал')] },
  4602: { id: 4602, myAnimeListId: 4602, title: 'Other Title', url: '/synthetic-4602',
    episodes: [ep(61, '1', 'Начало'), ep(62, '2', 'Конец')] },
  4510: { id: 4510, myAnimeListId: 4510, title: 'Long Kinds Show', url: '/synthetic-4510',
    episodes: [longEp(70, '1', 'Длинные типы'), longEp(71, '2', 'Второй')] },
};
const byAid = (aid) => Object.values(SERIES).find((s) => s.id === +aid) || null;
const byEid = (eid) => { for (const s of Object.values(SERIES)) { const e = s.episodes.find((x) => x.id === eid); if (e) return { series: s, episode: e }; } return null; };
const json = (data, code = 200) => new Response(JSON.stringify(data), { status: code, headers: { 'Content-Type': 'application/json' } });

/* ---------- Сетевые заглушки ---------- */
const realFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async (input, init) => {
  let url, opts = init || {};
  if (input instanceof Request) { url = input.url; opts = { method: input.method, headers: input.headers, body: input.body }; }
  else url = String(input);
  const u = new URL(url, location.href);
  const p = u.pathname;
  if (p === '/config.json') return json({
    site: 'https://synthetic.invalid', shiki: 'https://synthetic.invalid', proxy: true, guest: false,
    me: { id: 'synthetic-1', login: 'tester', nickname: 'tester', avatar: null, admin: false, anime365: true, sharedAnime365: false,
      video: 'direct', dailyCapMB: 0, trafficToday: 0, account: { login: 'tester' } },
    auth: { configured: true, loggedIn: true, expired: false, user: { id: 4242, nickname: 'tester', avatar: null }, scope: 'user_rates' },
  });
  if (p === '/public.json') return json({ site: 'https://synthetic.invalid', shiki: 'https://synthetic.invalid', proxy: true, guest: true,
    auth: { configured: true, loggedIn: false, expired: true, user: null, scope: '' } });
  if (p === '/me') return json({ user: { id: 'synthetic-1' } });
  if (p === '/me/progress') return json({ items: [] });
  if (p === '/me/prefs') return json({});
  if (p.startsWith('/me/')) return json({ items: [] });
  if (p === '/auth/shikimori/status') return json({ configured: true, loggedIn: true, expired: false, user: { id: 4242, nickname: 'tester' }, scope: 'user_rates' });
  if (p === '/api/series') {
    const aid = +u.searchParams.get('myAnimeListId');
    const s = byAid(aid);
    return json(s ? [{ id: s.id, myAnimeListId: s.myAnimeListId, title: s.title, numberOfEpisodes: s.episodes.length }] : []);
  }
  if (/^\/api\/series\/(\d+)$/.test(p)) { const s = byAid(p.split('/').pop()); return s ? json({ data: s }) : json({}, 404); }
  if (/^\/api\/episodes\/(\d+)$/.test(p)) { const h = byEid(+p.split('/').pop()); return h ? json({ data: h.episode }) : json({}, 404); }
  if (/^\/api\/translations\/embed\/(\d+)$/.test(p)) {
    return json({ data: { id: +p.split('/').pop(), stream: [{ height: 1080, urls: ['https://synthetic.invalid/media/synthetic.m3u8'] }], download: [] } });
  }
  if (p === '/shiki-gql') {
    let query = '';
    try { query = JSON.parse(opts.body || '{}').query || ''; } catch { /* */ }
    const idm = query.match(/animes\(ids: "(\d+)"/);
    if (idm) {
      const aid = idm[1];
      return json({ data: { animes: [{ id: aid, name: 'Synthetic Show', russian: 'Синтетическое шоу ' + aid, kind: 'tv',
        episodes: byAid(+aid)?.episodes.length || 4, aired_on: '2026-01-01', score: '7.5', poster: null, posterBig: null, status: 'released' }] } });
    }
    return json({ data: { animes: [] } });
  }
  if (p === '/search/animes') return json([]);
  if (p === '/fwd') return new Response('', { status: 502 });
  if (p.startsWith('/shiki/')) return json({ data: [] });
  return realFetch(input, init);
};

/* ---------- Локальный <video> без реального кодека ----------
 * Chromium не умеет играть пустой MediaSource с реальными фрагментами без кодека. Для проверки
 * fullscreen/DOM-логики важна не картинка, а существование элемента и обработчики. Подменяем
 * src на локальный blob (WebM с одним кадром — безопасно создаётся через canvas/captureStream). */
const realSrc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');
Object.defineProperty(HTMLMediaElement.prototype, 'src', {
  configurable: true,
  get() { return realSrc.get.call(this); },
  set(value) {
    if (typeof value === 'string' && /\.m3u8|media\/synthetic/.test(value)) {
      realSrc.set.call(this, window.__yoruSyntheticBlobUrl || '');
      return;
    }
    realSrc.set.call(this, value);
  },
});
// Готовим короткий локальный видеопоток через MediaRecorder + canvas (без внешнего медиа).
window.__yoruSyntheticBlobUrl = '';
async function prepareSyntheticBlob() {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 180;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101018'; ctx.fillRect(0, 0, 320, 180);
    const stream = canvas.captureStream(10);
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    rec.start();
    let i = 0;
    const timer = setInterval(() => {
      ctx.fillStyle = '#101018'; ctx.fillRect(0, 0, 320, 180);
      ctx.fillStyle = '#e8b65e'; ctx.font = '28px sans-serif'; ctx.fillText('Synthetic ' + (i % 10), 30, 100);
      if (++i >= 30) { clearInterval(timer); rec.stop(); }
    }, 60);
    await done;
    window.__yoruSyntheticBlobUrl = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
  } catch { /* без записи остаётся пустой blob; тест всё равно проверяет DOM */ }
}

/* ---------- Роутер/харнесс ---------- */
store.set('autoplay', false);
store.set('autoNext', true);
store.set('watchWide', false);

function readRoute() {
  const hash = location.hash.slice(1);
  let m;
  if ((m = hash.match(/^watch-(\d+)-(\d+)$/))) return { name: 'watch', aid: +m[1], eid: +m[2] };
  return { name: 'home' };
}
const pageKey = (route) => route.name === 'watch' ? 'watch-' + route.aid : route.name;

// renderWatch/WatchPage обращаются к глобальному роутеру приложения (src/routes.js в проде).
window.yoruRoute = readRoute;

let state = reactive({ route: readRoute() });
window.addEventListener('hashchange', () => { state.route = readRoute(); });

// Тот же подход, что в App.vue pageKey: one WatchPage per aid, route passed reactively.
const Host = {
  props: ['cell'],
  render() {
    return vh(WatchPage, { route: this.cell.route });
  },
};
const cells = new Map(); // aid -> reactive cell { route }

const probe = {
  mounted() { window.__fxProbeMounted = (window.__fxProbeMounted || 0) + 1; },
  unmounted() { window.__fxProbeUnmounted = (window.__fxProbeUnmounted || 0) + 1; },
};

const Root = {
  render() {
    const r = state.route;
    // Внешняя обёртка БЕЗ id="view": собственный <main id="view"> рисует сам WatchPage, иначе
    // document.getElementById('view') в renderWatch вернёт чужой узел и сверка watchHost провалится.
    if (r.name !== 'watch') return vh('main', { class: 'section' }, 'home');
    let cell = cells.get(r.aid);
    if (!cell) { cell = reactive({ route: r }); cells.set(r.aid, cell); }
    else cell.route = r;
    // keyed by aid: смена eid того же тайтла не меняет key → компонент не пересоздаётся.
    return vh('div', { class: 'section', key: 'watch', 'data-page': 'watch' }, [
      vh(Host, { cell, key: pageKey(r) }),
    ]);
  },
};
// Прикладываем реальный #view (его ищет renderWatch через document.getElementById('view')).
window.__mountFixture = async () => {
  await prepareSyntheticBlob();
  window.__fxProbeMounted = 0; window.__fxProbeUnmounted = 0;
  // Прод-загрузчик App.vue читает /config.json и заполняет state (site, me, auth). Здесь монтируем WatchPage
  // напрямую, поэтому подгружаем тот же конфиг руками — иначе запросы уйдут на реальный домен.
  try {
    const cfg = await (await fetch('/config.json')).json();
    state.site = cfg.site || state.site;
    state.shikiOrigin = cfg.shiki || state.shikiOrigin;
    state.auth = cfg.auth || state.auth;
    state.guest = false;
    if (cfg.me) { state.me = cfg.me; store.useUser(cfg.me.id); }
  } catch { /* offline: остаются дефолты */ }
  createApp({ render: () => vh(Root) }).mount('#app');
  // Обновляем статус-бар.
  vwatch(() => state.route, () => updateStatus(), { deep: true });
  await nextTick();
  updateStatus();
};
function updateStatus() {
  const el = document.getElementById('fx-status');
  if (el) el.textContent = `#watch-${state.route.aid}-${state.route.eid}`;
}
export { state };
window.__fx = { state, cells };
