<script setup>
import { ref, computed } from 'vue';
import { pie } from 'd3-shape';
import { arcPath } from './arc-path';
const props = defineProps({ items:Array, total:Number, caption:{type:String,default:'Всего'}, rings:Boolean, selected:[String,Number] });
const emit = defineEmits(['select']);
const hover = ref(null);
const tau = 2 * Math.PI;
const paths = computed(() => {
  const data = props.items.filter(d => d.value > 0);
  if (props.rings) {
    const spacing = 51 / data.length;
    return data.map((item,i) => {
      const r = 104 - i * spacing, inner = r - spacing * .78;
      return { item, track:arcPath(inner,r,0,tau), path:arcPath(inner,r,0,tau*item.value/item.max,spacing/2) };
    });
  }
  return pie().sort(null).value(d=>d.value)(data).map(({data:item,startAngle,endAngle}) =>
    ({ item, share:Math.round(100*item.value/props.total), angle:(startAngle+endAngle)/2,
      path: arcPath(64,103,startAngle,endAngle,5,Math.min(.035,(endAngle-startAngle)*.25)) }));
});
const fmt = n => n.toLocaleString('ru-RU');
</script>
<template>
  <div class="polar" :class="{rings}">
    <svg viewBox="-112 -112 224 224" aria-hidden="true">
      <g v-for="{item,track,path,angle,share} in paths" :key="item.key" :style="{color:item.color}"
        @pointerenter="hover=item.key" @pointerleave="hover=null" @click="emit('select',item.key)">
        <path v-if="track" :d="track" fill="var(--line)" />
        <path :d="path" fill="currentColor" :class="{hot:hover===item.key || selected===item.key, dim:hover!=null && hover!==item.key}" />
        <text v-if="!rings && share>=9" :x="Math.sin(angle)*83" :y="-Math.cos(angle)*83+4"
          text-anchor="middle" fill="#171310" font-size="11" font-weight="700" pointer-events="none">{{ share }}%</text>
      </g>
      <text y="3" text-anchor="middle" fill="var(--text)" font-size="24" font-weight="700">{{ fmt(total) }}</text>
      <text y="22" text-anchor="middle" fill="var(--muted)" font-size="12">{{ caption }}</text>
    </svg>
    <div class="legend">
      <button v-for="item in items" :key="item.key" type="button" :aria-pressed="selected===item.key"
        :class="{hot:hover===item.key}" @click="emit('select',item.key)" @pointerenter="hover=item.key" @pointerleave="hover=null"
        @focus="hover=item.key" @blur="hover=null">
        <i :style="{background:item.color}"/><span>{{ item.label }}</span><b>{{ fmt(item.value) }}</b>
      </button>
    </div>
  </div>
</template>
<style scoped>
.polar { display:flex; flex-wrap:wrap; align-items:center; justify-content:center; gap:12px; margin:auto 0; padding:10px 0; }
svg { width:100%; aspect-ratio:1; height:auto; flex:1 1 152px; min-width:0; max-width:225px; overflow:visible; }
.rings svg { max-width:280px; }
.legend { flex:1 1 145px; display:grid; gap:2px; }
button { display:flex; align-items:center; gap:8px; padding:6px 9px; color:var(--muted); border-radius:10px; text-align:left; font-size:13px; min-height:32px; }
button.hot,button[aria-pressed=true] { background:var(--night-3); color:var(--accent-text); }
i { width:9px; height:9px; border-radius:50%; flex:none; }
b { color:var(--text); margin-left:auto; }
g { cursor:pointer; }
path { transform-origin:0 0; }
.dim { opacity:.5; }
path.hot { filter:brightness(1.12); transform:scale(1.035); }
.rings path.hot { transform:none; }
@media(prefers-reduced-motion:no-preference){ path { transition:opacity .2s,transform .2s; } svg { animation:polar-in .32s ease-out; } }
@keyframes polar-in { from { opacity:0; transform:scale(.94); } }
</style>