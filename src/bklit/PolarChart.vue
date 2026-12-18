<script setup>
import { ref, computed } from 'vue';
import { pie } from 'd3-shape';
import { arcPath } from './arc-path';
const props = defineProps({ items:Array, total:Number, caption:{type:String,default:'Всего'}, compact:Boolean, rings:Boolean, selected:[String,Number] });
const emit = defineEmits(['select']);
const hover = ref(null);
const highlighted = computed(() => props.items.find(i => i.key === (hover.value ?? props.selected)));
const tau = 2 * Math.PI;
const paths = computed(() => {
  const data = props.rings ? props.items : props.items.filter(d => d.value > 0);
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
  <div class="polar" :class="{rings,compact}">
    <svg viewBox="-112 -112 224 224" role="group" :aria-label="rings ? 'Прогресс достижений' : 'Распределение тайтлов'">
      <g v-for="{item,track,path,angle,share} in paths" :key="item.key" :style="{color:item.color}"
        :tabindex="compact ? 0 : undefined" :role="compact ? 'button' : undefined"
        :aria-label="compact ? item.label + ' · ' + item.value : undefined"
        :aria-pressed="compact ? selected===item.key : undefined"
        @focus="hover=item.key" @blur="hover=null" @keydown.enter.prevent="emit('select',item.key)"
        @keydown.space.prevent="emit('select',item.key)" @pointerenter="hover=item.key" @pointerleave="hover=null" @click="emit('select',item.key)">
        <path v-if="track" :d="track" fill="var(--line)" />
        <path :d="path" fill="currentColor" :class="{hot:hover===item.key || selected===item.key, dim:hover!=null && hover!==item.key}" />
        <text v-if="!rings && share>=9" :x="Math.sin(angle)*83" :y="-Math.cos(angle)*83+4"
          text-anchor="middle" fill="#171310" font-size="11" font-weight="700" pointer-events="none">{{ share }}%</text>
      </g>
      <g v-if="highlighted && !rings" pointer-events="none" text-anchor="middle">
        <text y="-15" fill="var(--muted)" font-size="12">{{ highlighted.label }}</text>
        <text y="10" fill="var(--text)" font-size="22" font-weight="700">{{ fmt(highlighted.value) }}</text>
        <text y="29" fill="var(--accent-text)" font-size="12">{{ (highlighted.value / total * 100).toLocaleString('ru-RU',{maximumFractionDigits:1}) }}%</text>
      </g>
      <g v-else pointer-events="none" text-anchor="middle">
        <text y="3" fill="var(--text)" font-size="24" font-weight="700">{{ rings ? (highlighted || items[0]).value + '%' : fmt(total) }}</text>
        <text y="22" fill="var(--muted)" font-size="12">{{ caption }}</text>
      </g>
    </svg>
    <div v-if="!compact" class="legend">
      <button v-for="item in items.filter(d=>rings || d.value)" :key="item.key" type="button" :aria-pressed="selected===item.key"
        :class="{hot:hover===item.key}" @click="emit('select',item.key)" @pointerenter="hover=item.key" @pointerleave="hover=null"
        @focus="hover=item.key" @blur="hover=null">
        <i :style="{background:item.color}"/><span>{{ rings ? item.label : item.key }}</span><b>{{ fmt(item.value) }}{{ rings ? '%' : '' }}</b>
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
.polar:not(.rings) { flex-direction:column; gap:4px; padding:0; }
.polar:not(.rings) svg { flex:none; width:min(100%,310px); max-width:none; }
.polar:not(.rings) .legend { flex:none; display:flex; flex-wrap:wrap; justify-content:center; gap:3px; }
.polar:not(.rings) button { gap:5px; font-size:12px; padding:4px 7px; min-height:30px; }
.polar:not(.rings) b { margin-left:3px; }
.rings button[aria-pressed=true] { box-shadow:inset 0 0 0 1px var(--line); }
</style>