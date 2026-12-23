<script setup>
import { flushJournal } from '../public/js/watch-journal.js';
import SearchPalette from './SearchPalette.vue';
import NotFound from './NotFound.vue';
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import BrandLogo from './BrandLogo.vue';
import AppNavigation from './AppNavigation.vue';
import NavItem from './NavItem.vue';
import { accountMenu, notificationMenu } from './navbar-menus.js';
import SchedulePage from './SchedulePage.vue';
import CatalogPage from './CatalogPage.vue';
import HomePage from './HomePage.vue';
import LibraryPage from './LibraryPage.vue';
import TitlePage from './TitlePage.vue';
import CharacterPage from './CharacterPage.vue';
import RowPage from './RowPage.vue';
import NotificationsPage from './NotificationsPage.vue';
import PosterQuickActions from './PosterQuickActions.vue';
import { catalog } from './catalog.js';
import { readRoute, normalizeLocation, routeKey, pageKey } from './routes.js';
import { state, store, imgSrc, toast } from '../public/js/core.js';
import { loadRates, loggedIn, unreadCount, hasScope } from '../public/js/shiki.js';
import { syncFeed } from '../public/js/notify.js';
import { token, lib } from '../public/js/api365.js';
import { applyBackground, applyMetadataIcons, applyMenu, menuMode, mobileMenu } from '../public/js/menu.js';
import { useInitialScheme } from './color-scheme.js';
import { applyTheme } from './theme.js';
import { applyCardSize } from '../public/js/components.js';
import { animateMotion, reducedMotion } from '../public/js/interface-motion.js';
import { retireView } from './motion.js';
import { captureCover, enterWatchPage, unfoldCover } from './cover-motion.js';
import { applyHoverMode } from '../public/js/motion-prefs.js';
import { moveFocus } from './directional-focus.js';

const route = shallowRef(readRoute());
const activePage = computed(() => route.value.name === 'library' && route.value.tab === 'history' ? 'history' : route.value.name);
const downloads = ref(false);
const page = ref(null);
const ready = ref(false);
const firstView = ref(false);
const failed = ref(false);
const horizontal = ref(false);
const account = shallowRef(null);
const unread = ref(0);
const query = ref('');
const topbar = useTemplateRef('topbar');
const sideNavigation = useTemplateRef('sideNavigation');
const coverRoute = shallowRef(null);
const nativePages = {
  downloads: defineAsyncComponent(() => import('./DownloadsPage.vue')),
  home: HomePage, catalog: CatalogPage, schedule: SchedulePage, library: LibraryPage,
  profile: defineAsyncComponent(() => import('./ProfilePage.vue')),
  settings: defineAsyncComponent(() => import('./SettingsPage.vue')),
  watch: defineAsyncComponent(() => import('./WatchPage.vue')),
  cont: defineAsyncComponent(() => import('./ContinuePage.vue')),
  notifications: NotificationsPage, anime: TitlePage, character: CharacterPage, row: RowPage,
};
const palette = useTemplateRef('palette');
function searchFromPalette(value) {
  query.value = value;
  submitSearch();
}
let searchTimer;
let bellTimer;
let bellRun = 0;
let menuTarget = false;
let menuSwitch = null;
const compactMenu = ref(mobileMenu.matches);
let pendingCover;
let resolvingCover;
let cancelCover;

function rememberCover(event) {
  const source = captureCover(event);
  if (source) pendingCover = { source, at: performance.now() };
}

function clearCover() {
  cancelCover?.();
  cancelCover = null;
  coverRoute.value = null;
}

function setMenuLayout(next) {
  horizontal.value = next;
  document.body.classList.toggle('menu-h', next);
}

function cancelMenuSwitch() {
  const previous = menuSwitch;
  menuSwitch = null;
  previous?.animation?.cancel();
}

function slideMenu(job, entering) {
  const panel = horizontal.value ? topbar.value : sideNavigation.value?.$el;
  if (!panel) return;
  const bounds = panel.getBoundingClientRect();
  const outside = horizontal.value
    ? `0 ${-Math.ceil(bounds.bottom + 44)}px`
    : `${-Math.ceil(bounds.right + 2)}px 0`;
  const visible = { translate: '0 0' };
  const hidden = { translate: outside };
  job.animation = animateMotion(panel, entering ? [hidden, visible] : [visible, hidden],
    entering ? 310 : 240, { fill: 'both', easing: entering ? undefined : 'ease-in-out' });
  return job.animation?.finished.catch(() => {});
}

async function switchMenu() {
  const job = {};
  menuSwitch = job;
  while (menuSwitch === job && horizontal.value !== menuTarget) {
    await slideMenu(job, false);
    if (menuSwitch !== job) return;
    setMenuLayout(menuTarget);
    await nextTick();
    if (menuSwitch !== job) return;
    await slideMenu(job, true);
  }
  if (menuSwitch === job) menuSwitch = null;
}

function updateMenu() {
  const wasCompact = compactMenu.value;
  compactMenu.value = mobileMenu.matches;
  menuTarget = !compactMenu.value && menuMode() === 'h';
  if (!ready.value || compactMenu.value || wasCompact || reducedMotion.matches) {
    cancelMenuSwitch();
    setMenuLayout(menuTarget);
  } else if (!menuSwitch && menuTarget !== horizontal.value) {
    switchMenu();
  }
}

function syncRoute() {
  const next = readRoute();
  if (routeKey(next) === routeKey(route.value)) { normalizeLocation(next); return; }
  const picked = pendingCover;
  pendingCover = null;
  clearCover();
  const clicked = picked && performance.now() - picked.at < 1000 ? picked.source : null;
  const source = next.name === 'anime' && clicked?.id === next.id && !clicked.player
    ? clicked
    : next.name === 'watch' && clicked?.player && clicked.hash === location.hash
      ? clicked
      : next.name === 'watch' && route.value.name === 'cont' && resolvingCover?.aid === next.aid
        ? resolvingCover : null;
  resolvingCover = next.name === 'cont' && clicked?.player && clicked.hash === location.hash ? clicked : null;
  coverRoute.value = source;
  route.value = next;
  if (next.name === 'catalog') query.value = catalog.search;
  else if (document.activeElement?.id !== 'q') query.value = '';
  if (!['anime', 'watch'].includes(next.name)) document.title = 'Yoru — аниме онлайн';
  // Канонический публичный адрес тайтла в адресной строке; Back работает,
  // лишних записей истории не создаём (replaceState).
  normalizeLocation(next);
}

function prepareView(element) {
  if (ready.value) firstView.value = true;
  if (coverRoute.value?.player && element.dataset.page === 'watch') {
    element.dataset.watchEntrancePending = '';
  }
}

function enterView(element) {
  const source = coverRoute.value;
  if (!source) return;
  requestAnimationFrame(() => {
    delete element.dataset.watchEntrancePending;
    if (coverRoute.value !== source || !element.isConnected) return;
    const done = () => {
      if (coverRoute.value === source) coverRoute.value = null;
      cancelCover = null;
    };
    cancelCover = source.player
      ? enterWatchPage(source, element, done)
      : unfoldCover(source, element.querySelector('[data-title-cover]'), done);
  });
}

function leaveView(element) {
  retireView(element);
  if (coverRoute.value || resolvingCover) element.classList.add('cover-route-leave');
}

function submitSearch() {
  clearTimeout(searchTimer);
  const value = query.value.trim();
  const sameQuery = value === catalog.search;
  catalog.search = value;
  query.value = value;
  if (readRoute().name !== 'catalog') location.hash = 'catalog';
  else if (sameQuery && route.value.name === 'catalog') page.value?.refresh?.();
}

function queueSearch() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    if (query.value.trim() !== catalog.search) submitSearch();
  }, 400);
}
watch(() => catalog.search, (value) => {
  if (readRoute().name === 'catalog') query.value = value;
});

function onKeydown(event) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
  if (event.ctrlKey || event.metaKey) {
    if ((event.code === 'KeyK' || event.key.toLowerCase() === 'k') &&
        !event.target.closest?.('[role="dialog"], .poster-quick')) {
      event.preventDefault();
      clearTimeout(searchTimer);
      palette.value?.open(query.value);
    }
    return;
  }
  const target = event.target;
  if (target.closest?.('.pop, [contenteditable], textarea, select, [role="slider"]')) return;
  if (target.id === 'q' && event.key === 'Escape') {
    event.preventDefault();
    target.blur();
    return;
  }
  const leaveSearch = target.id === 'q' && event.key === 'ArrowDown';
  if (!leaveSearch && target.matches?.('input:not([type="checkbox"])')) return;
  const dialog = target.closest?.('[role="dialog"], .poster-quick');
  if (route.value.name === 'watch' || !event.key.startsWith('Arrow')) return;
  if (moveFocus(target, event.key, dialog || document)) event.preventDefault();
}

async function updateBell() {
  const run = ++bellRun;
  clearTimeout(bellTimer);
  let count = 0;
  try {
    count = loggedIn() && hasScope('messages') ? await unreadCount() : (await syncFeed()).unread;
  } catch { /* данные появятся при следующем обновлении */ }
  if (run !== bellRun) return;
  unread.value = count || 0;
  bellTimer = setTimeout(updateBell, 5 * 60e3);
}

function updateAccount() {
  account.value = loggedIn() ? state.auth.user : null;
  updateBell();
}

function onProgress() {
  const name = readRoute().name;
  if (name === route.value.name && ['home', 'library'].includes(name)) page.value?.refresh?.();
}

const bootstrap = () => fetch('/api/bootstrap', { cache:'no-store', signal:AbortSignal.timeout?.(15000) });
let refreshing = false;
async function onVisible() {
  if (!ready.value || document.visibilityState !== 'visible') return;
  if (refreshing) return;
  refreshing = true;
  try {
    const response = await bootstrap();
    if (response.status === 401) { location.href = '/login'; return; }
    if (!response.ok) return;
    const config = await response.json();
    downloads.value = config.downloads === true;
    if (state.guest) return;
    if (!config.me) { location.href = '/login'; return; }
    if (config.me.id !== state.me?.id) { location.reload(); return; }
    state.me = config.me;
    state.auth = config.auth;
  } catch { return; }
  finally { refreshing = false; }
  updateAccount();
  lib.syncProgress();
  lib.syncPrefs();
}

// До первого кадра задаём начальную ориентацию меню, затем применяем настройки аккаунта.
updateMenu();
onMounted(async () => {
  window.addEventListener('hashchange', syncRoute);
  window.addEventListener('popstate', syncRoute);
  window.addEventListener('click', rememberCover);
  window.addEventListener('yoru:menu', updateMenu);
  window.addEventListener('yoru:bell', updateBell);
  window.addEventListener('yoru:auth', updateAccount);
  window.addEventListener('yoru:progress', onProgress);
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('visibilitychange', onVisible);
  try {
    const response = await bootstrap();
    if (!response.ok) throw new Error('Не удалось получить настройки');
    const config = await response.json();
    const authed = !!config.me;
    downloads.value = config.downloads === true;
    state.site = config.site || state.site;
    state.shikiOrigin = config.shiki || state.shikiOrigin;
    state.auth = config.auth || { configured: false, loggedIn: false, expired: true, user: null, scope: '' };
    state.guest = !authed;
    if (authed && config.me) {
      state.me = config.me;
      store.useUser(config.me.id, config.me.appearance);
      void flushJournal();
      // One-time switch per account and browser. Later choices take precedence.
      if (!store.get('framedCoversV1', false)) {
        store.set('heroCover', 'card');
        store.set('titleCover', 'card');
        store.set('framedCoversV1', true);
      }
      useInitialScheme(config.me.appearance?.colorScheme);
    }
    applyHoverMode();
    applyTheme();
    applyMenu();
    applyBackground();
    applyMetadataIcons();
    applyCardSize();
    updateAccount();
    if (authed && state.auth.expired) {
      const link = state.me?.account?.login ? '#settings' : '/login';
      toast('Shikimori просит войти снова', { label: 'Войти', run: () => { location.href = link; } });
    } else if (authed && !token() && !sessionStorage.getItem('yoru.no365')) {
      sessionStorage.setItem('yoru.no365', '1');
      toast('Чтобы смотреть видео, добавьте свой токен Anime365', { label: 'Настройки', run: () => { location.hash = 'settings'; } });
    }
    if (authed) {
      if (loggedIn()) loadRates().catch(() => {});
      const progress = lib.syncProgress();
      const prefs = lib.syncPrefs();
      // Главная обновляется событием yoru:progress. Плееру нужны приоритеты озвучек.
      if (readRoute().name !== 'home') {
        await Promise.race([Promise.all([progress, prefs]), new Promise((resolve) => setTimeout(resolve, 1500))]);
      }
    }
    syncRoute();
    ready.value = true;
  } catch { failed.value = true; }
});

onUnmounted(() => {
  clearCover();
  cancelMenuSwitch();
  clearTimeout(searchTimer);
  clearTimeout(bellTimer);
  bellRun++;
  window.removeEventListener('hashchange', syncRoute);
  window.removeEventListener('popstate', syncRoute);
  window.removeEventListener('click', rememberCover);
  window.removeEventListener('yoru:menu', updateMenu);
  window.removeEventListener('yoru:bell', updateBell);
  window.removeEventListener('yoru:auth', updateAccount);
  window.removeEventListener('yoru:progress', onProgress);
  document.removeEventListener('keydown', onKeydown);
  document.removeEventListener('visibilitychange', onVisible);
});
</script>

<template>
  <SearchPalette ref="palette" @search="searchFromPalette" />
  <AppNavigation v-if="!horizontal" ref="sideNavigation" @account-menu="accountMenu($event.currentTarget, account, downloads)" :account="account" :compact="compactMenu" :active-page="activePage" :guest="state.guest" />
  <div class="main">
    <header ref="topbar" class="topbar">
      <BrandLogo v-if="horizontal" />
      <AppNavigation v-if="horizontal" :active-page="activePage" horizontal :guest="state.guest" />
      <form id="searchForm" class="search" role="search" @submit.prevent="submitSearch">
        <svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#search"/></svg>
        <label class="sr" for="q">Поиск аниме</label>
        <span v-if="!compactMenu" class="search-key" aria-hidden="true"><kbd>Ctrl</kbd><kbd>K</kbd></span>
        <input id="q" aria-keyshortcuts="Control+k Meta+k" v-model="query" type="search" autocomplete="off" @input="queueSearch"
          :placeholder="compactMenu ? 'Поиск' : horizontal ? 'Поиск аниме' : 'Найти аниме: «Фрирен», «Магическая битва», «Re:Zero»'">
      </form>
      <NavItem v-if="horizontal" name="settings" :active="route.name === 'settings'" horizontal />
      <NavItem name="notifications" aria-haspopup="menu" aria-expanded="false" @click="notificationMenu($event.currentTarget)" :active="activePage === 'notifications'" :unread="unread" horizontal />
      <button type="button" v-if="!compactMenu" id="me" class="me" :class="{ guest: !account }" aria-haspopup="menu" aria-expanded="false" @click="accountMenu($event.currentTarget, account, downloads)"
        :aria-label="account?.nickname || 'Войти в Yoru'" :title="account ? 'Профиль' : 'Войти в Yoru'">
        <img v-if="account?.avatar" :src="imgSrc(account.avatar, state.shikiOrigin)" alt="">
        <span v-else-if="account" class="me-initial" aria-hidden="true">{{ account.nickname?.trim().charAt(0).toUpperCase() || 'Y' }}</span>
        <span>{{ account?.nickname || 'Войти' }}</span>
      </button>
    </header>
    <Transition name="route-shift" mode="out-in" @before-leave="leaveView" @before-enter="prepareView" @enter="enterView">
      <section v-if="ready && state.guest && ['watch', 'library', 'cont', 'notifications', 'profile', 'settings'].includes(route.name)" id="view" class="section">
        <h1>Войдите через Shikimori</h1>
        <p>Гостю доступны главная, каталог и страницы тайтлов. Для видео, списков и синхронизации нужен вход.</p>
        <a class="btn primary" href="/login">Войти через Shikimori</a>
      </section>
      <main v-else-if="ready && (route.name === 'missing' || (route.name === 'downloads' && !downloads))" id="view" data-page="missing" tabindex="-1">
        <NotFound />
      </main>
      <component v-else-if="ready" :is="nativePages[route.name]" :key="pageKey(route)" ref="page" :route="route"
        v-bind="coverRoute && route.name === 'anime' ? { coverPreview: coverRoute.src }
          : coverRoute?.player && route.name === 'watch' ? { coverOpening: true } : {}" />
      <main v-else id="view" tabindex="-1">
        <div v-if="failed" class="section"><div class="empty"><h3>Сервер Yoru не отвечает</h3><p>Обновите страницу после запуска сервера.</p></div></div>
        <div v-else class="loading"><span class="spin" aria-label="Загрузка"></span></div>
      </main>
    </Transition>
    <footer v-if="firstView || failed" class="foot">Данные о тайтлах: <a href="https://shikimori.io" target="_blank" rel="noopener">Shikimori</a>. Видео: <a href="https://smotret-anime.org" target="_blank" rel="noopener">Anime365</a>. Баннеры: <a href="https://anilist.co" target="_blank" rel="noopener">AniList</a> и <a href="https://kitsu.app" target="_blank" rel="noopener">Kitsu</a>. Yoru — неофициальный клиент.</footer>
  </div>
  <PosterQuickActions v-if="ready" />
  <div id="toasts" class="toasts" aria-live="polite"></div>
</template>

