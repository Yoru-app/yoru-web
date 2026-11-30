import fs from 'node:fs'
const restoreText = (file, target, replacements) => {
  let value = fs.readFileSync(file, 'utf8')
  for (const [before, after] of replacements) value = value.replace(before, after)
  fs.writeFileSync('.migration-baseline/original/' + target, value)
}
restoreText('src/App.vue', 'App.vue', [
  ['const query = ref(catalog.search);', "const query = ref('');"],
  ["if (location.pathname !== '/search') location.hash = 'search';", "if (readRoute().name !== 'catalog') location.hash = 'catalog';"],
  [/  window.addEventListener\('yoru:navigation', syncRoute\);\r?\n/, ''],
  [/  window.removeEventListener\('yoru:navigation', syncRoute\);\r?\n/, ''],
])
restoreText('src/CatalogPage.vue', 'CatalogPage.vue', [
  ['function refresh(initial = false)', 'function refresh()'],
  ["page = initial === true ? Math.max(1, Number(new URLSearchParams(location.search).get('page')) || 1) : 1;", 'page = 1;'],
  ['refresh(true);', 'refresh();'],
])
restoreText('.dockerignore', '.dockerignore', [[/\.nuxt\r?\n\.output\r?\n\.migration-baseline\r?\n?/, '']])
