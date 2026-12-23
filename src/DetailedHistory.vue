<script setup>
import { ref, shallowRef, computed, onMounted, onUnmounted, watch } from 'vue';
import HistoryCalendar from './HistoryCalendar.vue';
import { RecentMap, metadata } from '../public/js/requests.js';
import { historyRows } from '../public/js/watch-journal.js';
import { wideCard } from '../public/js/components.js';
import { bannerHTML } from '../public/js/art.js';
import { state } from '../public/js/core.js';

const rows = shallowRef([]);
const title = ref('');
const range = ref([]);
const inRange = day => !range.value.length || (day >= range.value[0] && day <= range.value.at(-1));
const limit = ref(30);
const cards = ref({});
const error = ref(false);
const busy = ref(false);
const layout = ref(localStorage.getItem('yoru-history-layout') === 'grid' ? 'grid' : 'list');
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
const shown = computed(() => timeline.value.slice(0,limit.value));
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
  if (busy.value) return;
  busy.value = true;
  try { rows.value = await historyRows(); error.value = false; }
  catch { error.value = true; }
  finally { busy.value = false; }
}
onMounted(() => { load(); window.addEventListener('focus',load); });
onUnmounted(() => window.removeEventListener('focus',load));
</script>

<template>
  <section class="journal" aria-label="Подробная история">
    <div class="tools">
      <input v-model="title" type="search" aria-label="Фильтр по тайтлу" placeholder="Название аниме">
      <HistoryCalendar v-model="range" :daily="daily" />
      <button class="btn ghost small" :disabled="busy" @click="load">Обновить</button>
    </div>
    <p v-if="error" role="alert">История недоступна. Проверьте подключение и версию сервера Yoru.</p>
    <p v-else-if="busy && !rows.length">Загружаем историю…</p>
    <template v-else>
      <div class="totals">
        <div v-for="(label,i) in range.length === 2 ? ['За период','Дней просмотра','Тайтлов'] : ['За день','За 7 дней','За 30 дней']" :key="label"><small>{{ label }}</small><strong>{{ stats[i] }}</strong></div>
      </div>
      <div class="view-tools" aria-label="Вид истории">
        <button class="btn ghost small" :aria-pressed="stackEpisodes" @click="stackEpisodes=!stackEpisodes">Объединять серии</button>
        <button class="btn ghost small" :aria-pressed="layout==='list'" @click="layout='list'">Список</button>
        <button class="btn ghost small" :aria-pressed="layout==='grid'" @click="layout='grid'">Сетка</button>
      </div>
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
  </section>
</template>

<style scoped>
.journal { min-width:0; grid-template-columns:minmax(0,1fr); display:grid; gap:20px; }
.tools,.totals,.session { display:flex; align-items:center; gap:12px; }
.view-tools { display:flex; gap:8px; flex-wrap:wrap; }
.view-tools button[aria-pressed=true] { border-color:var(--lantern); color:var(--accent-text); background:var(--night-3); }
.view-tools button:first-child { margin-right:auto; }
.journal-list { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; }
.journal-list,.wide-grid { margin-top:12px; }
article,section { min-width:0; }
.caption { display:grid; gap:3px; margin:9px 4px 0; font-size:14px; overflow-wrap:break-word; }
.caption span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.tools { flex-wrap:wrap; }
input,.totals>div { border-radius:14px; border:1px solid var(--line); background:var(--night-2); color:var(--text); padding:12px; min-width:0; }
input[type=search] { flex:1 1 210px; }
.totals>div { flex:1; display:grid; gap:6px; }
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
  .totals,.tools { gap:7px; }
  .totals>div { padding:8px; }
  .session { align-items:flex-start; gap:12px; }
  .frame { flex-basis:38%; border-radius:9px; }
  .frame .wcard { border-radius:inherit; }
  .copy { gap:4px; }
  .copy b { font-size:15px; }
}
</style>
