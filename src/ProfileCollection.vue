<script setup>
import PolarChart from './bklit/PolarChart.vue';
import { computed, onMounted, ref } from 'vue';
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
const groupKey = ref(null);
const earned = computed(() => awards.value?.filter(a => a.level > 0).length || 0);
const rings = computed(() => [
  ['high','Уровень 3 и выше','#e9bb71', a => a.level >= 3],
  ['middle','Уровень 2','#81c9ae', a => +a.level === 2],
  ['first','Уровень 1','#90b7e5', a => +a.level === 1],
  ['pending','В процессе','#bd9edb', a => +a.level === 0],
].map(([key,label,color,match]) => {
  const members = awards.value.filter(match);
  return {key,label,color,members,value:members.length,max:awards.value.length};
}).filter(d => d.value));
const current = computed(() => rings.value.find(d => d.key === groupKey.value));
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
        if (!a.neko_id || !(a.level > 0 || a.progress > 0)) continue;
        if ((best.get(a.neko_id)?.level ?? -1) < +a.level) best.set(a.neko_id, a);
      }
      awards.value = [...best.values()].sort((a,b) => b.level - a.level || b.progress - a.progress);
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
  return a.title_ru || a.name || labels[a.neko_id] || a.neko_id.replaceAll('_',' ').replace(/^./, c => c.toUpperCase());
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
      <PolarChart rings :items="rings" :total="earned" caption="Получено" :selected="groupKey"
        @select="groupKey = groupKey === $event ? null : $event" />
      <ul v-if="current" :aria-label="current.label">
        <li v-for="a in current.members" :key="a.neko_id">{{ badgeTitle(a) }}
          <small>{{ +a.level ? 'Уровень ' + a.level : 'В процессе' }}<template v-if="a.progress > 0"> · {{ a.progress }}%</template></small>
        </li>
      </ul>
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
ul { padding:0; list-style:none; display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr)); gap:12px; }
li { padding:12px; border-top:1px solid var(--line); overflow-wrap:anywhere; }
small { display:block; margin-top:4px; }
</style>
