<script setup>
import { computed, onMounted, onUnmounted, reactive, ref, shallowRef } from 'vue';
import AnimeFilters from './AnimeFilters.vue';
import { state } from '../public/js/core.js';
import { coverSource, loadArt, posterArtwork, posterHTML } from '../public/js/art.js';
import { KIND, STATUS, listAnimes, getAnimesByIds, getAnime, loadRates, rates, rest, saveRate } from '../public/js/shiki.js';

const choices = {
  skip: ['←', 'Пропустить', 'x'], planned: ['↑', 'Запланировано', 'bookmark'],
  watching: ['↓', 'Смотрю', 'play'], completed: ['→', 'Просмотрено', 'check'],
};
const filters = reactive({ size: 25, kind: [], genres: [], status: [], season: [],
  from: 1900, to: new Date().getFullYear() + 5, min: 0, max: 10 });
const flow = shallowRef(null), titles = shallowRef(new Map());
const busy = ref(false), error = ref(''), intro = ref(false), details = ref(''), favFailed = ref(false);
const index = computed(() => flow.value?.picks.length || 0);
const cards = computed(() => (flow.value?.deck || []).map(id => titles.value.get(id) || { id, title: 'Тайтл №' + id }));
const current = computed(() => cards.value[index.value]);
const visibleCards = computed(() => cards.value.slice(index.value, index.value + 2).reverse());
const drag = reactive({ x: 0, y: 0 });
const direction = computed(() => Math.max(Math.abs(drag.x), Math.abs(drag.y)) < 60 ? '' :
  Math.abs(drag.x) > Math.abs(drag.y) ? (drag.x > 0 ? 'completed' : 'skip') : (drag.y > 0 ? 'watching' : 'planned'));
const pointer = shallowRef(null);
let disposed = false;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function request(action, data = {}) {
  const response = await fetch('/me/stackflow', action ? {
    method: 'POST', headers: { 'X-Yoru': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, rev: flow.value.rev, ...data }),
  } : { cache: 'no-store' });
  if (response.status === 409) {
    const locked = action === 'resume';
    favFailed.value = false;
    await restore();
    if (locked && flow.value.applying) throw Error('Отправка уже идёт. Если другая вкладка закрыта, повторите через минуту.');
    throw Object.assign(Error('Стопка обновлена в другом окне или уже отправляется. Проверьте текущий прогресс.'), { conflict: true });
  }
  if (!response.ok) throw Error('Не удалось получить или сохранить стопку. Проверьте соединение и вход в Yoru.');
  const saved = await response.json();
  if (action === 'pick') await delay(120);
  flow.value = action ? { ...flow.value, ...saved } : saved;
}
async function run(task) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try { await task(); }
  catch (e) { error.value = e.message; }
  finally { busy.value = false; }
}
// Warm only the selected deck. Keep the queue bounded even for 100 cards.
async function preloadPosters(deck) {
  const pool = titles.value;
  if (coverSource() === 'anilist') await loadArt(deck);
  let cursor = 0;
  async function worker() {
    while (!disposed && pool === titles.value && cursor < deck.length) {
      const i = cursor++;
      const anime = pool.get(deck[i]);
      if (!anime) continue;
      const image = new Image();
      image.fetchPriority = i < 2 ? 'high' : 'low';
      const loaded = new Promise(resolve => { image.onload = image.onerror = resolve; });
      image.src = posterArtwork(anime, true).src;
      await loaded;
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
}
async function restore() {
  details.value = '';
  await request();
  Object.assign(filters, flow.value.filters);
  const items = await getAnimesByIds(flow.value.deck);
  titles.value = new Map(items.map(a => [a.id, a]));
  if (current.value) void preloadPosters(flow.value.deck.slice(index.value));
}
async function start() {
  if (filters.from > filters.to || filters.min > filters.max) throw Error('Проверьте границы диапазонов.');
  if (!await loadRates(true)) throw Error('Сначала войдите через Shikimori.');
  const known = new Set([...rates.by.keys(), ...flow.value.seen, ...flow.value.skipped]);
  const pool = new Map();
  const { from, to, min, max, kind, status, genres, size } = filters;
  const season = from === 1900 && to === new Date().getFullYear() + 5 ? '' : from === to ? String(from) : from + '_' + to;
  for (let page = 1; page <= 10 && pool.size < size; page++) {
    if (disposed) return;
    const items = await listAnimes({ order: 'random', page, limit: 50, season,
      kind: kind.join(','), status: status.join(','), genre: genres.join(',') });
    for (const a of items) {
      if (!known.has(a.id) && a.score >= min && a.score <= max && (!season || (a.year >= from && a.year <= to)))
        pool.set(a.id, a);
    }
    if (items.length < 50) break;
  }
  if (!pool.size) throw Error('В этой выборке нет новых тайтлов. Попробуйте ещё раз или расширьте фильтры.');
  const ids = [...pool.keys()];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  titles.value = pool;
  const deck = ids.slice(0, size);
  void preloadPosters(deck);
  intro.value = true;
  try {
    await request('start', { deck, filters });
    await delay(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1150);
  } finally { intro.value = false; }
}
function resetDrag() { pointer.value = null; drag.x = drag.y = 0; }
function pick(choice) {
  if (busy.value || !current.value) return;
  pointer.value = null;
  details.value = '';
  const d = Math.max(innerWidth, innerHeight);
  drag.x = choice === 'completed' ? d : choice === 'skip' ? -d : 0;
  drag.y = choice === 'watching' ? d : choice === 'planned' ? -d : 0;
  run(async () => {
    try { await request('pick', { choice }); }
    finally { resetDrag(); }
  });
}
function down(e) {
  if (busy.value || e.button || pointer.value) return;
  e.currentTarget.setPointerCapture(e.pointerId);
  pointer.value = e;
}
function move(e) {
  if (pointer.value?.pointerId !== e.pointerId) return;
  drag.x = e.clientX - pointer.value.clientX;
  drag.y = e.clientY - pointer.value.clientY;
}
function up(e) {
  if (pointer.value?.pointerId !== e.pointerId) return;
  move(e);
  if (direction.value) return pick(direction.value);
  const tap = Math.hypot(drag.x, drag.y) < 8;
  resetDrag();
  if (tap) describe();
}
function describe() {
  if (details.value) { details.value = ''; return; }
  run(async () => { details.value = (await getAnime(current.value.id))?.description || 'Описание отсутствует.'; });
}
function undo() {
  details.value = '';
  run(() => request('undo'));
}
function keys(e) {
  if (details.value) {
    if (e.key === 'Escape') { e.preventDefault(); details.value = ''; }
    return;
  }
  if (!current.value || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,.pop,[contenteditable]') ||
      document.querySelector('.pop,dialog[open],[aria-modal="true"]')) return;
  const choice = { ArrowLeft:'skip', ArrowRight:'completed', ArrowUp:'planned', ArrowDown:'watching' }[e.key];
  if (!choice) return;
  e.preventDefault();
  e.stopPropagation();
  if (!e.repeat) pick(choice);
}

// Checkpoint after each title. A failed favourite can be retried without posting the rate again.
async function apply(withoutFavorite = false) {
  if (cards.value.some((a,i) => i >= flow.value.cursor && flow.value.picks[i] !== 'skip' && !titles.value.has(a.id))) {
    await restore();
    throw Error('Обновили данные стопки. Проверьте доступность тайтлов и повторите отправку.');
  }
  await request(flow.value.applying ? 'resume' : 'apply');
  favFailed.value = false;
  try {
    if (flow.value.picks.some(choice => choice !== 'skip') && !await loadRates(true)) throw Error('Войдите через Shikimori.');
    let favorites;
    while (flow.value.applying) {
      if (disposed) { await request('pause'); break; }
      const i = flow.value.cursor;
      const a = cards.value[i], choice = flow.value.picks[i];
      if (choice !== 'skip') {
        if (!rates.by.has(a.id)) {
          if (!titles.value.has(a.id)) throw Error('Данные тайтла недоступны. Обновите страницу.');
          await saveRate(a, choice === 'watching' || choice === 'planned' ? { status: choice } :
            { status: 'completed', episodes: a.episodes || a.aired || 0 });
        }
        if (choice === 'favorite' && !withoutFavorite) {
          try {
            favorites ??= (await rest('/users/' + state.auth.user.id + '/favourites')).animes || [];
            if (!favorites.some(item => +item.id === a.id))
              await rest('/favorites/Anime/' + a.id, { method: 'POST' });
          } catch (e) {
            favFailed.value = true;
            throw Error('Не удалось добавить «' + a.title + '» в избранное. ' + e.message);
          }
        }
      }
      withoutFavorite = false;
      await request('advance');
    }
  } catch (e) {
    if (flow.value.applying && flow.value.until && !e.conflict) await request('pause');
    throw e;
  }
}
onMounted(() => { run(restore); window.addEventListener('keydown', keys, true); });
onUnmounted(() => { disposed = true; window.removeEventListener('keydown', keys, true); });
</script>

<template>
  <main id="view" data-page="stackflow" tabindex="-1">
    <section class="sf">
      <header>
        <h1>Stack<span>Flow</span></h1>
        <strong v-if="cards.length">{{ flow.applying ? flow.cursor : index }} / {{ cards.length }}</strong>
        <span v-else-if="flow">{{ flow.seen.length }} отмечено · {{ flow.skipped.length }} пропущено</span>
      </header>
      <p v-if="error" role="alert">{{ error }}</p>
      <button v-if="!flow && !busy" class="btn ghost" @click="run(restore)">Повторить</button>
      <div v-else-if="!flow" class="loading"><span class="spin"></span></div>
      <form v-else-if="!cards.length" @submit.prevent="run(start)">
        <div class="welcome">
          <div class="fan" aria-hidden="true"><i v-for="i in 3" :key="i" class="back"></i></div>
          <div>
            <h2>{{ flow.batches ? 'Ещё одну стопку?' : 'Что вы уже смотрели?' }}</h2>
            <p>{{ flow.batches ? 'Разобрано стопок — ' + flow.batches + '. Предыдущие карточки не повторятся.' : 'Соберите стопку из тайтлов, которых ещё нет в вашем списке. Свайпом отмечайте знакомые и пропускайте остальные.' }}</p>
            <p>Прогресс сохраняется в Yoru. Изменения попадут в Shikimori только после проверки всей стопки.</p>
          </div>
        </div>
        <fieldset :disabled="busy">
          <div class="ranges">
            <label>Карточек
              <select v-model="filters.size"><option v-for="n in [10,25,50,100]" :key="n" :value="n">{{ n }}</option></select>
            </label>
            <label>Рейтинг
              <input v-model.number="filters.min" aria-label="Минимальный рейтинг" type="number" min="0" max="10" step=".1" required>–
              <input v-model.number="filters.max" aria-label="Максимальный рейтинг" type="number" min="0" max="10" step=".1" required>
            </label>
            <label>Годы
              <input v-model.number="filters.from" aria-label="Год от" type="number" min="1900" max="2100" required>–
              <input v-model.number="filters.to" aria-label="Год до" type="number" min="1900" max="2100" required>
            </label>
          </div>
          <AnimeFilters :filters="filters" prefix="stack" hide-season @change="Object.assign(filters,$event)" />
          <div class="tools">
            <button type="submit" class="btn primary">{{ busy ? 'Собираем…' : flow.batches ? 'Продолжить' : 'Собрать стопку' }}</button>
            <button v-if="flow.skipped.length" type="button" class="btn ghost" @click="run(() => request('reset'))">Вернуть пропущенные в подбор</button>
            <a v-if="flow.batches" href="#library" class="btn ghost">Моё</a>
          </div>
        </fieldset>
      </form>
      <template v-else>
        <progress aria-label="Прогресс стопки" :max="cards.length" :value="flow.applying ? flow.cursor : index"></progress>
        <div v-if="current" class="play">
          <div class="stage" :class="{intro}">
            <i v-for="n in Math.min(5, cards.length-index)" :key="n" class="back"
              :style="{ '--i': n, transform: 'translateY('+ n*3 +'px) scale('+(1-n*.022)+')' }"></i>
            <article v-for="card in visibleCards" :key="card.id" class="face"
              :class="{ behind: card !== current, dragging: card === current && pointer }" :inert="card !== current"
              :style="card === current ? { transform: 'translate('+drag.x+'px,'+drag.y+'px) rotate('+drag.x/14+'deg)' } : null"
              @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="resetDrag" @lostpointercapture="pointer?.pointerId === $event.pointerId && resetDrag()">
              <span class="art" v-html="posterHTML(card,true)"></span>
              <span class="caption"><small>{{ [KIND[card.kind], card.year, STATUS[card.status]].filter(Boolean).join(' · ') }}</small>
                <b>{{ card.title }}</b><small v-if="card.score">★ {{ card.score }}</small></span>
              <template v-if="card === current">
                <strong v-if="direction" class="hint" :data-action="direction">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><use :href="'/yoru-icons.svg#'+choices[direction][2]"/></svg>
                  {{ choices[direction][1] }}
                </strong>
                <div v-if="details" class="details" tabindex="0" @pointerdown.stop>
                  <h2>{{ card.title }}</h2>{{ details }}
                </div>
                <button class="info" :aria-expanded="!!details" :aria-label="details ? 'Закрыть описание' : 'Описание тайтла'"
                  @pointerdown.stop @click="describe">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path v-if="details" d="M6 6l12 12M6 18 18 6"/>
                    <path v-else d="M12 7h.01M10.5 11H12v6m-2 0h4"/>
                  </svg>
                </button>
              </template>
            </article>
          </div>
          <div class="actions" role="group" aria-label="Действия с карточкой">
            <button type="button" class="action undo" :disabled="busy || !index" aria-label="Отменить" title="Отменить" @click="undo">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-2"/></svg>
            </button>
            <button v-for="([arrow,label,icon], key) in choices" :key="key" class="action" :data-action="key"
              :aria-label="label" :title="arrow+' '+label" :class="{ selected: direction === key }"
              :disabled="busy" @click="pick(key)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><use :href="'/yoru-icons.svg#'+icon"/></svg>
            </button>
          </div>
          <Teleport to="body">
            <div v-if="direction" class="swipe-glow" aria-hidden="true" :data-action="direction"></div>
          </Teleport>
        </div>
        <div v-else class="review">
          <h2>{{ flow.applying ? 'Отправка в Shikimori' : 'Проверьте стопку' }}</h2>
          <p>Пропуски сохраняются только в Yoru. Тайтлы, уже добавленные в список с другого устройства, сохранят свой статус.</p>
          <div class="tools">
            <button class="btn primary" :disabled="busy" @click="run(() => apply())">{{ busy ? 'Отправляем…' : flow.applying ? 'Продолжить отправку' : 'Подтвердить и отправить' }}</button>
            <button v-if="!flow.applying" class="btn ghost" :disabled="busy" @click="undo">↶ Отменить</button>
            <button v-if="favFailed" class="btn ghost" :disabled="busy" @click="run(() => apply(true))">Продолжить без добавления в избранное для этой карточки</button>
          </div>
          <div v-for="(a,i) in cards" :key="a.id" class="row">
            <span v-html="posterHTML(a)"></span><b>{{ a.title }}</b>
            <small>{{ i < flow.cursor ? '✓ ' : '' }}{{ flow.picks[i] === 'favorite' ? 'Просмотрено + в избранное' : choices[flow.picks[i]][1] }}</small>
          </div>
        </div>
      </template>
    </section>
  </main>
</template>

<style scoped>
.sf { max-width:900px; margin:auto; padding-bottom:40px }
header,.tools,.ranges,.welcome,.play,label,.row { display:flex; align-items:center; gap:12px }
header { justify-content:space-between; margin-bottom:18px }
header>span,p,label { color:var(--muted) }
h1,h2,.caption b { font-family:var(--display); line-height:1.2 }
h1 { font-size:clamp(23px,4vw,40px) }
h1 span,strong,small { color:var(--accent-text) }
p { line-height:1.5; margin:12px 0 }
[role=alert] { background:var(--night-3); padding:14px; border-radius:12px; color:var(--text) }
form,.review { background:var(--night-2); border:1px solid var(--line); padding:clamp(16px,3vw,32px); border-radius:24px }
.welcome { gap:40px; margin-bottom:24px }
.back,.art { position:absolute; inset:0; border-radius:inherit }
.back { background:url('/brand/frame-portrait.svg') center/100% 100% no-repeat,url('/logo.svg') center/42% auto no-repeat,#100e0e; border:1px solid #ecb866 }
.fan { position:relative; flex:none; width:116px; aspect-ratio:2/3; margin:10px 24px; border-radius:10px }
.fan i:first-child { transform:translateX(-22%) rotate(-12deg) }
.fan i:nth-child(2) { transform:translateX(22%) rotate(12deg) }
fieldset { min-width:0; padding:20px 0 0; border:0; border-top:1px solid var(--line) }
.tools,.ranges { flex-wrap:wrap; margin:16px 0 }
.ranges { justify-content:space-between; margin-top:0 }
label { gap:7px; font-size:14px }
input,select { color:var(--text); background:var(--night); border:1px solid var(--line); border-radius:10px; padding:9px; width:80px }
progress { appearance:none; display:block; width:100%; height:5px; background:var(--night-3); border:0; border-radius:999px; overflow:hidden; margin-bottom:24px }
progress::-webkit-progress-bar { background:transparent }
progress::-webkit-progress-value { background:var(--lantern); border-radius:999px; transition:width .2s ease }
progress::-moz-progress-bar { background:var(--lantern); border-radius:999px }
.play { flex-direction:column; gap:26px; padding:0 0 20px }
/* Clip at the page edges so a flying card never enlarges the scroll area. */
#view[data-page="stackflow"] { overflow:hidden; overflow:clip; min-width:0 }
.stage { position:relative; z-index:1; width:min(90%,400px,max(230px,calc((100dvh - 340px) / 1.5))); aspect-ratio:2/3; border-radius:20px; perspective:1000px }
.face { position:absolute; inset:0; width:100%; border-radius:inherit; overflow:hidden; background:#141111; color:#fff; touch-action:none; user-select:none; cursor:grab; transition:transform .19s; padding:0; border:1px solid #efc78388 }
.face.dragging { transition:none; cursor:grabbing }
.face>* { pointer-events:none }
.art :deep(img),.row :deep(img) { width:100%; height:100%; object-fit:cover }
.caption { position:absolute; inset:0; display:flex; flex-direction:column; justify-content:end; text-align:left; padding:6%; gap:8px; background:linear-gradient(transparent 25%,#09070970 52%,#090709fa) }
.caption b { font-size:clamp(16px,2vw,24px); display:-webkit-box; -webkit-line-clamp:5; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:anywhere }
.caption small { color:#ffda92 }
.face.behind { transform:translateY(8px) scale(.978); pointer-events:none; filter:brightness(.85) }
.face .info,.face .details { pointer-events:auto; touch-action:pan-y }
.face .info,.action {
  display:grid; place-items:center; border-radius:50%; padding:0;
  background:var(--night-2); border:1px solid var(--line); color:var(--tone,var(--text));
}
.face .info { position:absolute; bottom:14px; right:14px; width:40px; height:40px; color:white; background:#141214da; border-color:#fff5 }
.info svg,.action svg,.hint svg { width:24px; height:24px; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; --icon-ink:currentColor }
.caption { padding-right:60px }
.details { position:absolute; inset:0; overflow:auto; overscroll-behavior:contain; background:#100e10ed; color:#f8f2ea; padding:24px 20px 70px; line-height:1.55; cursor:auto; user-select:text }
.details h2 { font-size:19px; margin-bottom:12px; color:#f4cd8a }
[data-action=skip] { --tone:#ff8286; --edge:left center }
[data-action=watching] { --tone:#83bbff; --edge:center bottom }
[data-action=planned] { --tone:#ffcf74; --edge:center top }
[data-action=completed] { --tone:#74dfa6; --edge:right center }
.swipe-glow { position:fixed; inset:0; pointer-events:none; z-index:5; background:radial-gradient(ellipse 58% 64% at var(--edge),var(--tone),transparent 90%); opacity:.32 }
.hint { position:absolute; top:5%; left:50%; transform:translateX(-50%); display:flex; align-items:center; gap:7px; width:max-content; max-width:92%; background:#100e10ef; border:1px solid currentColor; border-radius:14px; padding:9px 13px; font-size:14px; color:var(--tone); box-shadow:0 3px 14px #0005 }
.hint svg { flex:none; width:19px; height:19px }
.actions { display:flex; align-items:center; justify-content:center; gap:clamp(6px,2vw,14px) }
.action { width:clamp(44px,13vw,56px); aspect-ratio:1; box-shadow:0 4px 12px #0002; border-color:color-mix(in srgb,currentColor 40%,var(--line)) }
.action.undo { width:44px; color:var(--muted) }
.action:disabled:not(.selected) { opacity:.48 }
.action:is(:enabled:hover,:focus-visible,.selected),.info:hover { border-color:currentColor; background:color-mix(in srgb,currentColor 16%,var(--night-2)) }
html[data-color-scheme="light"] .action:not(.undo) { background:#221f21 }
.row { border-top:1px solid var(--line); padding:9px 0 }
.row span { width:38px; height:56px; border-radius:6px; overflow:hidden; flex:none }
.row b { flex:1; overflow-wrap:anywhere }
.row small { max-width:35%; text-align:right }
.intro .back { animation:deal .35s calc(var(--i)*.09s) backwards }
.intro .face:not(.behind) { animation:flip .5s .65s backwards }
@keyframes deal { from { opacity:0; transform:translate(-80%, -50%) rotate(-25deg) } }
@keyframes flip { from { transform:rotateY(-90deg); opacity:0 } to { transform:rotateY(0); opacity:1 } }
@media(max-width:940px) {
  .sf { padding-inline:16px }
}
@media(max-width:760px) {
  .sf { padding-bottom:12px }
  header { margin-bottom:10px }
  header strong { font-size:14px; font-variant-numeric:tabular-nums; white-space:nowrap }
  .ranges label { width:100% }
  .ranges label > :first-child { margin-left:auto }
  .ranges input { width:min(80px,21vw); min-width:0; padding-inline:6px }
  .tools .btn { max-width:100%; white-space:normal; height:auto }

  header>span { font-size:12px; text-align:right }
  .welcome { flex-direction:column; gap:16px }
  .fan { width:84px }
  .stage { width:min(100%,82vw,370px,max(160px,calc((100svh - 306px) / 1.5))) }
  .play { gap:20px }
  progress { height:4px; margin-bottom:16px }
}
@media(prefers-reduced-motion:reduce) { .face,.intro .back,.intro .face { animation:none; transition:none } }
</style>
