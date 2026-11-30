import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
const base = 'http://127.0.0.1:55367'
async function request(path, user = '1', method = 'GET', body, valid = true) {
  const r = await fetch(base + path, { redirect: 'manual', method,
    headers: { ...(user ? { cookie: `yoru_v3_s=fixture-session-${user}` } : {}), ...(valid ? { origin: base, 'X-Yoru': '1' } : {}), 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, text: await r.text() }
}
const result = {}
if (process.argv.includes('--verify-restart')) {
  assert(JSON.parse((await request('/me/favorites')).text).items.some(a => a.id === 804 && a.title === 'Restart favorite'))
  assert(!JSON.parse((await request('/me/favorites', '2')).text).items.some(a => a.id === 804))
  await request('/me/favorites', '1', 'DELETE', { id: 804 })
  await writeFile('.migration-baseline/review-restart.json', JSON.stringify({ passed: true, id: 804, survivedRestart: true, isolated: true, removed: true }, null, 2))
  console.log('Favorites survived fixture process restart and remained isolated')
} else {
for (const id of [700, 701]) {
  const start = performance.now()
  const r = await request('/anime/' + id)
  assert.equal(r.status, 200)
  assert(r.text.includes('data-metadata-fallback'))
  assert(!r.text.includes('fixture-shiki-token'))
  result[id] = { status: r.status, elapsedMs: Math.round(performance.now() - start), fallback: true }
}
assert.equal((await request('/anime/702')).status, 404)
assert.equal((await request('/anime/700', null)).status, 303)
await fetch('http://127.0.0.1:55368/fixture/recover')
const recovered = await request('/anime/700')
assert.equal(recovered.status, 200)
assert(recovered.text.includes('Тестовое аниме 700') && !recovered.text.includes('data-metadata-fallback'))
for (const method of ['GET', 'POST', 'DELETE']) assert.equal((await request('/me/favorites', null, method, method === 'GET' ? undefined : { id: 803 })).status, 401)
assert.equal((await request('/me/favorites', '3')).status, 401)
assert.equal((await request('/me/favorites', '1', 'POST', { id: 803 }, false)).status, 403)
assert.equal((await request('/me/favorites', '1', 'POST', { id: -1 })).status, 400)
await request('/me/favorites', '1', 'DELETE', { id: 803 })
const added = await request('/me/favorites', '1', 'POST', { id: 803, title: 'Review favorite' })
assert.equal(added.status, 200)
await request('/me/favorites', '1', 'POST', { id: 803, title: 'Repeated' })
const one = JSON.parse((await request('/me/favorites')).text).items.filter(a => a.id === 803)
assert.equal(one.length, 1)
assert.equal(one[0].title, 'Review favorite')
assert(!JSON.parse((await request('/me/favorites', '2')).text).items.some(a => a.id === 803))
const persisted = JSON.parse(await readFile('.migration-baseline/after-data/favorites.json', 'utf8'))
assert.equal(persisted['1']['803'].title, 'Review favorite')
assert(!(await request('/favorites')).text.includes('Review favorite'))
await request('/me/favorites', '1', 'DELETE', { id: 803 })
await request('/me/favorites', '1', 'DELETE', { id: 803 })
assert(!JSON.parse((await request('/me/favorites')).text).items.some(a => a.id === 803))
await request('/me/favorites', '1', 'POST', { id: 804, title: 'Restart favorite' })
await writeFile('.migration-baseline/review-api.json', JSON.stringify({ passed: true, fallback: result, confirmed404: true, recovered: true, favorites: 'auth/csrf/add/repeat/isolation/persistence/delete/CSR passed' }, null, 2))
console.log('Review HTTP: failure/timeout/recovery/404, favorites authorization/isolation/persistence passed')
}
