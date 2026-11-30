<script setup>
import { defineAsyncComponent, onMounted, onBeforeUnmount, watch } from 'vue'
import { initializeInterface } from '../../src/interface-mode.js'
import '../../public/js/hscroll.js'
import '../../src/poster-hover.js'
const nuxt = useNuxtApp()
const App = defineAsyncComponent(() => import('../../src/App.vue'))
const route = useRoute()
const readyPath = useState('legacy-ready-path', () => '')
const shellPath = useState('metadata-shell-path', () => '')
watch(() => route.fullPath, () => { readyPath.value = '' }, { flush: 'sync' })
let observer
onMounted(() => {
  observer = new MutationObserver(() => {
    const view = document.querySelector('#view')
    if (!view) return
    if (route.path === '/catalog' && view.getAttribute('data-ready-path') !== route.fullPath) return
    if (route.path.startsWith('/anime/') && view.getAttribute('data-anime-id') !== String(route.params.id)) return
    if (route.path.startsWith('/watch/') && (view.getAttribute('data-anime-id') !== String(route.params.aid) || view.getAttribute('data-episode-id') !== String(route.params.eid))) return
    const ready = view.getAttribute('data-ready') === 'true' || (view.getAttribute('data-page') === 'home' && view.querySelector('.card, .hero-title, .row-err, .empty, .rows-hidden-note'))
    if (ready && readyPath.value !== route.fullPath) {
      readyPath.value = route.fullPath
      performance.mark('yoru:legacy-content-ready')
    }
  })
  observer.observe(document.getElementById('__nuxt'), { childList: true, subtree: true, attributes: true, attributeFilter: ['data-ready', 'data-ready-path', 'data-anime-id', 'data-episode-id'] })
})
onBeforeUnmount(() => observer?.disconnect())
await initializeInterface(nuxt.vueApp).catch(console.error)
</script>
<template><div :class="{ 'legacy-pending': shellPath === route.fullPath && readyPath !== route.fullPath }"><App /></div></template>
<style scoped>.legacy-pending { position: absolute; inset: 0; visibility: hidden; pointer-events: none; }</style>
