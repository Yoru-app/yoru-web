<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { state, store } from '../public/js/core.js';
import { rest } from '../public/js/shiki.js';

const props = defineProps({ joined: String });
const userId = state.auth.user.id;
const key = 'activityByWeek.v1.' + userId;
const calendar = new Intl.DateTimeFormat('sv-SE', {year:'numeric', month:'2-digit', day:'2-digit', timeZone:'Europe/Moscow'});
const monthOf = time => calendar.format(time).slice(0,7);
const months = ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'];
const today = calendar.format(Date.now());
const now = today.slice(0,7);
const weekStart = day => 1 + 7 * Math.floor((day - 1) / 7);
const weekKey = (month, day) => month + '-' + String(weekStart(day)).padStart(2,'0');
const year = Number(now.slice(0,4));
const saved = store.get(key, null);
// before is exclusive. Never trust a partially loaded month as complete.
const before = saved?.before <= now && saved?.counts ? saved.before : '';
const archive = before ? saved.counts : {};
const counts = ref(archive);
const busy = ref(false);
const error = ref('');
const selected = ref('');
const highlighted = ref(null);
const matrix = ref(null);
const cells = computed(() => {
  const joined = Date.parse(props.joined);
  const start = Number.isFinite(joined) ? Number(monthOf(joined).slice(0,4)) : year;
  const oldest = Math.max(2000,Math.min(start,year,...Object.keys(counts.value).map(k=>Number(k.slice(0,4)))));
  return Array.from({length:(year-oldest+1)*60},(_,i)=>{
    const y = oldest + Math.floor(i/60), m = Math.floor(i/5)%12;
    const first = 1 + (i%5)*7;
    const end = Math.min(first+6,new Date(y,m+1,0).getDate());
    const id = weekKey(y + '-' + String(m+1).padStart(2,'0'),first);
    return {id,y,m,first,end,value:counts.value[id] || 0,future:first>end || id>today};
  });
});
const peak = computed(()=>Math.max(1,...cells.value.map(c=>c.value)));
const total = computed(()=>cells.value.reduce((sum,c)=>sum+c.value,0));
const level = c => c.value ? Math.ceil(4*Math.sqrt(c.value/peak.value)) : 0;
const describe = c => {
  const days = c.first === c.end ? c.first : c.first + '–' + c.end;
  const month = new Date(c.y,c.m,1).toLocaleDateString('ru-RU',{day:'numeric',month:'long'}).slice(2);
  return days + ' ' + month + ' ' + c.y + ' · Событий: ' + c.value;
};
const detail = computed(()=>cells.value.find(c=>c.id===selected.value));
const active = computed(()=>detail.value || cells.value.findLast(c=>c.value) || cells.value.findLast(c=>!c.future));
function move(event,index) {
  const delta = {ArrowUp:-60, ArrowDown:60, ArrowLeft:-1, ArrowRight:1}[event.key];
  if (!delta) return;
  event.preventDefault();
  event.stopPropagation();
  let target = index + delta;
  while (cells.value[target]?.future) target += delta;
  if (cells.value[target]) matrix.value.querySelectorAll('.cell')[target].focus();
}
let stopped = false;
async function load() {
  const seen = new Set();
  const next = {...archive};
  busy.value = true;
  error.value = '';
  try {
    for (let page=1; !stopped; page++) {
      const rows = await rest('/users/' + userId + '/history?target_type=Anime&limit=100&page=' + page);
      if (stopped) return;
      if (!Array.isArray(rows)) throw new Error();
      const previous = seen.size;
      let reachedArchive = false;
      for (const row of rows) {
        const date = Date.parse(row.created_at);
        if (!Number.isFinite(date) || seen.has(row.id)) continue;
        seen.add(row.id);
        const day = calendar.format(date);
        const month = day.slice(0,7);
        if (month < before) { reachedArchive = true; continue; }
        const week = weekKey(month, Number(day.slice(8)));
        next[week] = (next[week] || 0) + 1;
      }
      counts.value = {...next};
      if (rows.length < 100 || reachedArchive) {
        const completed = Object.fromEntries(Object.entries(next).filter(([id])=>id.slice(0,7)<now));
        if (before !== now) store.set(key,{before:now,counts:completed});
        break;
      }
      if (previous === seen.size) throw new Error();
      await new Promise(resolve => setTimeout(resolve,750));
    }
  } catch {
    error.value = seen.size || before ? 'Загружена только часть истории.' : 'История Shikimori недоступна.';
  } finally { busy.value = false; }
}
onMounted(load);
onBeforeUnmount(()=>{ stopped = true; });
</script>
<template>
  <div class="history">
    <strong>События в списке аниме · {{ total.toLocaleString('ru-RU') }}</strong>
    <div class="calendar">
      <div class="matrix" ref="matrix">
        <span aria-hidden="true"></span>
        <span class="month" v-for="name in months" :key="name">{{ name }}</span>
        <template v-for="(c,i) in cells" :key="c.id">
          <span v-if="!c.m && c.first===1" class="year">{{ c.y }}</span>
          <button type="button" class="cell" :disabled="c.future" :data-level="level(c)"
            :aria-label="c.future ? undefined : describe(c)" :title="c.future ? undefined : describe(c)" :tabindex="active===c?0:-1"
            :class="{active:selected===c.id,dim:highlighted!=null && highlighted!==level(c)}"
            @pointerenter="selected=c.id" @click="selected=c.id" @focus="selected=c.id" @keydown="move($event,i)"/>
        </template>
      </div>
    </div>
    <footer>
      <output>{{ detail ? describe(detail) : 'Одна клетка — неделя внутри месяца' }}</output>
      <div class="legend">Меньше
        <i v-for="n in 5" :key="n" :data-level="n-1" @pointerenter="highlighted=n-1" @pointerleave="highlighted=null"/>
        Больше
      </div>
    </footer>
    <p v-if="busy" role="status">Загружаем историю…</p>
    <p v-else-if="error">{{ error }} <button type="button" @click="load">Повторить</button></p>
    <p v-else-if="!total">Событий пока нет.</p>
  </div>
</template>
<style scoped>
.history { width:100%; max-width:1080px; margin-inline:auto; min-width:0; color:var(--muted); font-size:13px; }
footer,.legend { display:flex; align-items:center; gap:8px; }
footer { flex-wrap:wrap; justify-content:space-between; }
strong { color:var(--text); font-weight:600; }
.calendar { overflow-x:auto; padding:3px; margin:14px 0; }
.matrix { display:grid; grid-template-columns:42px repeat(60,minmax(12px,1fr)); gap:3px; font-size:11px; align-items:center; text-align:center; font-variant-numeric:tabular-nums; }
.month { grid-column:span 5; text-align:left; padding-bottom:4px; font-size:12px; }
.year { font-size:12px; position:sticky; left:0; background:var(--night-2); z-index:1; text-align:left; }
.cell,.legend i { box-sizing:border-box; aspect-ratio:1; border-radius:2px; }
.cell { scroll-margin-inline-start:48px; width:100%; height:auto; min-height:0; padding:0; border:0; }
[data-level="0"] { background:var(--night-3); }
.cell:disabled { visibility:hidden; }
[data-level="1"] { background:color-mix(in srgb,var(--lantern) 25%,var(--night-3)); }
[data-level="2"] { background:color-mix(in srgb,var(--lantern) 50%,var(--night-3)); }
[data-level="3"] { background:color-mix(in srgb,var(--lantern) 77%,var(--night-3)); }
[data-level="4"] { background:var(--lantern); }
.cell.active,.cell:focus-visible { box-shadow:0 0 0 1.5px var(--text); }
.dim { opacity:.25; }
.legend { gap:3px; font-size:12px; }
.legend i { width:12px; height:12px; border-radius:2px; }
.legend i:first-child { margin-left:5px; }
.legend i:last-child { margin-right:5px; }
p button { color:var(--accent-text); }
@media(prefers-reduced-motion:no-preference){.cell { transition:background-color .2s,opacity .15s; }}
</style>
