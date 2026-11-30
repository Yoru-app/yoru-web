<script setup>
import { ref, onMounted } from 'vue';
import { favoritesRequest } from './favorites.js';
const items = ref([]);
const loading = ref(true);
const busy = ref(null);
const error = ref('');
async function refresh() {
  error.value = '';
  try { items.value = await favoritesRequest(); }
  catch (cause) { error.value = cause.message; }
  finally { loading.value = false; }
}
async function remove(anime) {
  busy.value = anime.id;
  try { items.value = await favoritesRequest('DELETE', anime); }
  catch (cause) { error.value = cause.message; }
  finally { busy.value = null; }
}
onMounted(refresh);
</script>
<template>
  <main id="view" data-page="favorites" :data-ready="!loading" tabindex="-1">
    <div class="page-head"><h1 class="page-title">Избранное</h1><p class="page-sub">Сохранённые аниме вашего аккаунта Yoru.</p></div>
    <p v-if="loading" role="status">Загружаем избранное…</p>
    <p v-if="error" role="alert">{{ error }} <button class="btn ghost" @click="refresh">Повторить</button></p>
    <p v-if="!loading && !error && !items.length" class="empty">Пока пусто. Добавьте аниме из его карточки.</p>
    <section class="section"><article v-for="anime in items" :key="anime.id" class="section" data-favorite-item>
      <h2><a :href="`#anime-${anime.id}`">{{ anime.title }}</a></h2>
      <button class="btn ghost" :disabled="busy === anime.id" @click="remove(anime)">Убрать из избранного</button>
    </article></section>
  </main>
</template>
