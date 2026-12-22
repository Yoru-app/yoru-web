<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import { historyRows } from '../public/js/watch-journal.js';
import { imgSrc } from '../public/js/core.js';

const rows = ref([]);
const title = ref('');
const date = ref('');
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
  const day = date.value || dayKey(Date.now());
  return [1,7,30].map(n => {
    const start = new Date(day + 'T00:00');
    start.setDate(start.getDate()-n+1);
    return sum(matching.value.filter(x => x.start >= start && dayKey(x.start) <= day));
  });
});
const filtered = computed(() => matching.value.filter(x => !date.value || date.value === dayKey(x.start)));
const shown = computed(() => filtered.value.slice(0,limit.value));
const displayGroups = computed(() => {
  if (!stackEpisodes.value) return shown.value.map(x => ({ key:x.id, title:x.title, items:[x] }));
  const result = [];
  for (const x of shown.value) {
    const prev = result[result.length - 1];
    if (prev && prev.aid === x.aid && dayKey(prev.items[0].start) === dayKey(x.start)) prev.items.push(x);
    else result.push({ key:x.id, aid:x.aid, title:x.title, items:[x] });
  }
  return result;
});
const groups = computed(() => {
  const result = new Map();
  for (const x of shown.value) {
    const day = dayKey(x.start);
    if (!result.has(day)) result.set(day, []);
    result.get(day).push(x);
  }
  return [...result];
});
watch([date,title], () => { limit.value = 30; });
const cache = new Map();
watch(shown, async (items, _, cleanup) => {
  let cancelled = false;
  cleanup(() => { cancelled = true; });
  for (const x of items) {
    if (cancelled) return;
    if (!x.n) continue;
    const from = Math.floor((x.n-1)/50)*50+1;
    const params = new URLSearchParams({mal:x.aid,aired:x.aired,from,count:from+49}).toString();
    if (!cache.has(params)) cache.set(params, fetch('/episode-cards?' + params)
      .then(r => r.ok ? r.json() : {}).catch(() => ({})));
    const page = await cache.get(params);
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
      <input v-model="date" type="date" aria-label="Дата просмотра">
      <button class="btn ghost small" :disabled="busy" @click="load">Обновить</button>
    </div>
    <p v-if="error" role="alert">История недоступна. Проверьте подключение и версию сервера Yoru.</p>
    <p v-else-if="busy && !rows.length">Загружаем историю…</p>
    <template v-else>
      <div class="totals">
        <div v-for="(label,i) in ['За день','За 7 дней','За 30 дней']" :key="label"><small>{{ label }}</small><strong>{{ stats[i] }}</strong></div>
      </div>
      <div class="view-tools" aria-label="Вид истории">
        <button class="btn ghost small" :aria-pressed="stackEpisodes" @click="stackEpisodes=!stackEpisodes;localStorage.setItem('yoru-history-stack',String(stackEpisodes))">{{ stackEpisodes ? 'По сериям' : 'Собирать серии' }}</button>
        <button class="btn ghost small" :aria-pressed="layout==='list'" @click="layout='list';localStorage.setItem('yoru-history-layout',layout)">Список</button>
        <button class="btn ghost small" :aria-pressed="layout==='grid'" @click="layout='grid';localStorage.setItem('yoru-history-layout',layout)">Сетка</button>
      </div>
      <p v-if="!filtered.length">{{ rows.length ? 'За этот период ничего не найдено.' : 'Здесь появятся просмотры после обновления приложений.' }}</p>
      <section v-for="[day] in groups" :key="day">
        <h3>{{ heading(day) }} <small> · {{ sum(filtered.filter(x => dayKey(x.start) === day)) }}</small></h3>
        <div class="entries" :class="layout">
          <article v-for="group in displayGroups.filter(g => dayKey(g.items[0].start) === day)" :key="group.key" class="history-group">
            <header v-if="stackEpisodes && group.items.length > 1" class="stack-head"><b>{{ group.title }}</b><small>{{ group.items.length }} сеанса · {{ sum(group.items) }}</small></header>
            <a v-for="x in group.items" :key="x.id" :href="'#watch-'+x.aid+'-'+x.eid" class="session">
              <div class="frame"><img v-if="cards[x.id]?.still || x.poster" :src="imgSrc(cards[x.id]?.still || x.poster)" alt="" loading="lazy" data-cover></div>
              <div class="copy">
                <strong>{{ x.ms < 60000 ? `${clock(x.start)} · +${duration(x.ms)}` : `${clock(x.start)} – ${clock(x.end)} · ${duration(x.ms)}` }}</strong>
                <b>{{ group.items.length > 1 ? group.title : x.title }}</b>
                <span>{{ [x.ep,cards[x.id]?.title].filter(Boolean).join(' · ') }}</span>
                <small><span class="device">Устройство: {{ x.device || 'Неизвестно' }}</span>{{ x.voice ? ` · ${x.voice}` : '' }}{{ ` · ${x.pct}%` }}</small>
              </div>
            </a>
          </article>
        </div>
      </section>
      <button v-if="filtered.length > limit" class="btn ghost" @click="limit+=30">Показать ещё</button>
    </template>
  </section>
</template>

<style scoped>
.journal { max-width: 1000px; display:grid; gap:20px; }
.tools,.totals,.session { display:flex; align-items:center; gap:12px; }
.view-tools { display:flex; gap:8px; flex-wrap:wrap; }
.entries { display:grid; gap:10px; }
.entries.grid { grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr)); }
.history-group { min-width:0; display:grid; gap:7px; }
.stack-head { display:flex; justify-content:space-between; align-items:center; gap:12px; padding:4px 3px; }
.stack-head b { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.entries .history-group:has(.stack-head) { padding:10px; border:1px solid var(--line); border-radius:16px; background:var(--night-2); }
.tools { flex-wrap:wrap; }
input,.session,.totals>div { border-radius:14px; border:1px solid var(--line); background:var(--night-2); color:var(--text); padding:12px; min-width:0; }
input[type=search] { flex:1 1 210px; }
.totals>div { flex:1; display:grid; gap:6px; }
strong { color:var(--accent-text); }
small { color:var(--muted); font-weight:400; }
.session { gap:18px; }
.session:is(:hover,:focus-visible) { background:var(--night-3); border-color:var(--lantern); }
.copy { display:grid; gap:4px; min-width:0; overflow-wrap:anywhere; }
.device { color:var(--text); }
.frame { width:clamp(112px,25%,208px); flex:none; aspect-ratio:16/9; border-radius:9px; overflow:hidden; background:url('/brand/wide-placeholder.png') center / cover; }
img { width:100%; height:100%; object-fit:cover; }
@media(max-width:600px){ .journal { font-size:14px; } .totals,.session,.tools { gap:7px; } .session,.totals>div { padding:8px; } .frame { width:31%; } .entries.grid { grid-template-columns:1fr; } }
</style>
