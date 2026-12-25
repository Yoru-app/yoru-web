<script setup>
import { shallowRef } from 'vue';
import { store } from '../public/js/core.js';
import RowPreview from './RowPreview.vue';

const preview = shallowRef(null);
function closePreview(restore = true) {
  const card = preview.value?.card;
  if (!card) return;
  card.classList.remove('peek-active');
  card.removeAttribute('aria-expanded');
  preview.value = null;
  if (restore) card.focus({preventScroll:true});
}
function clickPoster(event) {
  if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const card = event.target.closest('a.card[href^="#anime-"]');
  if (!card || card.target || store.get('homeTitleClick','standard') !== 'kinopoisk') return;
  const id = Number(card.hash.slice(7));
  const section = card.closest('.section');
  if (!id || !section) return;
  event.preventDefault();
  event.stopPropagation();
  if (preview.value?.card === card) return closePreview();
  closePreview(false);
  card.classList.add('peek-active');
  card.setAttribute('aria-expanded','true');
  preview.value = {card, id, section};
}
defineExpose({ clickPoster, closePreview });
</script>

<template>
  <Teleport v-if="preview" :to="preview.section">
    <RowPreview :key="preview.id" :id="preview.id" @close="closePreview()" />
  </Teleport>
</template>
