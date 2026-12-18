<script setup>
import { computed, ref, useId, onMounted, onBeforeUnmount, watch } from 'vue';
import { area, line, curveMonotoneX } from 'd3-shape';
import { heatmapRectCells } from './heatmap-rect-cells';
import { evenlySpacedLabelIndices } from './area-value-label-layout';
import { getBarValueLabelLayout } from './bar-value-label-layout';
const props = defineProps({ items:Array, mode:String, label:String });
const gradient = 'area-' + useId();
const root = ref(null), width = ref(560);
let observer;
onMounted(() => {
  observer = new ResizeObserver(([e]) => { if (e.contentRect.width) width.value = Math.max(220, e.contentRect.width); });
  observer.observe(root.value);
});
onBeforeUnmount(() => observer?.disconnect());
const hover = ref(null), pinned = ref(null);
watch(() => props.items, () => { hover.value = pinned.value = null; });
const index = computed(() => hover.value ?? pinned.value ?? props.items.length - 1);
const peak = computed(() => Math.max(1,...props.items.map(d => d.value)));
const rows = computed(() => Math.min(7, Math.max(1, Math.ceil(props.items.length / Math.max(8, Math.floor(width.value/42))))));
const height = computed(() => props.mode==='heat' ? rows.value*32+4 : 198);
const points = computed(() => {
  const count = props.items.length, w = width.value;
  if (props.mode==='heat') {
    const n = rows.value, cols = Math.ceil(count/n);
    return heatmapRectCells({
      data:Array.from({length:cols},(_,i)=>props.items.slice(i*n,i*n+n)),bins:d=>d,count:d=>d.value,
      binWidth:w/cols,binHeight:32,gap:4,xScale:i=>i*w/cols,yScale:i=>i*32,
      opacityScale:v=>.1+.9*Math.sqrt(v/peak.value),
    }).flat().map(c=>({...c.bin,...c}));
  }
  const bar = props.mode==='bar', step = (w-12)/Math.max(count,1);
  const labels = evenlySpacedLabelIndices(count,bar?count:Math.max(2,Math.floor(w/75)));
  return props.items.map((d,i)=>{
    const x = bar ? 6+(i+.5)*step : count===1 ? w/2 : 26+(w-52)*i/(count-1);
    const y = 164-140*d.value/peak.value, bw = Math.min(42,step*.73);
    const label=getBarValueLabelLayout({x:x-bw/2,y,width:bw,height:164-y,labelWidth:String(d.value).length*7,isHorizontal:false,orientation:'horizontal',position:'top'});
    return {...d,x,y,bw,label,tick:labels.includes(i),left:i?(x+(bar?x-step:x-(w-52)/(count-1)))/2:0,
      right:i===count-1?w:x+(bar?step:(w-52)/(count-1))/2};
  });
});
const fillPath=computed(()=>area().curve(curveMonotoneX).x(d=>d.x).y0(164).y1(d=>d.y)(points.value));
const linePath=computed(()=>line().curve(curveMonotoneX).x(d=>d.x).y(d=>d.y)(points.value));
function toggle(i){ pinned.value=pinned.value===i?null:i; }
</script>
<template>
  <div ref="root" class="series">
    <svg :width="width" :height="height" :viewBox="'0 0 '+width+' '+height" role="group" :aria-label="label">
      <defs><linearGradient :id="gradient" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".48"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs>
      <path v-if="mode!=='heat'" :d="'M0 24H'+width+'M0 94H'+width+'M0 164H'+width" stroke="var(--line)" stroke-dasharray="4 4"/>
      <template v-if="mode==='area'">
        <path class="area" :d="fillPath" :fill="'url(#'+gradient+')'"/>
        <path :d="linePath" fill="none" stroke="currentColor" stroke-width="2.5"/>
      </template>
      <g v-for="(p,i) in points" :key="i" tabindex="0" role="button" :aria-label="p.detail" :aria-pressed="pinned===i"
        @focus="hover=i" @blur="hover=null" @pointerenter="hover=i" @pointerleave="hover=null"
        @click="toggle(i)" @keydown.enter.prevent="toggle(i)" @keydown.space.prevent="toggle(i)" @keydown.esc="pinned=null">
        <rect v-if="mode==='heat'" :x="p.x+2" :y="p.y" :width="p.width" :height="p.height" rx="5" fill="currentColor"
          :fill-opacity="p.opacity" :stroke="i===index?'var(--text)':'none'"/>
        <template v-else>
          <template v-if="mode==='bar'">
            <rect class="rating-column" :x="p.x-p.bw/2" :y="p.y" :width="p.bw" :height="164-p.y" :rx="Math.min(6,p.bw/3)" :fill="p.color" :opacity="hover==null || index===i ? 1 : .55"/>
            <text :x="p.x" :y="p.label.fits?p.label.y+4:p.y-6" :fill="p.label.fits?'#191718':'var(--text)'">{{ p.value }}</text>
          </template>
          <template v-else-if="i===index">
            <path :d="'M'+p.x+' 164V'+p.y" stroke="currentColor" stroke-dasharray="3 3"/>
            <circle :cx="p.x" :cy="p.y" r="5" fill="currentColor" stroke="var(--night-2)" stroke-width="2"/>
          </template>
          <text v-if="p.tick" :x="p.x" y="188" fill="var(--muted)">{{ p.tickLabel }}</text>
          <rect :x="p.left" :width="p.right-p.left" height="198" fill="transparent"/>
        </template>
      </g>
    </svg>
    <div v-if="mode==='heat'" class="scale">Меньше <i/> Больше</div>
    <output>{{ items[index]?.detail }}</output>
  </div>
</template>
<style scoped>
.series { width:100%; min-width:0; color:var(--lantern); margin-block:12px; }
svg { display:block; max-width:100%; overflow:visible; }
g { cursor:pointer; }
text { font:600 11px var(--body,sans-serif); text-anchor:middle; }
output,.scale { display:flex; align-items:center; gap:8px; color:var(--muted); font-size:13px; margin-top:10px; }
.scale { justify-content:flex-end; font-size:12px; }
i { width:68px; height:9px; border-radius:3px; background:linear-gradient(90deg,transparent,var(--lantern)); }
@media(prefers-reduced-motion:no-preference) {
  .rating-column,.area { transform-origin:0 164px; animation:grow .35s ease-out; }
  rect { transition:fill-opacity .2s,opacity .2s; }
}
@keyframes grow { from { transform:scaleY(.04); opacity:.5; } }
</style>