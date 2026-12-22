<script setup>
import NotFound from './NotFound.vue';
import { useTemplateRef, computed, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue';
import { ApiError, errorBlock, hue, imgSrc, state, stripHtml } from '../public/js/core.js';
import { KIND, rest } from '../public/js/shiki.js';

const props = defineProps({ route: { type: Object, required: true } });

const screen = shallowRef(null);
const error = shallowRef(null);
const missing = shallowRef(false);
const coverFailed = shallowRef(false);
let sequence = 0;
let active = true;

const portrait = computed(() => {
  const image = screen.value?.image;
  if (!image) return '';
  return image.original || image.preview || image.x96 || image.x48 || '';
});
const mainName = computed(() => {
  const c = screen.value;
  return c ? (c.russian || c.name || 'Персонаж') : '';
});
const alternateName = computed(() => {
  const c = screen.value;
  if (!c) return [];
  return [...new Set([c.name, c.altname, c.japanese].map(s => s?.trim()).filter(s => s && s !== mainName.value))];
});
const description = computed(() => {
  const raw = screen.value?.description_html || screen.value?.descriptionHtml || screen.value?.description;
  if (!raw) return [];
  return stripHtml(String(raw)).split(/\n+/g).filter((line) => line.trim());
});
const animes = computed(() => {
  const seen = new Set();
  return (screen.value?.animes || [])
    .filter((a) => a && a.id && !seen.has(+a.id) && seen.add(+a.id))
    .map((a) => ({
      id: +a.id,
      title: a.russian || a.name || 'Без названия',
      meta: [KIND[a.kind] || a.kind, a.aired_on ? String(a.aired_on).slice(0, 4) : '', a.role || (a.roles && a.roles[0]) || '']
        .filter(Boolean).join(' · '),
      poster: a.image?.original || a.image?.preview || '',
    }));
});

const descriptionExpanded = shallowRef(false);
const descriptionOverflows = shallowRef(false);
const descriptionBox = useTemplateRef('descriptionBox');
watch([descriptionBox, descriptionExpanded], ([box, expanded], _, onCleanup) => {
  if (!box || expanded) return;
  const measure = () => { descriptionOverflows.value = box.scrollHeight > box.clientHeight + 4; };
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(box);
  onCleanup(() => observer.disconnect());
}, { flush: 'post' });

async function refresh(id) {
  descriptionExpanded.value = false;
  descriptionOverflows.value = false;
  const request = ++sequence;
  screen.value = null;
  error.value = null;
  missing.value = false;
  coverFailed.value = false;
  if (!(id > 0)) { missing.value = true; return; }
  try {
    const data = await rest(`/characters/${id}`);
    if (!active || request !== sequence) return;
    if (!data || !data.id) { missing.value = true; return; }
    screen.value = data;
  } catch (cause) {
    if (!active || request !== sequence) return;
    if (cause instanceof ApiError && cause.code === 404) missing.value = true;
    else error.value = cause;
  }
}

watch(() => [screen.value, missing.value], ([data]) => {
  if (!missing.value && typeof document !== 'undefined') document.title = data ? `${mainName.value} — Yoru` : 'Персонаж — Yoru';
}, { flush: 'post' });
watch(() => props.route.id, (id) => refresh(id), { immediate: true });

onMounted(() => {
  window.scrollTo({ top: 0, behavior: 'instant' });
});
onBeforeUnmount(() => { active = false; });
</script>

<template>
  <main id="view" data-page="character" tabindex="-1">
    <div v-if="error" v-html="errorBlock(error)" @click="(event) => event.target.closest('[data-retry-route]') && refresh(route.id)"></div>
    <NotFound v-else-if="missing" title="Персонаж не найден" />
    <section v-else-if="!screen" class="section character-head character-loading" role="status">
      <span class="sr">Загружаем персонажа</span>
      <div class="character-grid" aria-hidden="true">
        <div class="character-portrait skel"></div>
        <div class="character-copy">
          <span class="skel"></span><span class="skel"></span><span class="skel"></span>
        </div>
      </div>
    </section>
    <template v-else>
      <section class="section character-head">
        <div class="character-grid">
          <div class="character-portrait">
            <img v-if="portrait && !coverFailed" :src="imgSrc(portrait, state.shikiOrigin)" :alt="mainName" @error="coverFailed = true">
            <div v-else class="character-initial" :style="{ '--h': hue(screen.id) }" aria-hidden="true">{{ mainName[0] }}</div>
          </div>
          <div class="character-copy">
            <h1 class="t-name">{{ mainName }}</h1>
            <p v-if="alternateName.length" class="t-alt">{{ alternateName.join(' / ') }}</p>

          </div>
        </div>
      </section>
      <section v-if="description.length" class="section">

        <div ref="descriptionBox" id="character-desc" class="t-desc character-desc" :class="{ clamped: !descriptionExpanded }">
          <template v-for="(line, index) in description" :key="index"><template v-if="index"><br><br></template>{{ line }}</template>
        </div>
        <button v-if="descriptionOverflows || descriptionExpanded" class="more" type="button" aria-controls="character-desc"
          :aria-expanded="descriptionExpanded" @click="descriptionExpanded = !descriptionExpanded">{{ descriptionExpanded ? 'Свернуть' : 'Развернуть' }}</button>
      </section>
      <section v-if="animes.length" class="section">
        <h2 class="section-title">Аниме с персонажем</h2>
        <ol class="character-animes" aria-label="Аниме с персонажем">
          <li v-for="anime in animes" :key="anime.id">
            <a class="character-anime" :href="`#anime-${anime.id}`">
              <span class="character-anime-poster">
                <img v-if="anime.poster" :src="imgSrc(anime.poster, state.shikiOrigin)" alt="" loading="lazy">
              </span>
              <span class="character-anime-name">{{ anime.title }}</span>
              <span v-if="anime.meta" class="character-anime-meta">{{ anime.meta }}</span>
            </a>
          </li>
        </ol>
      </section>
    </template>
  </main>
</template>

<style scoped>
.character-head { padding-top: 24px; }
.character-grid { display: grid; justify-items: center; gap: 20px; text-align: center; }
.character-portrait { width: clamp(144px, 20vw, 222px); box-shadow: 0 12px 35px #0003; aspect-ratio: 3 / 4; border-radius: var(--r-lg); overflow: hidden; background: var(--night-2); outline: 1px solid rgba(255, 255, 255, .08); }
.character-portrait img { width: 100%; height: 100%; object-fit: cover; }
.character-initial { display: grid; place-items: center; width: 100%; height: 100%; font-family: var(--display); font-size: 4rem; color: #f7f4ff; background: hsl(var(--h) 32% 24%); }
.character-copy { min-width: 0; overflow-wrap: anywhere; display: flex; flex-direction: column; gap: 10px; }
.character-loading .skel { display: block; height: 16px; margin-bottom: 10px; }
.character-loading .character-portrait { height: auto; }
.character-loading .skel:first-child { height: 34px; width: 60%; }
.character-loading .skel:nth-child(2) { width: 40%; }
.character-loading .skel:nth-child(3) { width: 80%; }
.character-animes { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 295px), 1fr)); }
.character-anime { display: grid; grid-template-columns: 44px minmax(0, 1fr); grid-template-rows: auto auto; column-gap: 12px; align-items: center; padding: 6px; border-radius: var(--r-md); }
.character-anime:is(:hover,:focus-visible) { background: var(--night-2); }
.character-anime-poster { grid-row: 1 / 3; width: 44px; aspect-ratio: 2 / 3; border-radius: var(--r-sm); overflow: hidden; background: var(--night-3); }
.character-anime-poster img { width: 100%; height: 100%; object-fit: cover; }
.character-anime-name { font-weight: 600; font-size: 15px; overflow-wrap: anywhere; }
.character-anime:is(:hover,:focus-visible) .character-anime-name { color: var(--accent-text); }
.character-anime-meta { color: var(--faint); font-size: 13px; }
.character-desc.t-desc.clamped { -webkit-line-clamp:10; }
.character-desc + .more { display:block; margin:10px auto 0; }
.character-desc { max-width: 760px; margin: auto; text-align: center; text-wrap: pretty; }
.character-copy .t-name { font-size: clamp(26px,4vw,42px); line-height: 1.2; }
.character-copy .t-alt { font-size: 15px; color: var(--muted); }
@media (max-width: 760px) {

  .character-initial { font-size: 2.2rem; }
  .character-animes { grid-template-columns: minmax(0, 1fr); }
}
</style>
