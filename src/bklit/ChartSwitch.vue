<script setup>
import { watch } from 'vue';
const props = defineProps({ options: Array, name: String });
const mode = defineModel({ type: String, required: true });
const key = 'yoru.chart.' + props.name;
try {
  const saved = localStorage.getItem(key);
  if (props.options.some(([id]) => id === saved)) mode.value = saved;
} catch {}
watch(mode, value => { try { localStorage.setItem(key, value); } catch {} });
</script>
<template>
  <div class="switch" role="group" :aria-label="'Вид графика «' + name + '»'">
    <button v-for="[id,label] in options" :key="id" type="button" :aria-pressed="mode === id" @click="mode = id">{{ label }}</button>
  </div>
</template>
<style scoped>
.switch { display:inline-flex; align-self:flex-start; background:var(--night); padding:3px; border-radius:24px; gap:2px; margin:10px 0; }
button { border-radius:20px; padding:7px 12px; font-size:13px; font-weight:600; color:var(--muted); }
button[aria-pressed=true] { color:var(--lantern-ink); background:var(--lantern); }
button[aria-pressed=false]:is(:focus-visible,:hover) { color:var(--text); background:var(--night-3); }
</style>