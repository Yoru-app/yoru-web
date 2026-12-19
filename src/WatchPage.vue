<script setup>
import NotFound from './NotFound.vue';
import { vActiveIndicator, vContentMotion } from './motion.js';
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { epWord, errorBlock, state, store } from '../public/js/core.js';
import { renderWatch } from '../public/js/views/watch.js';
import { KIND } from '../public/js/player.js';
import { epLabel, epShort } from '../public/js/api365.js';

const props = defineProps({ route: { type: Object, required: true }, coverOpening: Boolean });
const host = ref(null);
const screen = shallowRef(null);
const error = shallowRef(null);
const wide = shallowRef(store.get('watchWide', false));
const episodesOpen = shallowRef(false);
const fullscreen = shallowRef(false);
const kindsSeg = ref(null);
let active = true;
let sequence = 0;

const singleFilm = computed(() => {
  const data = screen.value;
  return data && data.episodes.length <= 1 &&
    (data.anime.kind === 'movie' || data.episode.episodeType === 'movie');
});
function label(episode) {
  if (episode.episodeType === 'movie' && screen.value.episodes.length > 1) {
    const films = screen.value.episodes.filter(item => item.episode.episodeType === 'movie');
    if (films.length > 1) return 'Фильм ' + (films.findIndex(item => item.episode.id === episode.id) + 1);
  }
  return epShort(episode) || epLabel(episode);
}
const episodeTitles = shallowRef({});
function localizedTitle(episode) {
  const n = Number(episode?.episodeInt);
  if (!Number.isInteger(n) || !/^(tv|episode|ona|ova)?$/i.test(episode?.episodeType || '')) return '';
  return episodeTitles.value[n] || '';
}
function titleOf(episode) {
  if (localizedTitle(episode)) return localizedTitle(episode);
  return episode?.episodeTitle || episode?.episodeFull || epLabel(episode) || '';
}

const titlesUrl = computed(() => {
  const data = screen.value;
  if (!data || !state.me?.tmdb || data.anime.kind === 'movie') return '';
  const count = data.episodes.reduce((max, { episode }) => {
    const n = Number(episode.episodeInt);
    return Number.isInteger(n) && n <= 10000 ? Math.max(n, max) : max;
  }, 0);
  if (!count) return '';
  return '/episode-titles?' + new URLSearchParams({
    mal: data.anime.id, aired: data.anime.airedOn || '', count,
  });
});
watch(titlesUrl, async (url, _, onCleanup) => {
  episodeTitles.value = {};
  if (!url) return;
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return;
    const titles = await response.json();
    if (controller.signal.aborted || !titles || typeof titles !== 'object') return;
    episodeTitles.value = titles;
    // Уже открытая панель принадлежит плееру. Сохраняем её фокус и прокрутку.
    const rows = host.value?.querySelectorAll('.vp-ep-row[data-eid]');
    if (rows?.length) {
      const byId = new Map(episodesData().items.map(item => [String(item.id), item.title]));
      for (const row of rows) {
        const name = row.querySelector('.vp-ep-name');
        if (!name) continue;
        name.textContent = row.title = byId.get(row.dataset.eid) || '';
        name.classList.toggle('long-name', name.textContent.length > 32);
      }
    }
  } catch { /* Оставляем подписи Anime365. */ }
});

const KIND_SHORT = { voice: 'Dub', sub: 'Sub', raw: 'Orig' };
const kindButtons = computed(() => (screen.value?.kinds || []).map((kind) => ({
  kind,
  full: KIND[kind] || kind,
  short: KIND_SHORT[kind] || KIND[kind] || kind,
  count: screen.value?.groups[kind]?.length || 0,
})));

watch([kindsSeg, kindButtons], ([seg], _, onCleanup) => {
  if (!seg) return;
  const mobile = matchMedia('(max-width: 760px), (pointer: coarse) and (max-width: 1100px)');
  let frame = 0;
  let observing = true;
  function measure() {
    frame = 0;
    if (!mobile.matches) {
      delete seg.dataset.fit;
      return;
    }
    const buttons = [...seg.querySelectorAll('button[data-kind]')];
    const style = getComputedStyle(seg);
    const inset = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const gaps = Math.max(0, buttons.length - 1) * (parseFloat(style.columnGap) || 0);
    for (const fit of ['full', 'compact', 'short']) {
      seg.dataset.fit = fit;
      const required = buttons.reduce((width, button) => width + button.getBoundingClientRect().width, gaps);
      if (required <= seg.clientWidth - inset + 0.5) break;
    }
  }
  function schedule() {
    if (observing && !frame) frame = requestAnimationFrame(measure);
  }
  const resize = new ResizeObserver(schedule);
  resize.observe(seg);
  resize.observe(seg.parentElement);
  mobile.addEventListener('change', schedule);
  document.fonts?.ready.then(schedule);
  schedule();
  onCleanup(() => {
    observing = false;
    cancelAnimationFrame(frame);
    resize.disconnect();
    mobile.removeEventListener('change', schedule);
  });
}, { flush: 'post' });

// Данные для панели серий внутри полноэкранного плеера и для обычного дока.
function episodesData() {
  const data = screen.value;
  if (!data) return null;
  return {
    aid: props.route.aid,
    countLabel: epWord(data.episodes.length),
    items: data.episodes.map(({ episode, percent, seen }) => ({
      id: episode.id,
      label: label(episode),
      film: episode.episodeType === 'movie',
      title: titleOf(episode),
      current: episode.id === props.route.eid,
      seen: !!seen,
      percent: percent || 0,
    })),
  };
}
function pickEpisode(eid) {
  if (!eid || eid === props.route.eid) return;
  state.forcePlay = true;
  location.hash = `watch-${props.route.aid}-${eid}`;
}

function toggleWide() {
  wide.value = !wide.value;
  episodesOpen.value = false;
  store.set('watchWide', wide.value);
}
function toggleEpisodes() {
  episodesOpen.value = !episodesOpen.value;
  if (episodesOpen.value) nextTick(() => {
    host.value?.querySelector('.side-ep[aria-current="true"]')?.focus({ preventScroll: true });
  });
}
function closeEpisodes(focusBack = false) {
  episodesOpen.value = false;
  host.value?.querySelector('[data-a="episodes"]')?.setAttribute('aria-expanded', 'false');
  if (focusBack) host.value?.querySelector('[data-a="episodes"]')?.focus({ preventScroll: true });
}
function onOutside(event) {
  if (fullscreen.value) return;
  if (episodesOpen.value && !event.target.closest('.side, [data-a="episodes"]')) closeEpisodes();
}
function onEscape(event) {
  if (event.key === 'Escape' && episodesOpen.value && !fullscreen.value) {
    event.preventDefault();
    closeEpisodes(true);
  }
}

function cleanup(keepFullscreen = false) {
  const dispose = state.cleanup;
  state.cleanup = null;
  if (dispose) dispose(keepFullscreen);
}

async function refresh() {
  const request = ++sequence;
  try {
    cleanup(!!screen.value);
    error.value = null;
    await renderWatch(props.route.aid, props.route.eid, host.value, async (data) => {
      if (!active || request !== sequence) return false;
      screen.value = data;
      // ID Anime365 открывает плеер, порядковый номер нужен для кадра TMDB.
      const number = Number(data.episode.episodeInt);
      if (Number.isInteger(number) && number > 0 && number <= 9999 &&
          /^(tv|episode|ona|ova)?$/i.test(data.episode.episodeType || '')) {
        history.replaceState(history.state, '', '/anime/' + props.route.aid + '/watch/' + props.route.eid + '/' + number);
      }
      await nextTick();
      return active && request === sequence;
    }, {
      get singleFilm() { return singleFilm.value; },
      isWide: () => wide.value,
      episodesOpen: () => episodesOpen.value,
      toggleWide,
      toggleEpisodes,
      closeEpisodes,
      episodesData,
      onEpisodePick: pickEpisode,
      onPlayerFsChange: (on) => { fullscreen.value = on; },
    });
  } catch (cause) {
    if (active && request === sequence) error.value = cause;
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', onOutside);
  document.addEventListener('keydown', onEscape);
  window.scrollTo({ top: 0, behavior: 'instant' });
  refresh();
});
watch(() => props.route.eid, refresh);
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onOutside);
  document.removeEventListener('keydown', onEscape);
  active = false;
  // Плеер: сохранение прогресса и выход из fullscreen делает player.destroy() внутри cleanup.
  cleanup();
});
</script>

<template>
  <main v-content-motion id="view" ref="host" data-page="watch" :data-cover-opening="coverOpening ? '' : undefined" tabindex="-1">
    <NotFound v-if="error?.code === 404" title="Серия не найдена" />
    <div v-else-if="error" v-html="errorBlock(error)" @click="(event) => event.target.closest('[data-retry-route]') && refresh()"></div>
    <div v-show="!error" class="watch" :class="{ 'watch-wide': wide, 'watch-film': singleFilm, 'watch-loading': !screen }">
      <div>
        <div id="vp"></div>
        <div v-if="!screen && !error" role="status">
          <span class="sr">Загрузка плеера</span>
          <div class="watch-placeholder skel" aria-hidden="true"></div>
        </div>
        <div v-if="screen" class="watch-bar">
          <div>
            <a class="watch-series" :href="`#anime-${route.aid}`">{{ screen.anime.title }}</a>
            <h1 class="watch-ep">{{ localizedTitle(screen.episode) || epLabel(screen.episode) }}</h1>
          </div>
          <div v-if="!singleFilm" class="ep-nav">
            <a class="btn ghost small" :href="screen.prev ? `#watch-${route.aid}-${screen.prev.id}` : undefined"
              :aria-disabled="!screen.prev || undefined">Предыдущая</a>
            <a class="btn primary small" :href="screen.next ? `#watch-${route.aid}-${screen.next.id}` : undefined"
              :aria-disabled="!screen.next || undefined">Следующая</a>
          </div>
        </div>
        <div v-if="screen" class="panel">
          <template v-if="screen.kinds.length">
            <div ref="kindsSeg" v-active-indicator id="kinds" class="seg" role="group" aria-label="Тип озвучки">
              <button v-for="button in kindButtons" :key="button.kind" type="button" :data-kind="button.kind" :aria-pressed="button.kind === screen.kind"
                :aria-label="[button.full, button.count].join(', ')">
                <span class="seg-label-full">{{ button.full }}</span><span class="seg-label-short" aria-hidden="true">{{ button.short }}</span><small>{{ button.count }}</small>
              </button>
            </div>
            <div id="trList" class="tr-list" role="group" aria-label="Переводы"></div>
          </template>
          <p v-else style="margin:0;color:var(--muted)">У этого эпизода пока нет переводов.</p>
        </div>
      </div>
      <Transition name="drawer-shift">
      <aside v-if="screen && !singleFilm" v-show="!wide || episodesOpen" :inert="wide && !episodesOpen" id="watchEpisodes" class="side" aria-label="Список серий">
        <div class="side-head"><h2>Серии</h2><p>{{ epWord(screen.episodes.length) }}</p>
          <button v-if="wide" class="icon-btn episode-close" type="button" aria-label="Закрыть список серий" @click="closeEpisodes(true)">
            <svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#x"/></svg>
          </button>
        </div>
        <div id="sideList" class="side-list">
          <a v-for="{ episode, percent, seen } in screen.episodes" :key="episode.id" class="side-ep" :class="{ seen, 'film-row': episode.episodeType === 'movie' }"
            :href="`#watch-${route.aid}-${episode.id}`" :aria-current="episode.id === route.eid ? 'true' : 'false'" :title="titleOf(episode)">
            <b>{{ label(episode) }}</b>
            <span>
              <span v-if="episode.episodeType !== 'movie'" class="vp-ep-name" :class="{ 'long-name': titleOf(episode).length > 32 }">{{ titleOf(episode) }}</span>
              <small>{{ seen ? 'Просмотрено' : percent ? `Остановлено на ${percent}%` : '' }}</small>
              <div v-if="percent && !seen" class="bar"><i :style="{ width: `${percent}%` }"></i></div>
            </span>
          </a>
        </div>
      </aside>
      </Transition>
    </div>
  </main>
</template>

<style scoped>
#kinds .seg-label-short { display: none; }
@media (max-width: 760px), (pointer: coarse) and (max-width: 1100px) {
  #kinds { box-sizing: border-box; max-width: 100%; flex-wrap: nowrap; overflow-x: auto; }
  #kinds button { flex: 0 0 auto; white-space: nowrap; padding-inline: 12px; }
  #kinds[data-fit="compact"] button, #kinds[data-fit="short"] button { font-size: 12px; }
  #kinds[data-fit="short"] .seg-label-full { display: none; }
  #kinds[data-fit="short"] .seg-label-short { display: inline; }
}
.ep-nav [aria-disabled="true"] { opacity: .4; pointer-events: none; }
.watch { position: relative; width: 100%; }
:global(body.menu-h .watch) { padding-top: 1vw; }
.watch-loading .sr { position: absolute; }
.watch-placeholder { aspect-ratio: 16 / 9; min-width: 0; border-radius: var(--r-lg); }
.watch:not(.watch-wide) {
  max-width: calc(min(960px, max(480px, (100svh - 180px) * 16 / 9)) + 352px + 2 * var(--pad));
  margin-inline: auto;
  grid-template-columns: minmax(0, 1fr) 328px;
}
.watch.watch-film:not(.watch-wide) {
  grid-template-columns: minmax(0, 1fr);
  max-width: calc(min(960px, max(480px, (100svh - 180px) * 16 / 9)) + 2 * var(--pad));
}
.watch-wide { grid-template-columns: minmax(0, 1fr); }
.watch-wide .side {
  position: absolute;
  top: 20px;
  right: calc(var(--pad) + 16px);
  z-index: 12;
  width: min(360px, calc(100% - 2 * var(--pad) - 32px));
  max-height: min(460px, 60svh);
  box-shadow: 0 18px 50px #0009;
}
.watch-wide :deep(.vp:not(.fs)) { max-height: 80svh; }
.side-head { position: relative; }
.episode-close { position: absolute; right: 12px; top: 12px; width: 32px; height: 32px; }
.episode-close svg { width: 17px; height: 17px; }
@media (max-width: 1100px) {
  .watch:not(.watch-wide) { grid-template-columns: minmax(0, 1fr); max-width: 1000px; }
}
</style>
