<script setup>
import { computed, nextTick, ref, onUnmounted } from 'vue';

const range = defineModel({ required:true });
const props = defineProps({ daily: Map, disabled: Boolean });
const dialog = ref(null);
const trigger = ref(null);
const first = ref('');
const last = ref('');
const hover = ref('');
const today = ref('');
const month = ref(new Date());
const key = d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
const date = id => new Date(id+'T12:00');
const short = id => date(id).toLocaleDateString('ru-RU');
const label = computed(() => range.value.map(short).join(' – ') || 'Дата или период');
const title = computed(() => month.value.toLocaleDateString('ru-RU',{month:'long',year:'numeric'}));
const days = computed(() => {
  const y = month.value.getFullYear(), m = month.value.getMonth();
  return Array.from({length:new Date(y,m+1,0).getDate()}, (_,i)=>key(new Date(y,m,i+1,12)));
});
const preview = computed(() => [first.value,last.value || hover.value || first.value].sort());
function shift(n) {
  hover.value = '';
  month.value = new Date(month.value.getFullYear(),month.value.getMonth()+n,1,12);
}
function position() {
  const el = dialog.value;
  if (!el?.open) return;
  const r = trigger.value.getBoundingClientRect();
  el.style.setProperty('--x', Math.max(8,Math.min(innerWidth-el.offsetWidth-8,r.right-el.offsetWidth))+'px');
  const top = r.bottom+8+el.offsetHeight <= innerHeight ? r.bottom+8 : r.top-el.offsetHeight-8;
  el.style.setProperty('--y', Math.max(8,Math.min(top,innerHeight-el.offsetHeight-8))+'px');
}
async function open() {
  today.value = key(new Date());
  [first.value='',last.value=''] = range.value;
  hover.value = '';
  month.value = date(first.value || today.value);
  shift(0);
  await nextTick();
  dialog.value.showModal();
  position();
  window.addEventListener('resize',position);
  dialog.value.querySelector('[data-day="'+(first.value || today.value)+'"]')?.focus({preventScroll:true});
}
function cleanup() { window.removeEventListener('resize',position); }
onUnmounted(cleanup);
function apply(values) {
  range.value = values;
  dialog.value.close();
}
function pick(id) {
  if (!first.value || last.value) {
    first.value = id;
    last.value = hover.value = '';
  } else {
    apply(id === first.value ? [id] : [first.value,id].sort());
  }
}
function outside(event) {
  const r = dialog.value.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.value.close();
}
</script>

<template>
  <button type="button" class="date-trigger" :disabled="disabled" ref="trigger" aria-haspopup="dialog" :class="{filtered:range.length}" @click="open">
    <svg class="yl" aria-hidden="true" viewBox="0 0 24 24"><use href="/yoru-icons.svg#calendar"/></svg>{{ disabled ? 'Дата или период' : label }}
  </button>
  <Teleport to="body">
    <dialog ref="dialog" role="dialog" aria-label="Дата просмотра" class="dates" @click.self="outside" @close="cleanup">
      <div class="month">
        <button aria-label="Предыдущий месяц" @click="shift(-1)"><svg class="yl" viewBox="0 0 24 24"><use href="/yoru-icons.svg#chevron-left"/></svg></button>
        <strong aria-live="polite">{{ title }}</strong>
        <button aria-label="Следующий месяц" :disabled="days.at(-1) >= today" @click="shift(1)"><svg class="yl" viewBox="0 0 24 24"><use href="/yoru-icons.svg#chevron-right"/></svg></button>
      </div>
      <div class="week"><span v-for="name in ['Пн','Вт','Ср','Чт','Пт','Сб','Вс']" :key="name">{{ name }}</span></div>
      <div class="days" @pointerleave="hover=''">
        <button v-for="(id,i) in days" :key="id" :data-day="id"
          :style="i===0 ? {gridColumnStart: (month.getDay()+6)%7+1} : null"
          :disabled="id>today" :aria-label="short(id)" :aria-current="id===today?'date':undefined"
          :aria-pressed="id===first || id===last"
          :class="{seen:props.daily.has(id), between:first && id>=preview[0] && id<=preview[1], start:id===preview[0], end:id===preview[1]}"
          @pointerenter="hover=id" @focus="hover=id" @click="pick(id)"><span>{{ i+1 }}</span></button>
      </div>
      <p aria-live="polite">{{ first && !last ? short(first)+' · Выберите конец или нажмите «Готово»' : 'Выберите день или начало периода' }}</p>
      <div class="actions">
        <button class="clear" @click="apply([])">Сбросить</button>
        <button class="btn primary small" @click="apply([first,last].filter(Boolean))">Готово</button>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.date-trigger { display:flex; gap:10px; align-items:center; padding:12px 15px; border:1px solid var(--line); background:var(--night-2); color:var(--muted); border-radius:14px; font-size:14px; }
.date-trigger:enabled:is(:hover,:focus-visible,.filtered) { color:var(--text); border-color:var(--lantern); }
svg { width:18px; height:18px; color:var(--accent-text); }
.dates { position:fixed; inset:var(--y,8px) auto auto var(--x,8px); margin:0; width:min(356px,calc(100vw - 16px)); max-height:calc(100dvh - 16px); overscroll-behavior:contain; padding:16px; background:var(--night-2); color:var(--text); border:1px solid var(--line); border-radius:20px; box-shadow:0 20px 60px #0005; }
.dates::backdrop { background:#08060930; }
.month,.actions { display:flex; align-items:center; justify-content:space-between; }
.month strong { font-family:var(--display); font-size:16px; }
.month strong::first-letter { text-transform:uppercase; }
.month button { display:grid; place-items:center; width:36px; height:36px; border-radius:50%; }
button:disabled { opacity:.32; cursor:default; }
.week,.days { display:grid; grid-template-columns:repeat(7,1fr); text-align:center; }
.week { margin:12px 0 6px; font-size:12px; color:var(--muted); }
.days { grid-template-rows:repeat(6,40px); row-gap:3px; }
.days button { position:relative; font-size:14px; color:inherit; }
.days span { position:relative; display:grid; place-items:center; width:min(38px,100%); aspect-ratio:1; margin:auto; border-radius:50%; }
.between::before { content:''; position:absolute; inset:3px 0; background:color-mix(in srgb,var(--lantern) 23%,transparent); }
.start::before { left:50%; }
.end::before { right:50%; }
.days .between { color:var(--accent-text); }
.seen::after { content:''; position:absolute; top:calc(50% + 11px); left:calc(50% - 2px); width:4px; height:4px; border-radius:50%; background:var(--accent-text); }
[aria-current=date] span { color:var(--accent-text); font-weight:700; }
.month button:enabled:is(:hover,:focus-visible),.days button:enabled:is(:hover,:focus-visible) span { box-shadow:inset 0 0 0 1px var(--lantern); }
.days .between:is(.start,.end) span { background:var(--foil,var(--lantern)); background-size:150% 100%; color:var(--lantern-ink); font-weight:700; }
.days .between:is(.start,.end)::after { background:var(--lantern-ink); }
p { color:var(--muted); font-size:12px; min-height:34px; margin:10px 0 4px; }
.actions { border-top:1px solid var(--line); padding-top:12px; }
.clear { color:var(--accent-text); font-size:14px; padding:8px; }
@media(max-width:760px) {
  .dates { inset:auto 0 0; margin:auto; width:100%; max-width:100%; border-radius:22px 22px 0 0; padding-bottom:calc(16px + env(safe-area-inset-bottom)); }
  .dates::backdrop { background:#08060988; }
  .date-trigger { flex:auto; justify-content:center; }
}
@media(max-width:760px) and (prefers-reduced-motion:no-preference) {
  .dates[open] { animation:slide .24s ease-out; }
  @keyframes slide { from { transform:translateY(100%); } }
}
</style>
