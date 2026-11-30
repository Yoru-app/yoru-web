import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import net from 'node:net'

const baseline = process.argv.includes('--baseline')
const serve = process.argv.includes('--serve')
const port = baseline ? 55366 : 55367
const base = `http://127.0.0.1:${port}`
const data = resolve(`.migration-baseline/${baseline ? 'before' : 'after'}-data`)
await mkdir(data, { recursive: true })
const now = Date.now()
for (const candidate of [port, 55368]) {
  const listening = await new Promise(resolve => {
    const socket = net.connect(candidate, '127.0.0.1')
    socket.once('connect', () => { socket.destroy(); resolve(true) })
    socket.once('error', () => resolve(false))
  })
  assert(!listening, `Fixture port ${candidate} already has an owner; inspect it before restarting`)
}
const counts = {}
const gqlQueries = []
const faults = new Set(['700', '701'])
const rates = new Map()
const anime = id => ({ id: +id, name: `Fixture Anime ${id}`, russian: `Тестовое аниме ${id}`, kind: 'tv', status: 'released', episodes: 12, score: '8', description: 'Синтетическое описание', genres: [], studios: [], image: {} })
const list = (page, ongoing) => ongoing && String(page) === '2' ? Array.from({ length: 30 }, (_, i) => anime(210 + i)) : ongoing && String(page) === '3' ? [anime(301), anime(302)] : String(page) === '2' ? [anime(21), anime(22)] : [anime(1), anime(2)]
const json = async (file, value) => writeFile(resolve(data, file), JSON.stringify(value))
await json('settings.json', { access: 'invite', allow: ['1', '2'], defaultVideo: 'direct' })
await json('users.json', Object.fromEntries(['1', '2', '3'].map(id => [id, { id, nickname: 'fixture-' + id, blocked: id === '3', anime365: 'fixture-anime-token-' + id, token: { access_token: 'fixture-shiki-token-' + id, created_at: Math.floor(now / 1000), expires_in: 86400 }, video: 'direct', traffic: {} }])))
await json('sessions.json', Object.fromEntries(['1', '2', '3'].map(id => ['fixture-session-' + id, { uid: id, at: now, seen: now }])))
await json('shikimori.json', { app: { client_id: 'fixture-client', client_secret: 'fixture-secret', name: 'Yoru fixture' } })
const upstream = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://fixture')
  const key = u.pathname + u.search
  counts[key] = (counts[key] || 0) + 1
  if (u.pathname === '/fixture/counts') return res.end(JSON.stringify(counts))
  if (u.pathname === '/fixture/graphql') return res.end(JSON.stringify(gqlQueries))
  if (u.pathname === '/fixture/recover') { faults.clear(); return res.end('{}') }
  const detailId = /^\/api\/animes\/(\d+)$/.exec(u.pathname)?.[1]
  if (detailId === '702') { res.statusCode = 404; return res.end('{}') }
  if (!req.headers.authorization && faults.has(detailId)) {
    if (detailId === '701') { setTimeout(() => { if (!res.destroyed) { res.statusCode = 503; res.end('{}') } }, 11000); return }
    res.statusCode = 503; return res.end('{}')
  }
  if (u.pathname === '/oauth/authorize') {
    const callback = new URL(u.searchParams.get('redirect_uri'))
    callback.searchParams.set('state', u.searchParams.get('state'))
    callback.searchParams.set('code', 'fixture-code')
    res.writeHead(303, { location: callback.href }); return res.end()
  }
  res.setHeader('Content-Type', 'application/json')
  if (u.pathname === '/oauth/token') return res.end(JSON.stringify({ access_token: 'fixture-oauth-token', refresh_token: 'fixture-refresh', created_at: Math.floor(Date.now() / 1000), expires_in: 86400, scope: 'user_rates' }))
  if (u.pathname === '/api/animes/999') { res.statusCode = 503; return res.end('{"error":"fixture failure"}') }
  if (/^\/api\/animes\/\d+$/.test(u.pathname)) return res.end(JSON.stringify({ ...anime(u.pathname.split('/').pop()), user_rate: { secret: 'must-never-be-serialized' } }))
  if (u.pathname === '/api/animes') return res.end(JSON.stringify(list(u.searchParams.get('page'), u.searchParams.get('status') === 'ongoing')))
  if (u.pathname === '/api/users/whoami') return res.end(JSON.stringify({ id: 1, nickname: 'fixture-1' }))
  if (u.pathname === '/api/v2/user_rates' && req.method === 'POST') {
    let body = ''; for await (const part of req) body += part
    const input = JSON.parse(body).user_rate
    const rate = { id: 77, ...input, anime: anime(input.target_id) }
    rates.set(req.headers.authorization, rate)
    return res.end(JSON.stringify(rate))
  }
  if (/^\/api\/users\/\d+\/anime_rates$/.test(u.pathname)) return res.end(JSON.stringify(rates.has(req.headers.authorization) ? [rates.get(req.headers.authorization)] : []))
  if (u.pathname === '/api/user_rates') return res.end('[]')
  if (u.pathname === '/api/calendar') return res.end('[]')
  if (u.pathname === '/api/genres') return res.end('[]')
  if (u.pathname === '/api/series') return res.end('{"data":[{"id":10,"myAnimeListId":1,"title":"Fixture","numberOfEpisodes":2}]}')
  if (u.pathname === '/api/series/10') return res.end('{"data":{"id":10,"myAnimeListId":1,"title":"Fixture","episodes":[{"id":101,"episodeInt":1,"episodeFull":"1","episodeType":"tv"},{"id":102,"episodeInt":2,"episodeFull":"2","episodeType":"tv"}]}}')
  if (u.pathname.startsWith('/api/episodes/')) return res.end(JSON.stringify({ data: { id: +u.pathname.split('/').pop(), episodeInt: 1, episodeFull: '1', episodeType: 'tv', translations: [] } }))
  if (u.pathname === '/api/graphql') {
    let body = ''; for await (const part of req) body += part
    const q = JSON.parse(body || '{}').query || ''
    gqlQueries.push(q)
    const id = /ids:\s*"(\d+)"/.exec(q)?.[1]
    const page = /page:\s*(\d+)/.exec(q)?.[1]
    return res.end(JSON.stringify({ data: { animes: id ? [anime(id)] : list(page, /status:\s*"ongoing"/.test(q)) } }))
  }
  res.end('[]')
})
await new Promise(r => upstream.listen(55368, '127.0.0.1', r))
const bootstrap = `const Module=require('module');const m=new Module(process.cwd()+'/baseline.cjs');m.filename=process.cwd()+'/baseline.cjs';m.paths=module.paths;require.main=m;m._compile(require('fs').readFileSync('.migration-baseline/original/server.js','utf8').replace("path.join(__dirname, 'dist')", "path.join(__dirname, '.migration-baseline/build')"),m.filename)`
const child = spawn(process.execPath, baseline ? ['-e', bootstrap] : ['scripts/start.mjs'], {
  env: { ...process.env, NODE_ENV: 'production', PORT: String(port), HOST: '127.0.0.1', NITRO_PORT: String(port), NITRO_HOST: '127.0.0.1', DATA_DIR: data,
    SHIKIMORI_ORIGIN: 'http://127.0.0.1:55368', ANIME365_SITE: 'http://127.0.0.1:55368', ANILIST_URL: 'http://127.0.0.1:55368', KITSU_URL: 'http://127.0.0.1:55368', TMDB_URL: 'http://127.0.0.1:55368', ARM_URL: 'http://127.0.0.1:55368', ANIMEAPI_URL: 'http://127.0.0.1:55368', YORU_ADMIN_LOGIN: 'fixture-admin', YORU_ADMIN_PASSWORD: 'fixture-admin-password', SHIKIMORI_CLIENT_ID: '', SHIKIMORI_CLIENT_SECRET: '', ANIME365_TOKEN: '', TMDB_API_KEY: '', TMDB_TOKEN: '', PUBLIC_URL: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
})
let logs = ''
child.stdout.on('data', d => { logs += d })
child.stderr.on('data', d => { logs += d })
const request = async (path, user = '1', options = {}) => {
  const start = performance.now()
  const response = await fetch(base + path, { redirect: 'manual', ...options, headers: { ...(user ? { cookie: 'yoru_v3_s=fixture-session-' + user } : {}), ...options.headers } })
  const ttfb = performance.now() - start
  return { response, ttfb, html: await response.text() }
}
try {
  let ready = false
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/healthz')).ok) { ready = true; break } } catch {}
    await new Promise(r => setTimeout(r, 100))
  }
  assert(ready, logs)
  const results = []
  for (const path of baseline ? ['/', '/#anime-1'] : ['/', '/catalog?kind=tv&page=2', '/anime/1', '/anime/2', '/watch/1/101']) {
    const cold = await request(path)
    const warm = await request(path)
    assert.equal(cold.response.status, 200, cold.html.slice(0, 300))
    if (!baseline) {
      assert(cold.html.includes('Тестовое аниме'), path + ' must contain SSR metadata')
      assert(!cold.html.includes('<video') && !cold.html.includes('<iframe'), 'player must be client-only')
      assert(!cold.html.includes('fixture-shiki-token') && !cold.html.includes('fixture-anime-token') && !cold.html.includes('must-never-be-serialized'))
      assert.match(cold.response.headers.get('cache-control'), /no-store/)
    }
    results.push({ path, coldTTFBms: +cold.ttfb.toFixed(2), warmTTFBms: +warm.ttfb.toFixed(2), bytes: Buffer.byteLength(cold.html), SSR: cold.html.includes('Тестовое аниме') })
  }
  if (!baseline) {
    for (const user of [null, '3']) for (const path of ['/', '/anime/1', '/watch/1/101', '/catalog', '/library', '/api/metadata/1']) {
      const r = await request(path, user)
      assert([303, 401].includes(r.response.status), `${user} ${path} bypassed auth`)
      assert(!r.html.includes('Тестовое аниме'))
    }
    const firstCount = counts['/api/animes/1']
    const other = await request('/anime/1', '2')
    assert.equal(other.response.status, 200)
    assert.equal(counts['/api/animes/1'], firstCount, 'public metadata should hit cache across users')
    assert(counts['/api/animes/2'] >= 1, 'separate title keys')
    const queryResult = await request('/api/metadata?kind=movie')
    assert.equal(queryResult.response.status, 200, queryResult.html)
    assert(Object.keys(counts).some(k => k.includes('kind=movie')), 'query must have separate cache keys: ' + JSON.stringify(counts) + queryResult.html)
    for (let i = 0; i < 2; i++) assert.equal((await request('/api/metadata/999')).response.status, 502)
    assert.equal(counts['/api/animes/999'], 2, 'errors must not be cached')
    for (const path of ['/search?q=test', '/library', '/settings', '/history', '/favorites', '/notifications']) {
      const r = await request(path)
      assert.equal(r.response.status, 200)
      assert(!r.html.includes('data-rendering="ssr"'), path + ' must be CSR')
    }
    assert.equal((await request('/admin/state')).response.status, 401)
    assert.equal((await request('/admin_panel')).response.status, 200)
    assert(!(await request('/admin_panel')).html.includes('fixture-1'))
    assert.equal((await request('/me/progress')).response.status, 200)
    const saved = await request('/me/progress', '1', { method: 'POST', headers: { origin: base, 'X-Yoru': '1', 'content-type': 'application/json' }, body: JSON.stringify({ eid: 101, aid: 1, t: 45, d: 1200, n: 1, title: 'Fixture history' }) })
    assert.equal(saved.response.status, 200, saved.html)
    assert.equal(JSON.parse(saved.html).saved, 1)
    assert.equal(JSON.parse((await request('/me/progress?eid=101')).html).items[0].t, 45)
    assert.equal(JSON.parse((await request('/me/progress?eid=101', '2')).html).items.length, 0)
    assert.equal((await request('/me/progress', '1', { method: 'POST', body: '{}' })).response.status, 403)
    const rate = await request('/shiki/v2/user_rates', '1', { method: 'POST', headers: { origin: base, 'X-Yoru': '1', 'content-type': 'application/json' }, body: JSON.stringify({ user_rate: { user_id: 1, target_id: 1, target_type: 'Anime', status: 'planned' } }) })
    assert.equal(rate.response.status, 200)
    assert.equal(JSON.parse((await request('/shiki/users/1/anime_rates')).html)[0].status, 'planned')
    assert.equal(JSON.parse((await request('/shiki/users/2/anime_rates', '2')).html).length, 0)
    const adminLogin = await request('/admin_panel/login', null, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'login=fixture-admin&password=fixture-admin-password' })
    assert.equal(adminLogin.response.status, 303)
    const adminCookie = adminLogin.response.headers.get('set-cookie').split(';')[0]
    assert.equal((await request('/admin/state', null, { headers: { cookie: adminCookie } })).response.status, 200)
    const adminPage = await request('/admin_panel', null, { headers: { cookie: adminCookie } })
    assert.equal(adminPage.response.status, 200)
    assert(!adminPage.html.includes('fixture-shiki-token'))
    assert.equal((await request('/api/series?myAnimeListId=1')).response.status, 200)
    assert.equal((await request('/not-a-route')).response.status, 404)
  }
  const safeCounts = Object.fromEntries(Object.entries(counts).map(([key, count]) => [key.replace(/access_token=[^&]*/g, 'access_token=REDACTED'), count]))
  const report = { baseline, results, upstreamCounts: safeCounts }
  await writeFile(`.migration-baseline/${baseline ? 'before' : 'after'}.json`, JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
  if (serve) {
    console.log('Fixture server ready at ' + base)
    await new Promise(() => {})
  }
} finally { child.kill(); upstream.close() }
