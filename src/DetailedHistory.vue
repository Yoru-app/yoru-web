<script setup>
import { ref, shallowRef, computed, onMounted, onUnmounted, watch } from 'vue';
import HistoryCalendar from './HistoryCalendar.vue';
import { RecentMap, metadata } from '../public/js/requests.js';
import { historyRows } from '../public/js/watch-journal.js';
import { vCardEntrance } from './card-entrance.js';
import { lib } from '../public/js/api365.js';
import { wideCard, loadEpisodeStills } from '../public/js/components.js';
import { bannerHTML } from '../public/js/art.js';
import { state, relTime } from '../public/js/core.js';

const props = defineProps({ history: Array, positions: Object });
const emit = defineEmits(['refresh']);
const detailed = ref(false);
const historyGrid = ref(null);
function regularCard(item) {
  const percent = lib.pct(item.eid, props.positions);
  const at = relTime(new Date(item.at).toISOString());
  return wideCard(item.anime, { href: `#watch-${item.aid}-${item.eid}`, kicker: item.ep,
    episode: item.n,
    sub: percent ? `Просмотрено ${percent}%, ${at}` : at, progress: percent, action: true });
}

const rows = shallowRef([]);
const title = ref('');
const savedRange = ref([]);
const range = computed(() => detailed.value ? savedRange.value : []);
const regular = computed(() => props.history.filter(item =>
  (item.anime.title || '').toLowerCase().includes(title.value.trim().toLowerCase())));
watch([historyGrid, regular], ([grid], _, cleanup) => {
  if (!grid || !state.me?.tmdb) return;
  const controller = new AbortController();
  cleanup(() => controller.abort());
  void loadEpisodeStills(grid, controller.signal);
}, { flush: 'post' });
const inRange = day => !range.value.length || (day >= range.value[0] && day <= range.value.at(-1));
const limit = ref(30);
const cards = ref({});
const error = ref(false);
const busy = ref(false);
const layout = ref(localStorage.getItem('yoru-history-layout') === 'grid' ? 'grid' : 'list');
const regularLayout = ref(localStorage.getItem('yoru-regular-layout') === 'list' ? 'list' : 'grid');
watch(regularLayout, value => localStorage.setItem('yoru-regular-layout', value));
const currentLayout = computed({
  get: () => detailed.value ? layout.value : regularLayout.value,
  set: value => { if (detailed.value) layout.value = value; else regularLayout.value = value; }
});
const stackEpisodes = ref(localStorage.getItem('yoru-history-stack') === 'true');
const dayKey = ms => {
  const d = new Date(ms);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
};
const clock = ms => new Date(ms).toLocaleTimeString('ru', { hour:'2-digit', minute:'2-digit' });
const heading = key => new Date(key + 'T12:00').toLocaleDateString('ru', { day:'numeric', month:'long', year:'numeric' });
function duration(ms) {
  const m = Math.floor(ms / 60000);
  return m >= 60 ? Math.floor(m/60) + ' ч ' + m%60 + ' мин' : m ? m + ' мин' : Math.floor(ms/1000) + ' с';
}
const sum = list => duration(list.reduce((ms,x) => ms+x.ms, 0));
const matching = computed(() => rows.value.filter(x => x.title.toLowerCase().includes(title.value.trim().toLowerCase())));
const stats = computed(() => {
  if (range.value.length === 2) {
    const sessions = matching.value.filter(x => inRange(dayKey(x.start)));
    return [sum(sessions), new Set(sessions.map(x => dayKey(x.start))).size, new Set(sessions.map(x => x.aid)).size];
  }
  const day = range.value[0] || dayKey(Date.now());
  return [1,7,30].map(n => {
    const start = new Date(day + 'T00:00');
    start.setDate(start.getDate()-n+1);
    return sum(matching.value.filter(x => x.start >= start && dayKey(x.start) <= day));
  });
});
const daily = computed(() => {
  const totals = new Map();
  for (const x of matching.value) {
    const day = dayKey(x.start);
    totals.set(day, (totals.get(day) || 0) + x.ms);
  }
  return totals;
});
watch(layout, value => localStorage.setItem('yoru-history-layout', value));
watch(stackEpisodes, value => localStorage.setItem('yoru-history-stack', String(value)));
const timeline = computed(() => {
  const result = [];
  // Сервер возвращает сеансы от новых к старым. Сначала собираем весь ряд,
  // чтобы поиск и граница страницы не меняли последовательность просмотров.
  for (const x of rows.value) {
    const group = result.at(-1);
    const newer = group?.oldest;
    const day = dayKey(x.start);
    const adjacent = group && group.day === day && group.aid === x.aid;
    const repeat = adjacent && newer.eid === x.eid && newer.start - x.end <= 5 * 60000;
    const previous = adjacent && stackEpisodes.value && x.n > 0 && newer.n === x.n + 1;
    if (repeat || previous) {
      group.oldest = x;
      group.start = x.start;
      group.end = Math.max(group.end, x.end);
      group.ms += x.ms;
      group.devices.add(x.device);
      if (x.voice) group.voices.add(x.voice);
      if (previous) group.range = true;
    } else {
      result.push({ ...x, day, oldest:x, range:false, devices:new Set([x.device]),
        voices:new Set(x.voice ? [x.voice] : []) });
    }
  }
  const query = title.value.trim().toLowerCase();
  return result.filter(x => inRange(x.day) && x.title.toLowerCase().includes(query));
});
const shown = computed(() => detailed.value ? timeline.value.slice(0,limit.value) : []);
const groups = computed(() => {
  const result = new Map();
  for (const x of shown.value) {
    if (!result.has(x.day)) result.set(x.day, []);
    result.get(x.day).push(x);
  }
  return [...result];
});
function episode(x) {
  return x.range ? `Серии ${x.oldest.n}–${x.n}` : x.ep || (x.n ? 'Серия ' + x.n : 'Фильм');
}
function timing(x) {
  const start = clock(x.start), end = clock(x.end);
  return (start === end ? start : start + ' – ' + end) + ' · ' + duration(x.ms);
}
function details(x) {
  return ['Устройство: ' + [...x.devices].join(', '), ...x.voices].join(' · ');
}
function historyCard(x) {
  return wideCard({ id:x.aid, title:x.title, poster:x.poster }, {
    href: `#watch-${x.aid}-${x.eid}`, kicker:episode(x), action:true,
    still: x.range ? null : cards.value[x.id]?.still,
    sub: x.range ? `Серия ${x.n} · ${x.pct}%` : `Просмотрено ${x.pct}%`, progress:x.pct
  });
}
watch([range,title,stackEpisodes], () => { limit.value = 30; });
const cache = new RecentMap(80);
watch(shown, async (items, _, cleanup) => {
  let cancelled = false;
  const controller = new AbortController();
  cleanup(() => { cancelled = true; controller.abort(); });
  for (const x of items) {
    if (cancelled) return;
    if (!x.n || x.range) continue;
    const from = Math.floor((x.n-1)/50)*50+1;
    const params = new URLSearchParams({mal:x.aid,aired:x.aired,from,count:from+49}).toString();
    if (!cache.has(params)) {
      try {
        const r = await metadata('/episode-cards?' + params, state.me?.id, {signal:controller.signal,priority:'low'});
        if (cancelled || !r.ok) continue;
        cache.set(params, JSON.parse(r.text));
      } catch { continue; }
    }
    const page = cache.get(params);
    cards.value[x.id] = page?.[x.n];
  }
});
async function load() {
  if (busy.value || !state.me) return;
  busy.value = true;
  try { rows.value = await historyRows(); error.value = false; }
  catch { error.value = true; }
  finally { busy.value = false; }
}
onMounted(() => { load(); window.addEventListener('focus',load); });
onUnmounted(() => window.removeEventListener('focus',load));
</script>

<template>
  <section class="journal" aria-label="История просмотра">
    <div class="history-panel">
      <div class="tools">
        <label class="history-search">
          <svg class="yl" aria-hidden="true" viewBox="0 0 24 24"><use href="/yoru-icons.svg#search"/></svg>
          <input v-model="title" type="search" aria-label="Фильтр по тайтлу" placeholder="Название аниме">
        </label>
        <HistoryCalendar v-model="savedRange" :daily="daily" :disabled="!detailed" />
        <button class="btn ghost small" :disabled="busy" @click="emit('refresh'); load()">Обновить</button>
      </div>
      <dl class="totals">
        <div v-for="(label,i) in range.length === 2 ? ['За период','Дней просмотра','Тайтлов'] : ['За день','За 7 дней','За 30 дней']" :key="label">
          <dt>{{ label }}</dt><dd>{{ !state.me || error || (busy && !rows.length) ? '—' : stats[i] }}</dd>
        </div>
      </dl>
      <div class="view-tools" aria-label="Вид истории">
        <button class="mode" role="switch" aria-label="Подробная история" :aria-checked="detailed" :disabled="!state.me" @click="detailed=!detailed">
          <i aria-hidden="true"></i>{{ detailed ? 'Подробная' : 'Обычная' }}
        </button>
        <button class="mode" role="switch" :disabled="!detailed" :aria-checked="detailed && stackEpisodes" @click="stackEpisodes=!stackEpisodes">
          <i aria-hidden="true"></i>Объединять серии
        </button>
        <div class="layout" role="group" aria-label="Отображение истории">
          <button v-for="[value,label,icon] in [['list','Список','list'],['grid','Сетка','layout-grid']]" :key="value"
            class="btn ghost small" :aria-pressed="currentLayout===value" @click="currentLayout=value">
            <svg class="yl" aria-hidden="true" viewBox="0 0 24 24"><use :href="'/yoru-icons.svg#'+icon"/></svg>{{ label }}
          </button>
        </div>
      </div>
      <p v-if="error" role="alert">Подробная история и статистика недоступны. Попробуйте обновить.</p>
    </div>
    <div class="history-body">
      <template v-if="!detailed">
        <div v-if="regular.length" ref="historyGrid" v-card-entrance="'history'" :class="currentLayout==='grid' ? 'wide-grid' : 'regular-list'">
          <div v-for="item in regular" :key="item.eid" class="history-card" v-html="regularCard(item)"></div>
        </div>
        <p v-else-if="title.trim()">По вашему запросу ничего не найдено.</p>
        <div v-else class="empty"><h3>Здесь появятся начатые серии</h3><p>Включите любую серию, и она будет ждать вас здесь с того же места.</p><a class="btn primary" href="#catalog">Выбрать аниме</a></div>
      </template>
      <p v-else-if="busy && !rows.length">Загружаем историю…</p>
      <template v-else-if="!error || rows.length">
      <p v-if="!timeline.length">{{ rows.length ? 'За этот период ничего не найдено.' : 'Здесь появятся просмотры после обновления приложений.' }}</p>
      <section v-for="[day,items] in groups" :key="day">
        <h3>{{ heading(day) }} <small> · {{ duration(daily.get(day) || 0) }}</small></h3>
        <div v-if="layout==='grid'" class="wide-grid">
          <article v-for="x in items" :key="x.id">
            <div v-html="historyCard(x)"></div>
            <div class="caption">
              <strong>{{ timing(x) }}</strong>
              <span v-if="!x.range && cards[x.id]?.title">{{ cards[x.id].title }}</span>
              <small>{{ details(x) }}</small>
            </div>
          </article>
        </div>
        <div v-else class="journal-list">
          <a v-for="x in items" :key="x.id" :href="'#watch-'+x.aid+'-'+x.eid" class="session">
            <div class="frame" aria-hidden="true">
              <div class="wcard" v-html="bannerHTML({id:x.aid,poster:x.poster}, 'bn', true, x.range ? null : cards[x.id]?.still)"></div>
              <span class="wide-bar"><i :style="{width:x.pct+'%'}"></i></span>
            </div>
            <div class="copy">
              <strong>{{ timing(x) }}</strong>
              <b>{{ x.title }}</b>
              <span>{{ [episode(x), !x.range && cards[x.id]?.title].filter(Boolean).join(' · ') }}</span>
              <small>{{ details(x) }} · {{ x.range ? 'Серия ' + x.n + ' · ' : '' }}{{ x.pct }}%</small>
            </div>
          </a>
        </div>
      </section>
      <button v-if="timeline.length > limit" class="btn ghost" @click="limit+=30">Показать ещё</button>
    </template>
    </div>
  </section>
</template>

<style scoped>
.journal { min-width:0; grid-template-columns:minmax(0,1fr); display:grid; gap:20px; }
.history-panel { display:grid; gap:14px; padding:16px 20px; background:var(--night-2); border:1px solid var(--line); border-radius:var(--r-lg); min-width:0; }
.tools,.view-tools,.layout,.mode,.history-search,.session { display:flex; align-items:center; gap:10px; }
.tools,.view-tools { flex-wrap:wrap; }
.history-search { flex:1 1 200px; border:1px solid var(--line); background:var(--night); color:var(--muted); border-radius:14px; padding:0 14px; min-width:0; }
.history-search:focus-within { border-color:var(--lantern); }
.history-search svg { width:18px; height:18px; flex:none; }
.history-search input { width:100%; min-width:0; background:none; border:none; color:var(--text); padding:0; height:42px; outline:none; }
.tools :deep(.date-trigger) { height:44px; background:var(--night); }
.tools :deep(.date-trigger:disabled) { opacity:.55; }
.totals { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); margin:0; border:1px solid var(--line); border-radius:14px; background:color-mix(in srgb,var(--night-3) 50%,var(--night-2)); }
.totals div { padding:14px 22px; }
.totals div + div { border-inline-start:1px solid var(--line); }
dt { color:var(--muted); font-size:13px; }
dd { margin:6px 0 0; font:600 clamp(21px,2vw,28px)/1.15 var(--display); font-variant-numeric:tabular-nums; color:var(--text); }
.view-tools { column-gap:22px; }
.mode { font-size:14px; font-weight:500; min-height:36px; }
.mode:disabled { opacity:.5; cursor:default; }
.mode:enabled:is(:hover,:focus-visible) { color:var(--accent-text); }
.mode i { background:var(--night-3); box-shadow:inset 0 0 0 1px var(--line); border-radius:99px; padding:4px; width:38px; flex:none; }
.mode i::before { content:''; display:block; background:var(--text); width:15px; height:15px; border-radius:50%; transition:transform .16s; }
.mode[aria-checked=true] i { background:var(--foil,var(--lantern)); }
.mode[aria-checked=true] i::before { background:var(--lantern-ink); transform:translateX(15px); }
.layout { margin-left:auto; }
.layout button[aria-pressed=true] { border-color:var(--lantern); color:var(--accent-text); background:var(--night-3); }
.history-body { background:var(--night); padding:clamp(12px,2vw,24px); border-radius:var(--r-lg) var(--r-lg) 0 0; display:grid; grid-template-columns:minmax(0,1fr); align-content:start; gap:24px; min-height:40vh; }
.history-body h3,.history-body > .wide-grid { margin:0; }
.history-card { display:contents; }
.regular-list { display:grid; gap:16px; }
.regular-list :deep(.wcard) { display:flex; align-items:center; gap:16px; aspect-ratio:auto; background:none; }
.regular-list :deep(.bn) { position:static; width:36%; max-width:380px; height:auto; aspect-ratio:16/7; border-radius:var(--r-md); transform:none; }
.regular-list :deep(.wide-body) { position:static; flex:1; min-width:0; padding:0; gap:6px; color:var(--text); }
.regular-list :deep(.wide-sub) { color:var(--muted); }
.regular-list :deep(.wide-bar) { width:min(36%,380px); }
.regular-list :deep(.wide-shade),.regular-list :deep(.wide-play),.regular-list :deep(.wcard)::before { display:none; }
.regular-list :deep(.wcard:is(:hover,:focus-visible) .wide-title) { color:var(--accent-text); }
@media(max-width:700px) {
  .history-panel { padding:12px; gap:10px; }
  .history-search { flex-basis:100%; }
  .totals div { padding:12px 7px; }
  dt { font-size:11px; }
  dd { font-size:clamp(14px,3.8vw,20px); }
  .mode { gap:6px; font-size:12px; }
  .view-tools { gap:6px 12px; justify-content:space-between; }
  .layout { width:100%; }
  .layout button { flex:1; }
  .regular-list :deep(.wcard) { gap:10px; }
  .history-body .wide-grid { grid-template-columns:minmax(0,1fr); }
}
.journal-list { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; }
.journal-list,.wide-grid { margin-top:12px; }
article,section { min-width:0; }
.caption { display:grid; gap:3px; margin:9px 4px 0; font-size:14px; overflow-wrap:break-word; }
.caption span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
strong { color:var(--accent-text); }
small { color:var(--muted); font-weight:400; }
.session { gap:clamp(14px,2vw,26px); color:var(--text); min-width:0; }
.copy { display:grid; gap:7px; min-width:0; overflow-wrap:anywhere; }
.copy b { font-size:clamp(16px,1.3vw,19px); }
.copy span { color:var(--muted); }
.session:is(:hover,:focus-visible) .copy b { color:var(--accent-text); }
.frame { position:relative; flex:0 0 min(36%,380px); overflow:hidden; border-radius:var(--r-md); }
.session:is(:hover,:focus-visible) .frame :deep(.bn) { transform:scale(1.04); }
@media(max-width:600px){
  .journal { font-size:14px; }
  .tools { gap:7px; }
  .session { align-items:flex-start; gap:12px; }
  .frame { flex-basis:38%; border-radius:9px; }
  .frame .wcard { border-radius:inherit; }
  .copy { gap:4px; }
  .copy b { font-size:15px; }
}
</style>
