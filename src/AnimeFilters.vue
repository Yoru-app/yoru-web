<script setup>
import { computed, onMounted, ref, shallowRef } from 'vue';
import { genres, KIND, STATUS } from '../public/js/shiki.js';
import MultiFilterSelect from './MultiFilterSelect.vue';

const { filters, prefix } = defineProps({
  filters: { type: Object, required: true },
  hideSeason: Boolean,
  prefix: { type: String, required: true },
});
const emit = defineEmits(['change']);
const kinds = Object.entries(KIND);
const statuses = ['ongoing', 'released', 'anons'].map((key) => [key, STATUS[key]]);
const now = new Date();
const year = now.getFullYear();
const [seasonId, seasonLabel] = [['winter', 'Зима'], ['spring', 'Весна'], ['summer', 'Лето'], ['fall', 'Осень']][Math.floor(now.getMonth() / 3)];
const seasons = [[`${seasonId}_${year}`, `${seasonLabel} ${year}`],
  ...Array.from({ length: 31 }, (_, i) => [String(year - i), String(year - i)]),
  [`1990_${year - 31}`, `1990–${year - 31}`], ['1980_1989', '1980-е']];

const allGenres = shallowRef([]);
const expanded = ref(false);
const groups = computed(() => {
  const buckets = [
    { key: 'genre', label: 'Жанры', items: [] },
    { key: 'theme', label: 'Темы', items: [] },
    { key: 'other', label: 'Категории', items: [] },
  ];
  for (const { id, name, kind } of allGenres.value) {
    const group = buckets.find(item => item.key === kind) || buckets[2];
    group.items.push([String(id), name]);
  }
  return buckets.filter(group => group.items.length).map(group => {
    const ids = new Set(group.items.map(([id]) => id));
    return { ...group, ids, selected: filters.genres.map(String).filter(id => ids.has(id)) };
  });
});
function changeGroup(group, values) {
  const others = filters.genres.filter(id => !group.ids.has(String(id)));
  emit('change', { genres: [...others, ...values.map(Number)] });
}
const count = computed(() => filters.kind.length + filters.status.length + filters.season.length + filters.genres.length);
onMounted(() => { genres().then((result) => { allGenres.value = result; }).catch(() => {}); });
</script>

<template>
  <button type="button" class="dd filters-toggle" :aria-expanded="expanded" :aria-controls="prefix + 'Filters'" @click="expanded = !expanded">
    <span>Фильтры<span v-if="count"> · {{ count }}</span></span>
    <svg class="yl dd-chev" aria-hidden="true" viewBox="0 0 24 24"><use href="/yoru-icons.svg#chevron-down"/></svg>
  </button>
  <div class="filter-fold" :class="{ expanded }" :id="prefix + 'Filters'">
  <div class="filters">
    <MultiFilterSelect :id="`${prefix}Kind`" :model-value="filters.kind" icons="kind" :items="kinds" label="Тип" placeholder="Любой тип" @update:model-value="emit('change', { kind: $event })" />
    <MultiFilterSelect :id="`${prefix}Status`" :model-value="filters.status" icons="status" :items="statuses" label="Статус выхода" placeholder="Любой статус" @update:model-value="emit('change', { status: $event })" />
    <MultiFilterSelect v-if="!hideSeason" :id="`${prefix}Season`" :model-value="filters.season" :items="seasons" label="Год" placeholder="Любой год" :cols="2" :width="280" @update:model-value="emit('change', { season: $event })" />
    <MultiFilterSelect v-for="group in groups" :key="group.key" :id="prefix + group.key"
      :model-value="group.selected" :items="group.items" :label="group.label" :placeholder="group.label" :width="280"
      @update:model-value="changeGroup(group, $event)" />
    <slot />
  </div>
  </div>
</template>

<style scoped>
.filters-toggle { display: none; }
@media (max-width:760px) {
  .filters-toggle { display:flex; width:100%; justify-content:space-between; margin-top:14px; }
  .filters-toggle[aria-expanded="true"] .dd-chev { transform:rotate(180deg); }
  .filter-fold { display:grid; grid-template-rows:0fr; visibility:hidden; }
  .filter-fold.expanded { grid-template-rows:1fr; visibility:visible; }
  .filter-fold .filters { min-height:0; overflow:hidden; margin:0; }
  .filter-fold.expanded .filters { margin-top:10px; }
  @media (prefers-reduced-motion:no-preference) {
    .filter-fold { transition:grid-template-rows .22s ease, visibility .22s; }
  }
}
</style>
