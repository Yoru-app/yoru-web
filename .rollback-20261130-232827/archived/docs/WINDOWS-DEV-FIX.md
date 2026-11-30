# Windows Nuxt dev verification (2026-11-30)

The `windows-unctx-external` Vite plugin returned `{ id: 'unctx', external: true }`
for SSR imports, including resolved `unctx/dist/index.mjs` paths. Native Node
resolution finds the installed package, but the dev vite-node module loader
subsequently attempted to load the bare ID through Vite and failed. Production
uses Rollup externalization instead. Restricting the existing workaround with
`apply: 'build'` preserves production behavior and lets dev resolve the real file.

The standalone Vite config belongs to the legacy application. Renamed it to
`vite.legacy.config.mjs`, and made `build:legacy` select it explicitly. Nuxt's
[B5004 documentation](https://nuxt.com/docs/4.x/errors/b5004) confirms Nuxt ignores
standalone bundler configs; the Nuxt Vue setting already existed in nuxt.config.ts.

## Reproduction and checks

All servers bound to loopback; the user's port 3000 was not stopped or used.
Artifacts: `.migration-baseline/dev-fix/` (synthetic data, logs and raw HTML).

- Created `data/settings.json`, `users.json`, `sessions.json` under that directory,
  with synthetic user 1 and cookie `yoru_v3_s=dev-fix-session`.
- Set `DATA_DIR` to that absolute directory and `SHIKIMORI_ORIGIN` to
  `http://127.0.0.1:55368`; ran `npm run dev -- --host 127.0.0.1 --port 55369`.
- Before: authenticated `curl.exe -s -H "Cookie: yoru_v3_s=dev-fix-session"
  http://127.0.0.1:55369/` returned HTTP 500, with `Cannot find package 'unctx'`
  from `nuxt/dist/app/nuxt.js` and vite-node stack. Anonymous GET returns 303,
  so it cannot establish render success.
- After, including a clean restart: same authenticated GET returned HTTP 200;
  saved HTML contains both `Тестовое аниме 1` and `Тестовое аниме 2` cards.
  No B5004 in the clean startup log.
- Synthetic upstream reused the fixture implementation before `const bootstrap`
  in `tests/hybrid-smoke.mjs`, saved as `upstream.mjs` in the artifact directory
  (fixture port assertion changed to unused 55370).
- Orca page `742e6e8c-e41f-4d35-b133-173aaa7d9462`: set synthetic cookie, opened
  `/`; accessibility snapshot showed SSR cards, then DOM evaluation confirmed
  hydrated `window.yoruRoute().name === 'home'`. Opened CSR `/library`; DOM and
  accessibility snapshot confirmed route `library`, heading `Моё` and settled
  empty state `В «Смотрю» пусто`. A screenshot was captured.
- `npm run build`: completed successfully (build.log).
- `npm run typecheck`: exit 0 (typecheck.log).
- `npm test`: exit 0 (smoke.log). Initial invocation correctly refused the
  occupied synthetic upstream port; stopped only our fixture and reran successfully.

## Remaining warnings

`The css.devSourcemap option is deprecated. Please use dev.sourcemap.css instead.`
is emitted twice: installed `node_modules/@nuxt/vite-builder/dist/index.mjs`
sets `css: { devSourcemap: !!nuxt.options.sourcemap.client }` and the corresponding
server setting. No application devSourcemap setting exists; node_modules untouched.

Build also reports `[vite:css][postcss] Parse error on line 1` while processing
the existing `.watch:not(.watch-wide)` max-width calculation containing
`calc(min(960px, max(480px, (100svh - 180px) * 16 / 9)) + 304px + 2 * var(--pad))`.
This nonfatal CSS warning is outside the resolver fix.
