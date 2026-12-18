<script setup>
import metadata from './achievement-groups.js';
import PolarChart from './bklit/PolarChart.vue';
import { computed, onMounted, ref, watch } from 'vue';
import { imgSrc, state } from '../public/js/core.js';
import { rest } from '../public/js/shiki.js';
import placeholder from '../public/brand/cover-placeholder.png';

const user = state.auth.user;
const categories = {
  animes: 'Аниме', mangas: 'Манга', ranobe: 'Ранобэ', characters: 'Персонажи',
  people: 'Люди', seyu: 'Сэйю', seiyuu: 'Сэйю', mangakas: 'Мангаки', producers: 'Режиссёры',
};
const labels = {
  anime: 'Аниме', manga: 'Манга', comedy: 'Комедия', drama: 'Драма', fantasy: 'Фэнтези',
  action: 'Экшен', romance: 'Романтика', horror: 'Ужасы', sports: 'Спорт', sci_fi: 'Фантастика',
  shounen: 'Сёнэн', shoujo: 'Сёдзё', seinen: 'Сэйнэн', mecha: 'Меха', slice_of_life: 'Повседневность',
  adventure: 'Приключения', thriller: 'Триллер', psychological: 'Психология', mystery: 'Тайна',
  supernatural: 'Сверхъестественное', school: 'Школа', music: 'Музыка', historical: 'История',
  isekai: 'Исекай', movies: 'Фильмы', movie: 'Фильмы', military: 'Военное', detective: 'Детектив',
};
const favourites = ref(null);
const awards = ref(null);
const sections = { common:'Общие', genre:'Жанровые', franchise:'Франшизы', author:'Авторы' };
const section = ref('common');
const query = ref('');
const bySection = computed(() => {
  const groups = Object.fromEntries(Object.keys(sections).map(k => [k, []]));
  for (const award of awards.value || []) {
    const key = metadata[award.neko_id]?.group || 'common';
    groups[key].push(award);
  }
  return groups;
});
function switchSection(key) {
  section.value = key;
  query.value = '';
  page.value = 0;
  picked.value = null;
}
const page = ref(0);
const picked = ref(null);
const colors = ['#e9bb71','#81c9ae','#90b7e5','#bd9edb','#ef978b','#76c9d1','#cad486'];
const matches = computed(() => bySection.value[section.value].filter(a =>
  (badgeTitle(a) + ' ' + a.neko_id.replaceAll('_',' ')).toLowerCase().includes(query.value.trim().toLowerCase())));
const pages = computed(() => Math.ceil(matches.value.length / colors.length));
const rings = computed(() => matches.value.slice(page.value*colors.length,(page.value+1)*colors.length)
  .map((a,i) => ({key:a.neko_id, label:badgeTitle(a), color:colors[i], value:a.progress, max:100})));
watch(query, () => { page.value = 0; picked.value = null; });
watch(page, () => { picked.value = null; });
const selected = ref('');
const groups = computed(() => Object.keys(favourites.value || {}).filter(k => favourites.value[k]?.length));
const group = computed(() => selected.value || groups.value[0]);
const errors = ref({});
async function load(key) {
  errors.value[key] = false;
  try {
    if (key === 'favourites') {
      const data = await rest('/users/' + user.id + '/favourites');
      if (!data || typeof data !== 'object') throw new Error();
      favourites.value = Object.fromEntries(Object.entries(data).filter(([, list]) => Array.isArray(list)));
    } else {
      const data = await rest('/achievements?user_id=' + user.id);
      if (!Array.isArray(data)) throw new Error();
      const best = new Map();
      for (const a of data) {
        if (!a.neko_id || a.progress == null || !Number.isFinite(+a.progress)) continue;
        a.progress = Math.max(0, Math.min(100, +a.progress));
        if ((best.get(a.neko_id)?.level ?? -1) < +a.level) best.set(a.neko_id, a);
      }
      awards.value = [...best.values()].sort((a,b) => b.progress - a.progress || badgeTitle(a).localeCompare(badgeTitle(b), "ru"));
    }
  } catch { errors.value[key] = true; }
}
function target(item) {
  if (group.value === 'animes') return '#anime-' + item.id;
  if (group.value === 'characters') return '#character-' + item.id;
  const path = ['mangas','ranobe'].includes(group.value) ? group.value : 'people';
  return state.shikiOrigin + '/' + path + '/' + encodeURIComponent(item.id);
}
function poster(item) {
  const url = item.image?.original || item.image?.preview || item.image || item.image_url;
  return typeof url === 'string' && url ? imgSrc(url, state.shikiOrigin) : placeholder;
}
function badgeTitle(a) {
  return a.title_ru || a.name || metadata[a.neko_id]?.name || labels[a.neko_id] || a.neko_id.replaceAll('_',' ').replace(/^./, c => c.toUpperCase());
}
onMounted(() => { load('favourites'); load('awards'); });
</script>

<template>
  <section>
    <h2>Избранное</h2>
    <p v-if="errors.favourites" role="alert">Избранное не загрузилось. <button @click="load('favourites')">Повторить</button></p>
    <p v-else-if="!favourites" role="status">Загружаем избранное…</p>
    <p v-else-if="!groups.length">В избранном Shikimori пока ничего нет.</p>
    <template v-else>
      <div class="groups">
        <button v-for="k in groups" :key="k" class="chip" :aria-pressed="group === k" @click="selected = k">
          {{ categories[k] || k }} · {{ favourites[k].length }}
        </button>
      </div>
      <div class="posters">
        <a v-for="item in favourites[group]" :key="group + item.id" :href="target(item)">
          <img loading="lazy" :src="poster(item)" alt="" @error.once="$event.target.src = placeholder">
          {{ item.russian || item.name }}
        </a>
      </div>
    </template>
  </section>
  <section>
    <h2>Достижения</h2>
    <p v-if="errors.awards" role="alert">Достижения не загрузились. <button @click="load('awards')">Повторить</button></p>
    <p v-else-if="!awards" role="status">Загружаем достижения…</p>
    <p v-else-if="!awards.length">Пока нет достижений Shikimori.</p>
    <div v-else class="awards">
      <div class="award-tabs" role="group" aria-label="Категории достижений">
        <button v-for="(label,key) in sections" :key="key" type="button" :aria-pressed="section===key"
          @click="switchSection(key)">{{ label }} <span>{{ bySection[key].length }}</span></button>
      </div>
      <div class="award-nav">
        <input v-model="query" class="input" type="search" aria-label="Поиск достижений" placeholder="Найти достижение">
        <div v-if="pages>1">
          <button class="btn ghost small" :disabled="!page" aria-label="Предыдущие достижения" @click="page--">‹</button>
          <span>{{ page+1 }} / {{ pages }}</span>
          <button class="btn ghost small" :disabled="page+1>=pages" aria-label="Следующие достижения" @click="page++">›</button>
        </div>
      </div>
      <PolarChart v-if="rings.length" rings :items="rings" caption="Прогресс" :selected="picked ?? rings[0].key"
        @select="picked=$event" />
      <p v-else>{{ query ? 'Достижений с таким названием нет.' : 'В этой категории пока нет достижений.' }}</p>
    </div>
  </section>
</template>

<style scoped>
section { min-width:0; }
h2 { font:600 1.25rem var(--display); margin:8px 0 16px; }
p,small { color:var(--muted); }
p button,.posters a:is(:hover,:focus-visible),svg { color:var(--accent-text); }
.groups { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:16px; }
[aria-pressed=true] { background:var(--lantern); color:var(--lantern-ink); }
.posters { display:grid; gap:16px; grid-template-columns:repeat(auto-fill,minmax(min(126px,44%),1fr)); }
.posters a { font-size:14px; font-weight:600; overflow-wrap:anywhere; }
img { display:block; width:100%; aspect-ratio:2/3; object-fit:cover; border-radius:14px; margin-bottom:8px; }
.awards { padding:clamp(12px,3vw,30px); background:var(--night-2); border:1px solid var(--line); border-radius:var(--r-lg); }
.awards :deep(.polar) { max-width:760px; margin:auto; gap:clamp(16px,5vw,70px); }
.awards :deep(button) { font-size:15px; min-height:44px; }
.award-nav,.award-nav div { display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.award-nav { justify-content:space-between; margin-bottom:14px; }
.award-nav input { max-width:320px; }
.award-nav button { font-size:20px; }
.award-nav button:disabled { opacity:.4; }
.awards :deep(.legend) { flex-basis:min(100%,285px); }
.award-tabs { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:18px; border-bottom:1px solid var(--line); padding-bottom:14px; }
.award-tabs button { padding:0 14px; border-radius:24px; font-weight:600; }
.award-tabs button[aria-pressed=false] { color:var(--muted); }
.award-tabs button[aria-pressed=false]:is(:hover,:focus-visible) { background:var(--night-3); color:var(--text); }
.award-tabs span { margin-left:5px; font-size:12px; opacity:.8; }
@media(max-width:580px){ .award-tabs { display:grid; grid-template-columns:1fr 1fr; } .award-tabs button { font-size:13px; padding:0 5px; } }
</style>
