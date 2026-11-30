<script setup>
import { ref } from 'vue';
import { changingInterface, setInterface, studio } from './interface-mode.js';

const error = ref('');
const options = [
  { id: 'classic', title: 'Классический', description: 'Афиша и горизонтальные подборки' },
  { id: 'studio', title: 'Студия', description: 'Боковое меню и отдельная панель фильтров' },
];
async function choose(event) {
  error.value = '';
  const input = event.target;
  try { await setInterface(input.value); }
  catch {
    const selected = studio.value ? 'studio' : 'classic';
    const group = input.closest('[role="radiogroup"]');
    if (group) group.querySelector(`input[value="${selected}"]`).checked = true;
    error.value = 'Не удалось загрузить оформление. Попробуйте ещё раз.';
  }
}
</script>

<template>
  <section class="set-card">
    <h2 id="interface-title">Вид сайта</h2>
    <div class="interface-options" role="radiogroup" aria-labelledby="interface-title">
      <label v-for="option in options" :key="option.id" class="interface-option">
        <input type="radio" name="site-interface" :value="option.id"
          :checked="studio === (option.id === 'studio')" :disabled="changingInterface" @change="choose">
        <span class="interface-map" :class="option.id" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span><b>{{ option.title }}</b><small>{{ option.description }}</small></span>
      </label>
    </div>
    <p v-if="error" class="set-note" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.interface-options { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr)); gap:10px; margin-top:14px }
.interface-option { display:grid; grid-template-columns:auto minmax(0,1fr); gap:8px; align-content:start; padding:12px; border:1px solid var(--line); border-radius:var(--r-md); cursor:pointer }
.interface-option:has(:checked) { border-color:var(--lantern); background:var(--night) }
.interface-option:has(:focus-visible) { outline:2px solid var(--lantern); outline-offset:2px }
.interface-option input { accent-color:var(--lantern) }
.interface-option small { display:block; color:var(--muted) }
.interface-map { display:grid; grid-template-columns:repeat(3,1fr); grid-template-rows:2fr 1fr; width:min(100%,132px); height:45px; gap:3px }
.interface-option > span:last-child { grid-column:2 }
.interface-map i { background:var(--night-3); border:1px solid var(--line) }
.interface-map i:first-child { grid-column:1/-1; background:color-mix(in srgb,var(--lantern) 35%,var(--night-3)) }
.interface-map.studio { grid-template-columns:.5fr 1.5fr 1fr }
.interface-map.studio i:first-child { grid-column:1; grid-row:1/3 }
.interface-map.studio i:nth-child(2) { grid-column:2/4 }
</style>
