<script setup>
import { ref, shallowRef, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { imgSrc, state, ICON } from '../public/js/core.js';
import { cached, getAnime, titleMetadata, chronology, rateOf, isMainCharacter, isSeason, KIND } from '../public/js/shiki.js';
import { loadBanners, bannerOf, logoOf } from '../public/js/art.js';
import { animeFacts } from '../public/js/anime-facts.js';
import { resolveContinueEntry } from '../public/js/views/home.js';
import { wideCard } from '../public/js/components.js';
import { lib, seriesByMal, sortEpisodes, getEpisode365, epLabel, authorGroup } from '../public/js/api365.js';
import { kindOf } from '../public/js/translation-names.js';

const { id } = defineProps({ id: Number });
const emit = defineEmits(['close']);
const panel = ref(null);
const tab = ref(0);
const anime = shallowRef(cached(id));
const season = shallowRef(null);
const seasons = shallowRef([]);
const episodes = shallowRef([]);
const cards = shallowRef({});
const banner = ref(bannerOf(id));
const logo = ref('');
const voices = ref('Загрузка…');
const message = ref('Загружаем серии…');
const limit = ref(40);
const failed = ref(false);
const watched = rateOf(id)?.episodes || 0;
const resume = ref(null);
const last = lib.continueHistory().find(entry => entry.aid === id);
if (last) resolveContinueEntry(last).then(plan => resume.value = plan.eid).catch(() => {});
const facts = computed(() => animeFacts(anime.value, {yearOnly:tab.value === 0}));
const heroes = computed(() => (anime.value?.characters || []).filter(isMainCharacter).map(r => r.character).filter(Boolean));
const names = computed(() => [...new Set([anime.value.name, anime.value.english, anime.value.japanese])].filter(s => s && s !== anime.value.title));
const art = computed(() => banner.value || anime.value?.posterBig || anime.value?.poster);
const visible = computed(() => episodes.value.slice(0,limit.value));
const series = new Map();
function loadEpisodes(key) {
  if (!series.has(key)) series.set(key, seriesByMal(key).then(s => sortEpisodes(s?.episodes)));
  return series.get(key);
}
const ready = getAnime(id).then(a => anime.value = a).catch(() => {
  failed.value = true;
  return anime.value;
});
loadBanners([id]).then(() => banner.value = bannerOf(id)).catch(() => {});
logoOf(id).then(url => logo.value = url).catch(() => {});
let detailsStarted = false, seasonsStarted = false;
watch(tab, async value => {
  const a = await ready;
  if (!a) return;
  if (value === 1 && !seasonsStarted) {
    seasonsStarted = true;
    season.value = a;
    seasons.value = [a];
    const list = await chronology(a).catch(() => [a]);
    let number = 0;
    seasons.value = list.map(item => ({ ...item, label:isSeason(item) ? ++number : KIND[item.kind] || item.year || item.title }));
    await nextTick();
    const active = panel.value?.querySelector('.parts [aria-pressed=true]');
    if (active) active.parentElement.scrollLeft = active.offsetLeft - 8;
  }
  if (value === 2 && !detailsStarted) {
    detailsStarted = true;
    titleMetadata(a).then(full => anime.value = full).catch(() => {});
    try {
      const list = await loadEpisodes(id);
      const first = list.find(e => e.n === 1 && !['special','music'].includes(e.episodeType)) || list[0];
      const ep = first && await getEpisode365(first.id);
      const groups = (ep?.translations || []).filter(t => Number(t.isActive ?? 1) && kindOf(t) === 'voice')
        .map(t => authorGroup(t.authorsSummary)).filter(Boolean);
      voices.value = [...new Set(groups)].join(' · ') || 'Нет доступных озвучек';
    } catch { voices.value = 'Не удалось загрузить озвучки'; }
  }
});
watch(() => season.value?.id, async (key, _, cleanup) => {
  let current = true;
  cleanup(() => current = false);
  episodes.value = [];
  cards.value = {};
  limit.value = 40;
  message.value = 'Загружаем серии…';
  try {
    const list = await loadEpisodes(key);
    if (!current) return;
    episodes.value = list;
    message.value = list.length ? '' : 'Серий пока нет';
  } catch { if (current) message.value = 'Не удалось загрузить серии'; }
});
function number(e) {
  return Number.isInteger(e.n) && e.n > 0 && e.n <= 10000 && !['movie','special','music'].includes(e.episodeType) ? e.n : 0;
}
const progress = lib.progress();
function episodeCard(e) {
  const s = season.value;
  const info = cards.value[number(e)];
  const title = info?.title || (e.episodeTitle !== s.title && e.episodeTitle);
  const pct = lib.pct(e.id,progress) || (number(e) && e.n <= rateOf(s.id)?.episodes ? 100 : 0);
  return wideCard({...s, title:title || epLabel(e)}, {
    href:'#watch-'+s.id+'-'+e.id, kicker:title ? epLabel(e) : '', action:true,
    still:info?.still, progress:pct
  });
}
watch(visible, async (list, _, cleanup) => {
  const s = season.value;
  if (!state.me?.tmdb || !s || s.kind === 'movie') return;
  const nums = list.map(number).filter(n => n && !cards.value[n]);
  if (!nums.length) return;
  const controller = new AbortController();
  cleanup(() => controller.abort());
  const params = new URLSearchParams({mal:s.id, aired:s.airedOn || '', from:Math.min(...nums), count:Math.max(...nums)});
  try {
    const response = await fetch('/episode-cards?' + params, {signal:controller.signal});
    if (response.ok) cards.value = {...cards.value, ...await response.json()};
  } catch { /* Превью необязательны для запуска. */ }
});
function escape(event) {
  if (event.key === 'Escape' && !event.defaultPrevented) emit('close');
}
onMounted(() => {
  document.addEventListener('keydown', escape);
  panel.value.focus({preventScroll:true});
  panel.value.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
});
onBeforeUnmount(() => document.removeEventListener('keydown', escape));
</script>

<template>
  <section class="peek" tabindex="-1" ref="panel" aria-label="Быстрый просмотр" :class="{blurred:tab !== 0}">
    <img v-if="art" class="backdrop backdrop-blur" :src="imgSrc(art)" alt="">
    <img v-if="art" class="backdrop" :class="{portrait:!banner}" :src="imgSrc(art)" alt="">
    <header>
      <button v-for="(label,i) in ['О тайтле','Сезоны и серии','Детали']" :key="label" :aria-pressed="tab===i" @click="tab=i">{{ label }}</button>
      <button class="dismiss" aria-label="Закрыть" @click="emit('close')">×</button>
    </header>
    <p v-if="!anime">{{ failed ? 'Не удалось загрузить тайтл' : 'Загружаем тайтл…' }}</p>
    <div v-else-if="tab===0" class="intro">
      <img v-if="logo" class="wordmark" :src="imgSrc(logo)" :alt="anime.title" @error="logo=''">
      <h2 :class="{compact:logo}">{{ anime.title }}</h2>
      <div class="summary"><span v-for="f in facts.filter(f=>['score','kind','year','episodes','rating'].includes(f.key))" :key="f.key">{{ f.value }}{{ f.key==='episodes'?' эп.':'' }}</span></div>
      <p>{{ anime.description }}</p>
      <div class="actions">
        <a v-if="anime.status!=='anons'" class="btn primary" :href="resume ? '#watch-'+id+'-'+resume : '#cont-'+id+'-'+watched"><span v-html="ICON.play"></span>{{ resume || watched && watched < (anime.episodes || Infinity) ? 'Продолжить' : 'Смотреть' }}</a>
        <a class="btn ghost" :href="'#anime-'+id">Подробнее</a>
      </div>
    </div>
    <div v-else-if="tab===1">
      <h2 class="compact">{{ season?.title || anime.title }}</h2>
      <div class="peek-track parts" data-hscroll>
        <b>Сезон</b>
        <button v-for="s in seasons" :key="s.id" :title="s.title" :aria-label="s.title" :aria-pressed="season.id===s.id" @click="season=s">{{ s.label || 1 }}</button>
      </div>
      <p v-if="message">{{ message }}</p>
      <div v-else class="peek-track episodes" data-hscroll :key="season?.id">
        <div v-for="e in visible" :key="e.id" v-html="episodeCard(e)"></div>
        <button v-if="episodes.length>limit" @click="limit+=40">Ещё серии →</button>
      </div>
    </div>
    <div v-else class="details">
      <h2>{{ anime.title }}</h2>
      <p>{{ names.join(' · ') }}</p>
      <dl><div v-for="f in facts" :key="f.key"><dt>{{ f.label }}</dt><dd>{{ f.value }}</dd></div></dl>
      <p>{{ anime.genres.map(g=>g.name).join(' · ') }}</p>
      <h3>Озвучки первой серии</h3><p>{{ voices }}</p>
      <h3 v-if="heroes.length">Главные герои</h3>
      <div class="peek-track people" data-hscroll>
        <a v-for="c in heroes" :key="c.id" :href="'#character-'+c.id">
          <img v-if="c.poster?.mainUrl" :src="imgSrc(c.poster.mainUrl)" loading="lazy" alt="">{{ c.russian || c.name }}
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.peek {
  position:relative; isolation:isolate; overflow:hidden; min-height:680px; margin:18px 0 0;
  padding:18px clamp(18px,3vw,48px) 36px; border-radius:22px; background:var(--night-2);
  border:1px solid var(--line); scroll-margin:100px 0 20px; overflow-wrap:anywhere; outline:none;
}
.backdrop { position:absolute; inset:0 0 0 auto; width:50%; height:100%; object-fit:cover; z-index:-1;
  mask-image:linear-gradient(90deg,transparent, #000 30%); }
.backdrop-blur { width:100%; filter:blur(55px) brightness(.42); opacity:.65; mask-image:none; z-index:-2 }
.portrait { width:48%; object-position:center 25% }
.blurred .backdrop { filter:blur(40px); opacity:.24 }
header,.peek-track,.actions,.summary { display:flex; align-items:center; gap:10px }
header { position:relative; justify-content:center; margin-bottom:28px; gap:4px }
button { color:inherit; border:0; background:transparent; font-weight:600; padding:10px 16px; border-radius:14px; cursor:pointer }
header button,.parts button { background:color-mix(in srgb,var(--night-2) 85%,transparent) }
button:hover,button[aria-pressed=true] { color:var(--lantern-ink); background:var(--lantern) }
.dismiss { position:absolute; right:0; font-size:26px; padding:0; width:40px; height:40px; border-radius:50% }
.intro { width:46%; min-height:310px; display:flex; flex-direction:column; justify-content:center; align-items:flex-start; gap:14px }
.wordmark { max-width:76%; max-height:105px; filter:drop-shadow(0 2px 6px #0008) }
h2 { font:800 clamp(26px,3vw,46px)/1.1 var(--display); margin:0 }
.compact { font-size:21px }
p,dt { color:var(--muted); line-height:1.55 }
.intro p,.intro h2 { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:4; overflow:hidden; margin:0 }
.intro h2 { -webkit-line-clamp:2 }
.summary,.actions { flex-wrap:wrap }
.summary span:first-child { color:var(--accent-text); font-weight:800 }
.actions span { display:flex }
.peek-track { overflow-x:auto; padding:8px 3px 14px; gap:14px; scrollbar-width:thin; position:relative }
.peek-track > * { flex:none }
.parts { margin:16px 0 6px }
.episodes { scrollbar-width:none; -ms-overflow-style:none }
.episodes::-webkit-scrollbar { display:none }
.episodes > div { width:clamp(280px,26vw,410px) }
.episodes :deep(.wcard:focus-visible) { outline:2px solid var(--lantern) }
.people { align-items:flex-start }
.people a { width:100px; font-size:14px; text-align:center }
.people img { display:block; margin:0 auto 8px; width:72px; height:72px; border-radius:50%; object-fit:cover; object-position:50% 20% }
dl { display:flex; flex-wrap:wrap; gap:16px 32px }
dt { font-size:13px }
dd { margin:0; font-weight:700 }
@media(prefers-reduced-motion:no-preference) {
  .peek { animation:reveal .24s ease-out }
  @keyframes reveal { from { opacity:0; transform:translateY(-10px) } }
}
@media(max-width:760px) {
  .peek { min-height:720px; padding:12px 12px 22px; border-radius:16px }
  header { justify-content:flex-start; gap:2px; padding-right:32px }
  header button { font-size:clamp(11px,3.3vw,14px); padding:9px 6px }
  .dismiss { width:30px; height:30px; font-size:22px }
  .intro { width:100%; padding-top:122px; gap:10px }
  .backdrop { width:100%; height:280px; mask-image:linear-gradient(#000 20%,transparent) }
  .episodes > div { width:85% }
  .actions .btn { padding:0 12px; font-size:13px }
}
</style>
<style>
#homeRows .card.peek-active .poster { outline:3px solid var(--lantern); outline-offset:1px }
</style>
