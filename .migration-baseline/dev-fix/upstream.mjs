import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import net from 'node:net'

const baseline = process.argv.includes('--baseline')
const serve = process.argv.includes('--serve')
const port = 55370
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
