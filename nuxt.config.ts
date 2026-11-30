export default defineNuxtConfig({
  compatibilityDate: '2026-11-30',
  devtools: { enabled: false },
  css: ['~/../public/app.css', '~/../src/motion.css', '~/../src/site.css'],
  vite: {
    vue: { template: { transformAssetUrls: false } },
    // Rollup needs this Windows workaround; vite-node must keep Vite's resolved file ID.
    plugins: [{
      name: 'windows-unctx-external', enforce: 'pre', apply: 'build',
      resolveId(id, _importer, options) {
        if (options?.ssr && (id === 'unctx' || /[/\\]unctx[/\\]dist[/\\]index\.mjs$/.test(id))) {
          return { id: 'unctx', external: true }
        }
      },
    }],
  },
  typescript: { strict: true, typeCheck: false },
  routeRules: {
    '/**': { headers: { 'cache-control': 'private, no-store' } },
    '/search': { ssr: false },
    '/library': { ssr: false },
    '/library/**': { ssr: false },
    '/settings/**': { ssr: false },
    '/settings': { ssr: false },
    '/notifications': { ssr: false },
    '/history': { ssr: false },
    '/favorites': { ssr: false },
    '/admin_panel/**': { ssr: false },
    '/admin_panel': { ssr: false },
    '/api/**': { cache: false },
    '/shiki/**': { cache: false },
    '/me/**': { cache: false },
  },
  app: { head: { htmlAttrs: { lang: 'ru' }, title: 'Yoru — аниме онлайн', link: [{ rel: 'icon', href: '/logo.svg' }] } },
})
