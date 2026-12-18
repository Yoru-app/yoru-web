<script setup>
import { computed, nextTick, onMounted, ref } from 'vue';
import { franchise, cached } from '../public/js/shiki.js';
import { absUrl, imgSrc, state } from '../public/js/core.js';
import { layoutFranchise, edgePath } from './franchise-map.js';
import placeholder from '../public/brand/cover-placeholder.png';

const props = defineProps({ anime: Object });
const map = ref(null);
const failed = ref(false);
const viewport = ref(null);
const scale = ref(1);
const hover = ref(null);
const focus = ref(null);
const selected = computed(() => focus.value ?? hover.value);
let drag;
let suppressClick = false;
function stopDrag(event) {
  if (event.pointerId === drag?.id) drag = null;
}
function startDrag(event, node) {
  if (!event.isPrimary || event.button || (!node && event.pointerType !== 'mouse')) return;
  suppressClick = false;
  const box = viewport.value;
  drag = { id: event.pointerId, node, x: event.clientX, y: event.clientY,
    left: node?.x ?? box.scrollLeft, top: node?.y ?? box.scrollTop };
  event.currentTarget.setPointerCapture(event.pointerId);
}
function moveDrag(event) {
  if (event.pointerId !== drag?.id) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  if (!drag.node) return viewport.value.scrollTo(drag.left - dx, drag.top - dy);
  if (!suppressClick && Math.hypot(dx, dy) < 5) return;
  suppressClick = true;
  drag.node.x = Math.max(18, Math.min(map.value.width - 126, drag.left + dx / scale.value));
  drag.node.y = Math.max(20, Math.min(map.value.height - 222, drag.top + dy / scale.value));
}
function follow(event) {
  if (suppressClick && event.detail) event.preventDefault();
  suppressClick = false;
}
function fit() {
  const box = viewport.value;
  scale.value = Math.max(.15, Math.min(1, box.clientWidth / map.value.width,
    (box.clientHeight - 2) / map.value.height));
  nextTick(locate);
}
const active = computed(() => map.value?.nodes.find(n => n.id === (selected.value ?? props.anime.id)));
const connected = edge => edge.a === active.value || edge.b === active.value;
function image(node) {
  const url = cached(node.id)?.poster || node.image_url;
  return url ? imgSrc(absUrl(url, state.shikiOrigin)) : placeholder;
}
function center(node, smooth = true) {
  const box = viewport.value;
  if (!box || !node) return;
  box.scrollTo({
    left: (node.x + 54) * scale.value - box.clientWidth / 2,
    top: (node.y + 92) * scale.value - box.clientHeight / 2,
    behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant',
  });
}
function locate() {
  focus.value = hover.value = null;
  center(map.value.nodes.find(n => n.id === props.anime.id));
}
async function zoom(step) {
  const box = viewport.value;
  const x = Math.min(map.value.width / 2, box.clientWidth / 2 / scale.value) + box.scrollLeft / scale.value;
  const y = Math.min(map.value.height / 2, box.clientHeight / 2 / scale.value) + box.scrollTop / scale.value;
  scale.value = Math.max(.15, Math.min(1.6, Math.round((scale.value + step) * 100) / 100));
  await nextTick();
  box.scrollTo(x * scale.value - box.clientWidth / 2, y * scale.value - box.clientHeight / 2);
}
async function load() {
  failed.value = false;
  try {
    const layout = layoutFranchise(await franchise(props.anime.id));
    const extra = Math.min(layout.height, 720);
    layout.height += extra;
    for (const node of layout.nodes) node.y += extra / 2;
    map.value = layout;
    await nextTick();
    center(active.value, false);
  } catch { failed.value = true; }
}
onMounted(load);
</script>

<template>
  <div v-if="failed" class="notice" role="status">
    Не удалось загрузить франшизу
    <button class="btn ghost small" type="button" @click="load">Повторить</button>
  </div>
  <div v-else-if="!map" class="loading"><span class="spin" aria-label="Загрузка франшизы"></span></div>
  <p v-else-if="map.nodes.length < 2" class="notice">У этого тайтла нет других частей на Shikimori.</p>
  <section v-else class="franchise" aria-label="Карта франшизы">
    <div class="tools">
      <span class="legend">Продолжение</span><span class="legend secondary">Другие связи</span>
      <span>№ по дате выхода</span>
      <div class="controls">
        <button type="button" @click="load">Сбросить позиции</button>
        <button type="button" aria-label="Уменьшить" :disabled="scale <= .15" @click="zoom(-.2)">−</button>
        <output>{{ Math.round(scale * 100) }}%</output>
        <button type="button" aria-label="Увеличить" :disabled="scale >= 1.6" @click="zoom(.2)">+</button>
        <button type="button" @click="fit">Обзор</button>
        <button type="button" @click="scale = 1; nextTick(locate)">К тайтлу</button>
      </div>
    </div>
    <div ref="viewport" class="viewport" :style="{ height: map.height + 'px' }" tabindex="0" aria-label="Связи тайтлов"
      @pointerdown="startDrag($event)" @pointerup="stopDrag" @pointercancel="stopDrag" @pointermove="moveDrag" @lostpointercapture="stopDrag">
      <div class="bounds" :style="{ width: map.width * scale + 'px', height: map.height * scale + 'px' }">
        <div class="canvas" :style="{ width: map.width + 'px', height: map.height + 'px', transform: 'scale(' + scale + ')' }">
          <svg :width="map.width" :height="map.height" aria-hidden="true">
            <defs>
              <marker id="franchise-tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0 8 4 0 8Z" fill="var(--accent-text)"/>
              </marker>
            </defs>
            <path v-for="e in map.edges" :key="e.key" :d="edgePath(e)" class="edge"
              :class="{ sequel:e.main, highlighted:connected(e), dim:selected && !connected(e) }"
              :marker-end="e.main ? 'url(#franchise-tip)' : undefined">
              <title>{{ e.a.name }} · {{ e.label }} · {{ e.b.name }}</title>
            </path>
          </svg>
          <a v-for="n in map.nodes" :key="n.id" class="part" draggable="false" @dragstart.prevent @pointerdown.stop="startDrag($event, n)" @click="follow" :href="'#anime-' + n.id"
            :style="{ left:n.x+'px', top:n.y+'px' }" :aria-current="n.id === anime.id ? 'page' : undefined"
            :title="[n.name, n.kind, n.year].filter(Boolean).join(' · ')"
            @mouseenter="hover = n.id" @focus="focus = n.id" @blur="focus = null">
            <span class="cover">
              <img :src="image(n)" loading="lazy" alt="" @error.once="$event.target.src = placeholder">
              <span v-if="n.year">{{ n.year }}</span>
            </span>
            <span class="order" :aria-label="'Номер ' + n.order">{{ n.order }}</span>
            <b>{{ n.name }}</b>
          </a>
        </div>
      </div>
    </div>
    <div v-if="active" class="details">
      <strong>{{ active.name }}</strong>
      <span>{{ [active.kind, active.year].filter(Boolean).join(' · ') }}</span>
      <div class="links">
        <a v-for="link in active.neighbours" :key="link.node.id" :href="'#anime-' + link.node.id">
          <span>{{ link.label }}</span> {{ link.node.name }}
        </a>
      </div>
    </div>
  </section>
</template>

<style scoped>
.notice,.tools,.controls,.details,.links { display:flex; flex-wrap:wrap; align-items:center; gap:10px 18px; }
.notice { padding:34px 0; justify-content:center; color:var(--muted); }
.franchise { margin-top:16px; border:1px solid var(--line); border-radius:var(--r-lg); background:var(--night-2); overflow:hidden; }
.tools,.details { padding:14px 18px; color:var(--muted); font-size:14px; }
.controls { margin-left:auto; gap:6px; }
.controls button { padding:0 12px; min-width:36px; height:36px; background:var(--night-3); border-radius:18px; color:var(--text); }
.controls button:is(:hover,:focus-visible),.links a:is(:hover,:focus-visible) { color:var(--accent-text); }
.controls button:disabled { opacity:.4; }
output { width:48px; text-align:center; font-variant-numeric:tabular-nums; }
.legend::before { content:""; display:inline-block; width:24px; margin-right:8px; vertical-align:middle; border-top:2px solid var(--accent-text); }
.secondary::before { border-top:2px dashed var(--muted); }
.viewport { display:grid; grid-template-columns:max-content; justify-content:safe center; align-content:safe center; overflow:auto; max-height:min(134svh,1440px); border-block:1px solid var(--line); background:radial-gradient(color-mix(in srgb,var(--muted) 14%,transparent) 1px,transparent 1px) center/20px 20px var(--night); }
.bounds { margin:auto; overflow:clip; }
.viewport { cursor:grab; user-select:none; }
.viewport:active { cursor:grabbing; }
.canvas { position:relative; transform-origin:0 0; }
.edge { fill:none; stroke:var(--muted); stroke-width:1.6; stroke-dasharray:5 5; stroke-linejoin:round; }
.sequel,.highlighted { stroke:var(--accent-text); stroke-width:2; }
.sequel { stroke-dasharray:none; }
.dim { opacity:.24; }
.order { display:inline-grid; place-items:center; min-width:24px; height:24px; padding:0 6px; margin-top:7px; border-radius:20px; font-weight:700; color:var(--accent-text); background:var(--night-3); }
.part[aria-current] .order { background:var(--lantern); color:var(--lantern-ink); }
.part { touch-action:none; cursor:grab; position:absolute; width:108px; text-align:center; font-size:13px; color:var(--text); }
.cover { display:block; position:relative; height:150px; border-radius:12px; overflow:hidden; background:var(--night-3); }
.cover img { display:block; width:100%; height:100%; object-fit:cover; }
.cover span { position:absolute; bottom:6px; right:6px; border-radius:12px; padding:2px 8px; background:#0d0b09dc; color:#fff; font-weight:600; }
.part b { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; line-height:17px; overflow:hidden; overflow-wrap:anywhere; margin:4px -16px 0; }
.part[aria-current] .cover { box-shadow:0 0 0 3px var(--night),0 0 0 5px var(--lantern); }
.part[aria-current] .cover span { background:var(--lantern); color:var(--lantern-ink); }
.part:is(:hover,:focus-visible,[aria-current]),.links span { color:var(--accent-text); }
.part:active { cursor:grabbing; z-index:2; }
.part:is(:hover,:focus-visible) .cover { transform:scale(1.05); }
@media(prefers-reduced-motion:no-preference) { .cover { transition:transform .18s ease; } }
.details strong,.links a { color:var(--text); }
.links { width:100%; gap:8px 20px; }
.links span { margin-right:5px; }
@media(max-width:640px) { .tools,.details { padding:12px; font-size:13px; } .controls { margin:0 auto; } }
</style>
