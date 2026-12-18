<script>
const cache = new Map();
</script>
<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { state } from '../public/js/core.js';
import { rest } from '../public/js/shiki.js';

const userId = state.auth.user.id;
const months = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
const calendar = new Intl.DateTimeFormat('sv-SE', {year:'numeric', month:'2-digit', day:'2-digit', timeZone:'Europe/Moscow'});
const fullDate = new Intl.DateTimeFormat('ru-RU',{ weekday:'short',day:'numeric',month:'long',year:'numeric',timeZone:'UTC' });
const today = calendar.format(new Date());
const year = +today.slice(0,4);
const counts = ref({});
const selected = ref('');
const busy = ref(false);
const error = ref('');
const current = ref(year);
const scroller = ref(null);
const highlighted = ref(null);
const years = computed(() => {
  const oldest = Math.min(year,...Object.keys(counts.value).map(k=>+k.slice(0,4)));
  return Array.from({length:year-oldest+1},(_,i)=>year-i);
});
const days = computed(() => {
  const result = [];
  const start = Date.UTC(current.value,0,1);
  const offset = (new Date(start).getUTCDay()+6)%7;
  for (let t=start;t<Date.UTC(current.value+1,0,1);t+=86400000) {
    const date = new Date(t);
    const key = date.toISOString().slice(0,10);
    const position = result.length + offset;
    result.push({key, date, week:Math.floor(position/7)+2, row:position%7+2,
      value:counts.value[key] || 0, future:key>today});
  }
  return result;
});
const headers = computed(()=>days.value.filter(d=>d.date.getUTCDate()===1));
const peak = computed(()=>Math.max(1,...days.value.map(d=>d.value)));
const total = computed(()=>days.value.reduce((sum,d)=>sum+d.value,0));
const level = d => d.value ? Math.ceil(4*Math.sqrt(d.value/peak.value)) : 0;
const describe = d => fullDate.format(d.date) + ' · Событий: ' + d.value;
const detail = computed(()=>days.value.find(d=>d.key===selected.value));
const activeDay = computed(()=>detail.value || days.value.findLast(d=>d.value) || days.value.findLast(d=>!d.future));
function move(event,index) {
  const delta = {ArrowUp:-1, ArrowDown:1, ArrowLeft:-7, ArrowRight:7}[event.key];
  if (!delta) return;
  event.preventDefault();
  event.stopPropagation();
  const next = days.value[index+delta];
  if (next && !next.future) scroller.value.querySelectorAll('.day')[index+delta].focus();
}
function alignYear() {
  selected.value = '';
  const box = scroller.value;
  if (box) box.scrollLeft = current.value===year ? box.scrollWidth * (new Date().getMonth()+1)/12 - box.clientWidth + 32 : 0;
}
watch(current,alignYear,{flush:'post'});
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
        const day = calendar.format(date);
        next[day] = (next[day] || 0) + 1;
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
onMounted(() => { alignYear(); load(); });
onBeforeUnmount(() => { stopped = true; });
</script>
<template>
  <div class="history">
    <header>
      <strong>События в списке аниме · {{ total.toLocaleString('ru-RU') }}</strong>
      <div class="years">
        <button type="button" aria-label="Предыдущий год" :disabled="current===years.at(-1)" @click="current--">‹</button>
        <select v-model.number="current" aria-label="Год активности">
          <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
        </select>
        <button type="button" aria-label="Следующий год" :disabled="current===year" @click="current++">›</button>
      </div>
    </header>
    <div ref="scroller" class="calendar">
      <div class="matrix" :style="{'--weeks':days.at(-1).week-1}">
        <span v-for="(d,i) in headers" :key="d.key" class="month" :style="{gridColumn:d.week+' / span 3',gridRow:1}">{{ months[i] }}</span>
        <span v-for="(label,i) in ['Пн','Ср','Пт']" :key="label" class="weekday" :style="{gridRow:2+i*2}">{{ label }}</span>
        <button v-for="(d,i) in days" :key="i" type="button" class="day" :disabled="d.future"
          :data-level="level(d)" :aria-label="describe(d)" :tabindex="activeDay===d?0:-1"
          :style="{gridColumn:d.week,gridRow:d.row}" :class="{active:selected===d.key,dim:highlighted!=null && highlighted!==level(d)}"
          @pointerenter="selected=d.key" @click="selected=d.key" @focus="selected=d.key" @keydown="move($event,i)"/>
      </div>
    </div>
    <footer>
      <output>{{ detail ? describe(detail) : 'Одна клетка — один день' }}</output>
      <div class="legend">Меньше
        <i v-for="n in 5" :key="n" :data-level="n-1" @pointerenter="highlighted=n-1" @pointerleave="highlighted=null"/>
        Больше
      </div>
    </footer>
    <p v-if="busy" role="status">Загружаем историю…</p>
    <p v-else-if="error">{{ error }} <button type="button" @click="load">Повторить</button></p>
    <p v-else-if="!total">За этот год событий нет.</p>
  </div>
</template>
<style scoped>
.history { min-width:0; color:var(--muted); font-size:13px; padding:clamp(10px,2vw,24px); background:var(--night); border:1px solid var(--line); border-radius:16px; }
header,footer,.years,.legend { display:flex; align-items:center; gap:8px; }
header,footer { flex-wrap:wrap; justify-content:space-between; }
strong { color:var(--text); font-weight:600; }
.years { border-radius:24px; background:var(--night-3); padding:2px; gap:2px; }
.years button { width:32px; height:32px; font-size:20px; border-radius:50%; }
.years button:disabled { opacity:.3; }
.years button:enabled:hover { color:var(--accent-text); background:var(--night-2); }
select { background:var(--night-3); color:var(--text); font:inherit; border:0; cursor:pointer; }
.calendar { overflow-x:auto; padding:4px; margin:16px 0 12px; }
.matrix { display:grid; grid-template-columns:30px repeat(var(--weeks),minmax(12px,1fr)); gap:3px; align-items:center; }
.month { margin-bottom:6px; }
.weekday { grid-column:1; position:sticky; left:0; background:var(--night); z-index:1; }
.day,.legend i { width:100%; aspect-ratio:1; border-radius:3px; background:var(--night-3); }
.day:disabled { visibility:hidden; }
[data-level="1"] { background:color-mix(in srgb,var(--lantern) 25%,var(--night-3)); }
[data-level="2"] { background:color-mix(in srgb,var(--lantern) 50%,var(--night-3)); }
[data-level="3"] { background:color-mix(in srgb,var(--lantern) 77%,var(--night-3)); }
[data-level="4"] { background:var(--lantern); }
.day.active,.day:focus-visible { box-shadow:0 0 0 1.5px var(--text); }
.dim { opacity:.25; }
.legend { gap:3px; font-size:12px; }
.legend i { width:13px; }
.legend i:first-child { margin-left:5px; }
.legend i:last-child { margin-right:5px; }
p button { color:var(--accent-text); }
@media(prefers-reduced-motion:no-preference){.day { transition:background-color .2s,opacity .15s; }}
</style>
