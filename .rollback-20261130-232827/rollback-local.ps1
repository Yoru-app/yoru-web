$ErrorActionPreference = 'Stop'
$root = 'Z:\my_prod\yoru\yoru-web'
$backup = Join-Path $root ('.rollback-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $backup | Out-Null
$backup | Set-Content -LiteralPath (Join-Path $root 'rollback-location.txt')
function Archive($rel) {
  $source = [IO.Path]::GetFullPath((Join-Path $root $rel))
  $dest = [IO.Path]::GetFullPath((Join-Path $backup ('archived\' + $rel)))
  if (!$source.StartsWith($root + '\') -or !$dest.StartsWith($backup + '\')) { throw 'Path escape' }
  if (Test-Path -LiteralPath $source) {
    New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
    "$source -> $dest" | Add-Content -LiteralPath (Join-Path $backup 'moves.txt')
    Move-Item -LiteralPath $source -Destination $dest
  }
}
$originals = @{}
Get-ChildItem -LiteralPath "$root\.migration-baseline\original" -File | ForEach-Object {
  $rel = if ($_.Name -in @('App.vue','CatalogPage.vue','routes.js')) { 'src\' + $_.Name } else { $_.Name }
  $originals[$rel] = $_.FullName
}
$patches = @('src\catalog.js','src\TitlePage.vue','src\WatchPage.vue','src\AppNavigation.vue','src\NavItem.vue','src\studio\StudioNavigation.vue','public\js\shiki.js')
foreach ($rel in (@($originals.Keys) + $patches)) {
  $dest = Join-Path $backup ('before\' + $rel)
  New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
  Copy-Item -LiteralPath (Join-Path $root $rel) -Destination $dest
}
foreach ($rel in $originals.Keys) { Copy-Item -LiteralPath $originals[$rel] -Destination (Join-Path $root $rel) }
foreach ($rel in $patches) {
  $p = Join-Path $root $rel
  $s = [IO.File]::ReadAllText($p)
  switch ($rel) {
    'src\catalog.js' { $s = [regex]::Replace($s,'export const catalogLocation[\s\S]*?(?=export function resetCatalog)','') }
    'public\js\shiki.js' { $s = [regex]::Replace($s,"(?m)^import \{ takeCatalogSnapshot \}[^\r\n]*\r?\n",''); $s = [regex]::Replace($s,'(?m)^  const initial = takeCatalogSnapshot[^\r\n]*\r?\n  if \(initial\) return remember\(initial\);\r?\n','') }
    'src\TitlePage.vue' { $s = [regex]::Replace($s,"(?m)^import FavoriteButton[^\r\n]*\r?\n",''); $s = [regex]::Replace($s,'(?m)^ *<FavoriteButton[^\r\n]*\r?\n',''); $s = [regex]::Replace($s,' :data-anime-id="[^"]*" :data-ready="[^"]*"','') }
    'src\WatchPage.vue' { $s = [regex]::Replace($s,' :data-anime-id="[^"]*" :data-episode-id="[^"]*" :data-ready="[^"]*"','') }
    'src\NavItem.vue' { $s = [regex]::Replace($s,'(?m)^  favorites: [^\r\n]*\r?\n','') }
    default { $s = $s.Replace(", 'favorites'",'') }
  }
  [IO.File]::WriteAllText($p,$s)
}
$new = @('app','server','nuxt.config.ts','tsconfig.json','scripts\start.mjs','src\favorites.js','src\FavoriteButton.vue','src\FavoritesPage.vue','src\ssr-bridge.js','tests\hybrid-smoke.mjs','tests\browser-smoke.mjs','tests\review-api.mjs','tests\review-browser.mjs','tests\handoff-measure.mjs','docs\NUXT-MIGRATION.md','docs\WINDOWS-DEV-FIX.md','docs\superpowers\plans\2026-11-30-nuxt-hybrid.md','dependency-build-report.txt','.nuxt','.output')
foreach ($rel in $new) { Archive $rel }
Copy-Item -LiteralPath "$root\vite.legacy.config.mjs" -Destination "$backup\vite.config.original.mjs"
Move-Item -LiteralPath "$root\vite.legacy.config.mjs" -Destination "$root\vite.config.mjs"
$hashes = foreach ($rel in $originals.Keys) { [pscustomobject]@{Path=$rel; Baseline=(Get-FileHash -LiteralPath $originals[$rel]).Hash; Restored=(Get-FileHash -LiteralPath (Join-Path $root $rel)).Hash} }
$hashes | ConvertTo-Json | Set-Content -LiteralPath "$backup\baseline-hashes.json"
$patches | Set-Content -LiteralPath "$backup\reconstructed-paths.txt"
Write-Output $backup
