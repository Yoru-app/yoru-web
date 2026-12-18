<script>
const cache = new Map();
</script>
<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { state } from '../public/js/core.js';
import { rest } from '../public/js/shiki.js';

const userId = state.auth.user.id;
const months = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
const calendar = new Intl.DateTimeFormat('sv-SE', {year:'numeric', month:'2-digit', timeZone:'Europe/Moscow'});
function monthKey(date) {
  const parts = calendar.formatToParts(date);
  return parts.find(p=>p.type==='year').value + '-' + parts.find(p=>p.type==='month').value;
}
const now = monthKey(new Date());
const year = +now.slice(0,4);
const counts = ref({});
const selected = ref('');
const busy = ref(false);
const error = ref('');
const peak = computed(() => Math.max(1,...Object.values(counts.value)));
const years = computed(() => {
  const oldest = Math.min(year,...Object.keys(counts.value).map(k=>+k.slice(0,4)));
  return Array.from({length:year-oldest+1},(_,i)=>year-i);
});
const key = (y,m) => y + '-' + String(m+1).padStart(2,'0');
const describe = k => months[+k.slice(5)-1] + ' ' + k.slice(0,4) + ' · Событий: ' + (counts.value[k] || 0);
const amount = k => counts.value[k] ? 14 + 86*Math.sqrt(counts.value[k]/peak.value) + '%' : '0%';
const seen = new Set();
let page = 1, stopped = false;
async function load() {
  const saved = cache.get(userId);
  if (saved && Date.now()-saved.at < 600000) {
    counts.value = saved.counts;
    return;
  }
  busy.value = true;
  error.value = '';
  try {
    while (!stopped) {
      const rows = await rest('/users/' + userId + '/history?target_type=Anime&limit=100&page=' + page);
      if (stopped) return;
      if (!Array.isArray(rows)) throw new Error();
      const next = {...counts.value};
      const before = seen.size;
      // Some responses include the first entry of the following page.
      for (const row of rows) {
        const date = Date.parse(row.created_at);
        if (!Number.isFinite(date) || seen.has(row.id)) continue;
        seen.add(row.id);
        const month = monthKey(date);
        next[month] = (next[month] || 0) + 1;
      }
      counts.value = next;
      if (rows.length < 100) {
        cache.set(userId,{counts:next,at:Date.now()});
        break;
      }
      if (before === seen.size) throw new Error();
      page++;
      await new Promise(resolve => setTimeout(resolve, 750));
    }
  } catch {
    error.value = seen.size ? 'Загружена только часть истории.' : 'История Shikimori недоступна.';
  } finally { busy.value = false; }
}
onMounted(load);
onBeforeUnmount(() => { stopped = true; });
</script>
<template>
  <div class="history">
    <p>События в списке аниме Shikimori по месяцам</p>
    <div v-if="Object.keys(counts).length" class="calendar">
      <div class="matrix">
        <span></span><span v-for="m in months" :key="m">{{ m }}</span>
        <template v-for="y in years" :key="y">
          <b>{{ y }}</b>
          <button v-for="(m,i) in months" :key="m" type="button" :disabled="key(y,i)>now"
            :aria-label="describe(key(y,i))" :class="{active:selected===key(y,i), strong:counts[key(y,i)]/peak > .16}"
            :style="{'--intensity':amount(key(y,i))}" @pointerenter="selected=key(y,i)"
            @focus="selected=key(y,i)" @click="selected=key(y,i)">
            {{ counts[key(y,i)] || '' }}
          </button>
        </template>
      </div>
    </div>
    <div class="summary">
      <output>{{ selected ? describe(selected) : 'Всего событий: ' + Object.values(counts).reduce((a,b)=>a+b,0) }}</output>
      <span v-if="busy" role="status">Загружаем историю…</span>
      <span v-else-if="error">{{ error }} <button type="button" @click="load">Повторить</button></span>
      <span v-else-if="!Object.keys(counts).length">История пуста</span>
      <span v-else>Меньше <i/> Больше</span>
    </div>
  </div>
</template>
<style scoped>
.history { min-width:0; color:var(--muted); font-size:13px; }
.calendar { overflow-x:auto; padding:6px 2px; }
.matrix { display:grid; grid-template-columns:46px repeat(12,minmax(38px,1fr)); gap:5px; align-items:center; text-align:center; font-variant-numeric:tabular-nums; }
.matrix b { color:var(--text); text-align:left; }
.matrix button { height:36px; font-size:12px; font-weight:650; border-radius:6px; background:color-mix(in srgb,var(--lantern) var(--intensity),var(--night-3)); color:var(--text); }
.matrix button.strong { color:var(--lantern-ink); }
.matrix button:disabled { visibility:hidden; }
.matrix button.active { box-shadow:0 0 0 2px var(--text); }
.summary { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-top:10px; }
.summary button { color:var(--accent-text); }
i { display:inline-block; width:65px; height:10px; margin:0 6px; border-radius:3px; background:linear-gradient(90deg,var(--night-3),var(--lantern)); }
</style>
