<script setup lang="ts">
const props = defineProps<{ id?: string; episode?: string; catalog?: boolean }>()
const route = useRoute()
const nuxt = useNuxtApp()
const readyPath = useState('legacy-ready-path', () => '')
const shellPath = useState('metadata-shell-path', () => '')
const { data, error } = await useFetch<any[]>(() => '/api/metadata' + (props.id ? '/' + props.id : ''), {
  query: computed(() => ({ ...route.query, ...(props.catalog ? { catalog: '1' } : {}), ...(props.episode ? { episode: props.episode } : {}) })),
  watch: false, retry: 0, immediate: import.meta.server || nuxt.isHydrating,
})
if (error.value?.statusCode === 404) throw createError({ statusCode: 404, statusMessage: 'Аниме или серия не найдены' })
if (error.value?.statusCode === 401 || error.value?.statusCode === 403) throw createError({ statusCode: error.value.statusCode })
shellPath.value = route.fullPath
if (import.meta.client && props.catalog && data.value && nuxt.isHydrating) {
  const { seedCatalogSnapshot } = await import('../../src/ssr-bridge.js')
  seedCatalogSnapshot({ path: location.pathname + location.search, items: data.value })
}
useHead({ title: () => props.id ? `${data.value?.[0]?.title || 'Аниме'}${props.episode ? ' — серия ' + props.episode : ''} — Yoru` : 'Yoru — аниме онлайн' })
</script>

<template>
  <main v-if="shellPath === route.fullPath && readyPath !== route.fullPath" class="ssr-metadata" data-rendering="ssr">
    <p v-if="error" role="status" data-metadata-fallback>Публичные данные временно недоступны. Открываем интерфейс Yoru…</p>
    <h1>{{ id ? data?.[0]?.title || 'Аниме' : catalog ? 'Каталог аниме' : 'Аниме онлайн' }}</h1>
    <p v-if="!data && !error" role="status">Загружаем страницу…</p>
    <h2 v-if="episode">Серия {{ data?.[0]?.episodeNumber }}</h2>
    <p v-if="episode && !data?.[0]?.hasTranslations">Переводов пока нет.</p>
    <p v-if="episode">Плеер загружается в браузере после проверки доступа к видео.</p>
    <article v-for="anime in data" :key="anime.id">
      <h2><NuxtLink :to="'/anime/' + anime.id">{{ anime.title }}</NuxtLink></h2>
      <img v-if="anime.poster" :src="'/img?u=' + encodeURIComponent(anime.poster)" :alt="anime.title" width="160" />
      <p>{{ anime.description }}</p>
      <p>{{ anime.kind }} · {{ anime.status }} · {{ anime.episodes }} серий</p>
    </article>
  </main>
</template>

<style scoped>
.ssr-metadata { max-width: 1120px; padding: 40px; margin: auto; }
</style>
