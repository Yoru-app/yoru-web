<script setup>
import { vActiveIndicator } from './motion.js';
import { onBeforeUnmount, ref, watch } from 'vue';
import { animateMotion } from '../public/js/interface-motion.js';

const props = defineProps({ sections: { type: Array, required: true } });
const key = 'yoru.admSection';
const current = ref('users');
let animation;
try {
  const saved = localStorage.getItem(key);
  if (props.sections.some((section) => section.id === saved)) current.value = saved;
} catch { /* хранилище недоступно */ }

watch(current, (id, previous) => {
  animation?.cancel();
  const index = props.sections.findIndex((section) => section.id === id);
  const direction = index > props.sections.findIndex((section) => section.id === previous) ? 1 : -1;
  for (const { id: sectionId, element } of props.sections) {
    element.hidden = sectionId !== id;
    if (!element.hidden && previous) {
      animation = animateMotion(element, [
        { opacity: .48, translate: `${direction * 9}px 0` },
        { opacity: 1, translate: '0 0' },
      ], 220);
    }
  }
  try { localStorage.setItem(key, id); } catch { /* хранилище недоступно */ }
}, { immediate: true });
onBeforeUnmount(() => animation?.cancel());

const ADM_IC = {
  users: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#users-round"/></svg>',
  access: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#shield"/></svg>',
  appearance: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#paintbrush"/></svg>',
  video: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#video"/></svg>',
  app: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#file-text"/></svg>',
  tmdb: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#film"/></svg>',
  admin: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#key"/></svg>',
};
</script>

<template>
  <nav v-active-indicator class="set-nav admin-nav" aria-label="Разделы администрирования">
    <button v-for="section in sections" :key="section.id" class="set-nav-a" type="button"
      :aria-current="section.id === current ? 'page' : undefined" @click="current = section.id">
      <span class="section-icon" v-html="ADM_IC[section.id]" aria-hidden="true"></span>
      <span><b>{{ section.title }}</b><small>{{ section.hint }}</small></span>
    </button>
  </nav>
</template>

<style scoped>.section-icon { display: contents; }</style>
