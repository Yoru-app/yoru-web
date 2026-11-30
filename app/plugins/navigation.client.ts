import { catalog, applyCatalogLocation } from '../../src/catalog.js'

export default defineNuxtPlugin((nuxt) => {
  const router = nuxt.$router
  let initialized = false
  function canonical(hash: string) {
    if (!/^#?(?:anime-\d+|watch-\d+-\d+|cont-\d+-\d+|row-\w+|catalog|schedule|library(?:\/\w+)?|settings(?:\/\w+)?|notifications|search|history|favorites)$/.test(hash)) return '/'
    return '/' + hash.replace(/^#/, '').replace(/^anime-(\d+)$/, 'anime/$1')
      .replace(/^watch-(\d+)-(\d+)$/, 'watch/$1/$2')
  }
  function notify() {
    const route = router.currentRoute.value
    if (['/catalog', '/search'].includes(route.path)) {
      applyCatalogLocation(route.query)
    }
    window.dispatchEvent(new Event('yoru:navigation'))
  }
  function fromHash() {
    if (!location.hash || location.pathname.startsWith('/admin_panel')) return
    const target = canonical(decodeURIComponent(location.hash))
    router.replace({ path: target, hash: '', query: { ...router.currentRoute.value.query, ...(target === '/search' ? { q: catalog.search } : {}) } })
  }
  window.addEventListener('hashchange', fromHash)
  document.addEventListener('click', (event) => {
    const mouse = event as MouseEvent
    const link = (event.target as Element)?.closest?.('a[href^="#"]')
    const hash = link?.getAttribute('href')
    if (!hash || hash === '#' || mouse.ctrlKey || mouse.metaKey || mouse.shiftKey || mouse.altKey || mouse.button) return
    if (location.pathname.startsWith('/admin_panel')) return
    event.preventDefault()
    const target = canonical(hash)
    const query = target === '/catalog' ? { ...router.currentRoute.value.query, page: undefined, q: catalog.search || undefined,
      genre: catalog.genres.join(',') || undefined, kind: catalog.kind.join(',') || undefined,
      status: catalog.status.join(',') || undefined, season: catalog.season.join(',') || undefined, order: catalog.order } : router.currentRoute.value.query
    router.push({ path: target, hash: '', query })
  })
  router.afterEach(() => { if (initialized && !location.hash) notify() })
  watch(() => [catalog.search, catalog.order, ...catalog.genres, ...catalog.kind, ...catalog.status, ...catalog.season], () => {
    if (!['/catalog', '/search'].includes(router.currentRoute.value.path)) return
    const current = router.currentRoute.value.query
    const values = [catalog.search, catalog.order, catalog.genres.join(','), catalog.kind.join(','), catalog.status.join(','), catalog.season.join(',')]
    const routed = [String(current.q || current.search || ''), String(current.order || 'popularity'), String(current.genre || ''), String(current.kind || ''), String(current.status || ''), String(current.season || '')]
    if (JSON.stringify(values) === JSON.stringify(routed)) return
    const query = { ...current, page: undefined, search: undefined, q: catalog.search || undefined, order: catalog.order,
      genre: catalog.genres.join(',') || undefined, kind: catalog.kind.join(',') || undefined,
      status: catalog.status.join(',') || undefined, season: catalog.season.join(',') || undefined }
    router.push({ query })
  })
  nuxt.hook('app:mounted', () => {
    initialized = true
    if (location.hash) fromHash(); else notify()
  })
})
