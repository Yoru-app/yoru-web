<script setup>
import SeriesChart from './bklit/SeriesChart.vue';
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue';
import { gsap } from 'gsap';
import { flushSync } from '../public/js/api365.js';
import { fullMotion } from '../public/js/motion-prefs.js';
import { reducedMotion } from '../public/js/interface-motion.js';

const board = useTemplateRef('board');
const overview = shallowRef(null);
const loading = shallowRef(true);
const failed = shallowRef(false);
const integer = new Intl.NumberFormat('ru-RU');
const facts = [
  ['episodes', 'Серии и фильмы'],
  ['titles', 'Тайтлы с просмотрами'],
  ['devices', 'Привязанные устройства'],
];
let request;
let entrance;

function format(key, value) {
  const count = Math.round(value);
  if (key !== 'minutes') return integer.format(count);
  const hours = Math.floor(count / 60);
  const minutes = count % 60;
  return hours ? `${integer.format(hours)} ч${minutes ? ` ${minutes} мин` : ''}` : `${minutes} мин`;
}

const months = computed(() => Array.isArray(overview.value?.monthly) ? overview.value.monthly : null);
const hasActivity = computed(() => !!months.value && months.value.some((item) => (item.minutes || 0) > 0 || (item.episodes || 0) > 0));
const monthLabel = (month) => {
  if (!/^\d{4}-\d{2}$/.test(month || '')) return month;
  const [year, num] = month.split('-').map(Number);
  const label = new Intl.DateTimeFormat('ru-RU', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(year, num - 1, 1)));
  return `${label.charAt(0).toUpperCase()}${label.slice(1, 3)}`;
};

const points = computed(() => (months.value || []).map(item => {
  const value = Math.max(0, item.minutes || 0);
  const label = monthLabel(item.month);
  return { ...item, value, label, tickLabel:label, detail:item.month + ' · ' + monthSummary({...item,value}) };
}));

const exactMinutes = (value) => {
  const total = Math.round(value);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${integer.format(h)} ч${m ? ` ${m} мин` : ''}` : `${m} мин`;
};
function monthSummary(item) {
  const parts = [exactMinutes(item.value)];
  if (Number.isFinite(item.episodes)) parts.push(`${integer.format(Math.round(item.episodes))} ${episodePlural(item.episodes)}`);
  return parts.join(', ');
}
const episodePlural = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'серия' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'серии' : 'серий');

async function load() {
  request?.abort();
  const controller = new AbortController();
  request = controller;
  loading.value = true;
  failed.value = false;
  try {
    await flushSync();
    if (controller.signal.aborted) return;
    const response = await fetch('/me/overview', { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Не удалось загрузить статистику');
    let data = await response.json();
    if (['minutes', ...facts.map(([key]) => key)].some((key) => !Number.isFinite(data[key]))) {
      throw new Error('Некорректная статистика');
    }
    if (data.monthly != null) {
      const valid = Array.isArray(data.monthly) && data.monthly.every((item) => item
        && /^\d{4}-\d{2}$/.test(item.month || '')
        && Number.isFinite(item.minutes) && Number.isFinite(item.episodes));
      data = { ...data, monthly: valid ? data.monthly.slice(-12) : null };
    }
    if (!controller.signal.aborted) overview.value = data;
  } catch {
    if (!controller.signal.aborted) failed.value = true;
  } finally {
    if (!controller.signal.aborted) loading.value = false;
  }
}

watch(overview, (data) => {
  entrance?.kill();
  if (!data || !fullMotion()) return;
  const counters = Array.from(board.value.querySelectorAll('[data-yoru-counter]'), (element) => ({
    element, key: element.dataset.yoruCounter, value: 0,
  }));
  function update() {
    for (const { element, key, value } of counters) element.textContent = format(key, value);
  }
  update();
  entrance = gsap.to(counters, {
    value: (index) => data[counters[index].key],
    duration: .48, ease: 'power2.out', stagger: .04, onUpdate: update,
  });
}, { flush: 'post' });

function onMotionChange({ matches }) {
  if (matches) entrance?.progress(1);
}
onMounted(() => {
  reducedMotion.addEventListener('change', onMotionChange);
  load();
});
onBeforeUnmount(() => {
  request?.abort();
  entrance?.kill();
  reducedMotion.removeEventListener('change', onMotionChange);
});


</script>

<template>
  <section ref="board" class="yoru-overview" aria-labelledby="yoru-overview-title" :aria-busy="loading">
    <header class="overview-head">
      <h2 id="yoru-overview-title">В Yoru</h2>
      <a href="#library/history">История просмотров <span aria-hidden="true">›</span></a>
    </header>
    <dl v-if="overview || loading" class="overview-facts">
      <div class="overview-time">
        <dt>Время просмотра</dt>
        <dd v-if="overview">
          <span class="sr">{{ format('minutes', overview.minutes) }}</span>
          <span data-yoru-counter="minutes" aria-hidden="true">{{ format('minutes', overview.minutes) }}</span>
        </dd>
        <dd v-else><span class="skel" aria-hidden="true"></span></dd>
      </div>
      <div v-for="[key, label] in facts" :key="key" class="overview-stat">
        <dt>{{ label }}</dt>
        <dd v-if="overview">
          <span class="sr">{{ format(key, overview[key]) }}</span>
          <span :data-yoru-counter="key" aria-hidden="true">{{ format(key, overview[key]) }}</span>
        </dd>
        <dd v-else><span class="skel" aria-hidden="true"></span></dd>
      </div>
    </dl>
    <figure v-if="overview && months" class="overview-chart">
      <figcaption>
        <b>Время просмотра по месяцам</b>
        <small>Последние 12 месяцев по сохранённой истории</small>
      </figcaption>
      <template v-if="hasActivity">
        <SeriesChart mode="area" :items="points" label="Время просмотра по месяцам" />
        <table class="sr chart-table">
          <caption>Время просмотра по месяцам</caption>
          <thead><tr><th scope="col">Месяц</th><th scope="col">Время</th><th scope="col">Серии</th></tr></thead>
          <tbody>
            <tr v-for="point in points" :key="point.month">
              <th scope="row">{{ point.label }}</th>
              <td>{{ exactMinutes(point.value) }}</td>
              <td>{{ integer.format(Math.round(point.episodes || 0)) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="chart-note">Наведите или выберите месяц, чтобы увидеть точное время. Время — по длительности завершённых просмотров.</p>
      </template>
      <p v-else class="chart-empty">Пока пусто — график появится, когда вы досмотрите хотя бы одну серию или фильм.</p>
    </figure>
    <p v-else-if="overview && !months" class="overview-note overview-stale">
      График по месяцам недоступен: сервер Yoru ещё не возвращает разбивку по месяцам. Итоговые цифры и история работают как обычно.
    </p>
    <p v-if="loading" class="sr" role="status">Загружаем статистику Yoru</p>
    <div v-else-if="failed" class="overview-feedback" role="status">
      <p>Статистика Yoru недоступна.</p>
      <button type="button" class="btn ghost small" @click="load">Повторить</button>
    </div>
    <p v-else-if="overview" class="overview-note">
      {{ overview.episodes
        ? 'По сохранённой истории Yoru. Серия или фильм учитываются с 85%, время рассчитано по их длительности.'
        : 'Здесь появятся просмотры, когда вы досмотрите хотя бы 85% серии или фильма.' }}
    </p>
  </section>
</template>

<style scoped>
.yoru-overview {
  container: yoru-overview / inline-size;
  min-width: 0;
  overflow: hidden;
  background: var(--night-2);
  border: 1px solid var(--line);
  border-radius: var(--settings-radius, 16px);
}
.overview-head, .overview-feedback {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 18px;
  padding: 14px var(--settings-inset, 22px);
}
.overview-head h2 { margin: 0; font: 650 1.125rem/1.25 var(--display); letter-spacing: -.02em; }
.overview-head a { display: inline-flex; align-items: center; gap: 7px; color: var(--lantern); font-size: .8125rem; min-height: 32px; }
.overview-head a:hover { text-decoration: underline; text-underline-offset: 3px; }
.overview-head span { font-size: 1.15em; }
.overview-facts {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 1fr));
  margin: 0;
  border-block: 1px solid var(--line);
}
.overview-facts > div {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 5px;
  min-width: 0;
  min-height: 90px;
  padding: 12px var(--settings-inset, 22px);
}
.overview-facts > :not(:first-child) { border-inline-start: 1px solid var(--line); }
.overview-facts dt { color: var(--muted); font-size: .8125rem; line-height: 1.3; }
.overview-facts dd { order: -1; margin: 0; font-size: 1.6rem; line-height: 1.2; font-weight: 750; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.overview-facts .overview-time { background: var(--night-3); box-shadow: inset 0 2px var(--lantern); }
.overview-time dd { color: var(--lantern); font-size: 1.9rem; }
.overview-facts .skel { display: block; height: 1.375rem; width: min(80%, 52px); }
.overview-time .skel { width: min(80%, 120px); }
.overview-note, .overview-feedback p { margin: 0; color: var(--muted); font-size: .8125rem; }
.overview-note { padding: 12px var(--settings-inset, 22px); }
.overview-stale { border-top: 1px solid var(--line); }
.overview-chart {
  margin: 0;
  padding: 12px var(--settings-inset, 22px) 14px;
  border-bottom: 1px solid var(--line);
}
.overview-chart figcaption { display: flex; flex-direction: column; gap: 2px; margin-bottom: 8px; }
.overview-chart figcaption b { font-size: .9375rem; font-weight: 650; }
.overview-chart figcaption small { color: var(--muted); font-size: .8125rem; }
.chart-note { margin: 8px 0 0; color: var(--muted); font-size: .8125rem; }
.chart-empty { margin: 4px 0 0; color: var(--muted); font-size: .875rem; line-height: 1.45; }
@container yoru-overview (max-width: 610px) {
  .overview-facts { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .overview-facts .overview-time { grid-column: 1 / -1; border-bottom: 1px solid var(--line); }
  .overview-facts > :nth-child(2) { border-inline-start: 0; }
}
@container yoru-overview (max-width: 355px) {
  .overview-facts > .overview-stat { padding-inline: 10px; }
  .overview-facts dt { font-size: .75rem; }
}
</style>
