<script setup>
import { ref, onMounted } from 'vue';
import { favoritesRequest } from './favorites.js';
const props = defineProps({ anime: { type: Object, required: true } });
const selected = ref(false);
const busy = ref(true);
const error = ref('');
onMounted(async () => {
  try { selected.value = (await favoritesRequest()).some(a => a.id === props.anime.id); }
  catch (cause) { error.value = cause.message; }
  finally { busy.value = false; }
});
async function toggle() {
  busy.value = true; error.value = '';
  try { const items = await favoritesRequest(selected.value ? 'DELETE' : 'POST', props.anime); selected.value = items.some(a => a.id === props.anime.id); }
  catch (cause) { error.value = cause.message; }
  finally { busy.value = false; }
}
</script>
<template><div><button class="btn ghost" data-favorite-toggle :aria-pressed="selected" :disabled="busy" @click="toggle">{{ selected ? 'Убрать из избранного' : 'В избранное' }}</button><p v-if="error" role="alert">{{ error }}</p></div></template>
