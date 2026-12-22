<script setup>
import MonthlyHistory from './MonthlyHistory.vue';
import SeriesChart from './bklit/SeriesChart.vue';
import ChartSwitch from './bklit/ChartSwitch.vue';
import { computed, shallowRef } from 'vue';

const props = defineProps({
  activity: { type: Array, default: () => [] },
  joined: String,
  loading: Boolean,
  unavailable: Boolean,
});
const hours = new Intl.NumberFormat('ru-RU', { style: 'unit', unit: 'hour', unitDisplay: 'short' });
const date = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Moscow',
});
const tick = new Intl.DateTimeFormat('ru-RU', {
  month: 'short', year: '2-digit', timeZone: 'Europe/Moscow',
});
const mode = shallowRef('heat');
const periods = computed(() => {
  const result = [];
  for (const row of props.activity || []) {
    if (!Array.isArray(row?.name)) continue;
    const [start, end] = row.name;
    const value = row.value;
    if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(value) || end < start || value < 0) continue;
    const from = new Date(start * 1000);
    const to = new Date(end * 1000);
    if (Number.isNaN(+from) || Number.isNaN(+to)) continue;
    result.push({ start, from, to, value, label: date.formatRange(from, to) });
  }
  return result.sort((a, b) => a.start - b.start);
});
const maximum = computed(() => Math.max(0, ...periods.value.map((period) => period.value)));
const items = computed(() => periods.value.map(p => ({
  value:p.value, tickLabel:tick.format(p.from), detail:p.label + ' · ' + hours.format(p.value),
})));
const range = computed(() => periods.value.length
  ? date.formatRange(periods.value[0].from, periods.value.at(-1).to)
  : '');
</script>

<template>
  <section class="shiki-tile shiki-activity" aria-labelledby="shiki-activity-heading" :aria-busy="loading">
    <header class="activity-head">
      <h3 id="shiki-activity-heading">Активность</h3>
      <p v-if="maximum && mode==='area'">{{ range }}</p>
    </header>
    <ChartSwitch v-model="mode" name="Активность" :options="[['heat','Тепловая карта'],['area','Область']]" />
    <MonthlyHistory :joined="joined" v-if="mode==='heat'" />
    <div v-else-if="loading" class="activity-placeholder" role="status">
      <span class="sr">Загружаем активность Shikimori</span>
    </div>
    <p v-else-if="!maximum" class="activity-empty">
      {{ unavailable ? 'Не удалось загрузить активность Shikimori.' : 'На Shikimori пока нет данных об активности.' }}
    </p>
    <SeriesChart v-else mode="area" :items="items" label="Активность по периодам" />
  </section>
</template>
<style scoped>
.activity-head { display:flex; align-items:center; flex-wrap:wrap; justify-content:space-between; gap:8px; }
h3 { margin:0; font:600 1rem var(--display); }
p { color:var(--muted); font-size:13px; }
.activity-placeholder { height:110px; }
</style>
