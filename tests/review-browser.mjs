import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const run = promisify(execFile)
const cli = process.env.ORCA_CLI_COMMAND || 'orca'
async function call(...args) {
  const { stdout } = await run(cli, [...args, '--json'], { timeout: 25000, maxBuffer: 2e6 })
  const r = JSON.parse(stdout); assert(r.ok, JSON.stringify(r)); return r.result
}
const page = (await call('tab', 'create', '--url', 'http://127.0.0.1:55367/login')).browserPageId
const browser = (...args) => call(...args, '--page', page)
const js = async expression => (await browser('eval', '--expression', expression)).result
const results = []
async function inspect() {
  return JSON.parse(await js(`JSON.stringify({url:location.href,cards:Array.from(document.querySelectorAll('#view .card-title')).map(e=>e.textContent),ssr:!!document.querySelector('[data-rendering=ssr]'),pending:!!document.querySelector('.legacy-pending'),ready:document.querySelector('#view')?.getAttribute('data-ready'),page:document.querySelector('#view')?.getAttribute('data-page'),reused:performance.getEntriesByName('yoru:ssr-catalog-reused').length,gql:performance.getEntriesByType('resource').filter(e=>e.name.includes('/shiki-gql')).length})`))
}
async function until(check) {
  for (let i = 0; i < 80; i++) { const s = await inspect(); if (check(s)) { results.push(s); return s } await new Promise(r => setTimeout(r, 100)) }
  throw Error('State did not settle: ' + JSON.stringify(await inspect()))
}
const router = `document.getElementById('__nuxt').__vue_app__.config.globalProperties.$router`
try {
  await browser('exec', '--command', 'cookies set yoru_v3_s fixture-session-1')
  const previousQueries = (await (await fetch('http://127.0.0.1:55368/fixture/graphql')).json()).length
  await browser('goto', '--url', 'http://127.0.0.1:55367/catalog?page=2')
  const initial = await until(s => s.cards.includes('Тестовое аниме 21') && !s.pending && !s.ssr)
  assert.equal(initial.reused, 1)
  const queries = (await (await fetch('http://127.0.0.1:55368/fixture/graphql')).json()).slice(previousQueries)
  assert.equal(queries.filter(q => /page:\s*2/.test(q) && /limit:\s*30/.test(q)).length, 0, 'initial catalog must reuse SSR list without duplicate list fetch')
  await js(`${router}.push('/catalog?page=1')`)
  await until(s => s.cards.includes('Тестовое аниме 1') && !s.cards.includes('Тестовое аниме 21'))
  await browser('back')
  await until(s => s.url.endsWith('page=2') && s.cards.includes('Тестовое аниме 21'))
  await browser('exec', '--command', 'forward')
  await until(s => s.url.endsWith('page=1') && s.cards.includes('Тестовое аниме 1'))
  await js(`${router}.push('/catalog?page=2')`)
  await until(s => s.cards.includes('Тестовое аниме 21'))
  // Use the existing filter control through its native select if present;
  // otherwise trigger the actual Vue v-model event on the select component.
  await js(`document.querySelector('#fOrder').click()`)
  await js(`Array.from(document.querySelectorAll('[role=option], .dd-item, button')).find(e=>e.textContent.trim()==='По названию').click()`)
  const filtered = await until(s => !new URL(s.url).searchParams.has('page') && new URL(s.url).searchParams.get('order') === 'name' && s.cards.includes('Тестовое аниме 1'))
  const transitions = (await (await fetch('http://127.0.0.1:55368/fixture/graphql')).json()).slice(previousQueries).filter(q => /page:\s*\d+/.test(q) && /limit:\s*30/.test(q))
  assert.equal(filtered.gql - initial.gql, 5, 'one browser list request per route/filter transition, no duplicate refresh')
  assert.equal(transitions.length, 3, 'backend reuses repeated public GraphQL requests across Back/Forward')
  await browser('goto', '--url', 'http://127.0.0.1:55367/catalog?page=2&status=ongoing')
  await until(s => s.cards.includes('Тестовое аниме 210') && !s.pending)
  await js('window.scrollTo(0,document.body.scrollHeight)')
  await until(s => s.cards.includes('Тестовое аниме 301') && s.cards.length === 32)
  await browser('goto', '--url', 'http://127.0.0.1:55367/anime/700')
  await until(s => s.page === 'anime' && s.ready === 'true' && !s.pending && !s.ssr)
  await browser('goto', '--url', 'http://127.0.0.1:55367/watch/700/101')
  await until(s => s.page === 'watch' && s.ready === 'true' && !s.pending)
  await browser('goto', '--url', 'http://127.0.0.1:55367/anime/1')
  await until(s => s.page === 'anime' && s.ready === 'true' && !s.pending)
  await js(`document.querySelector('[data-favorite-toggle]').click()`)
  for (let i = 0; i < 30 && await js(`document.querySelector('[data-favorite-toggle]').getAttribute('aria-pressed')`) !== 'true'; i++) await new Promise(r => setTimeout(r, 100))
  assert.equal(await js(`document.querySelector('[data-favorite-toggle]').getAttribute('aria-pressed')`), 'true')
  await browser('goto', '--url', 'http://127.0.0.1:55367/favorites')
  await until(s => s.page === 'favorites' && s.ready === 'true')
  assert((await js(`document.querySelector('#view').textContent`)).includes('Тестовое аниме 1'))
  await js(`Array.from(document.querySelectorAll('[data-favorite-item]')).find(e=>e.textContent.includes('Тестовое аниме 1')).querySelector('button').click()`)
  const remaining = `Array.from(document.querySelectorAll('[data-favorite-item]')).some(e=>e.textContent.includes('Тестовое аниме 1'))`
  for (let i = 0; i < 30 && await js(remaining) === 'true'; i++) await new Promise(r => setTimeout(r, 100))
  assert.equal(await js(remaining), 'false')
  await writeFile('.migration-baseline/review-browser.json', JSON.stringify({ passed: true, results }, null, 2))
  console.log('Review Orca browser: catalog page/query/back/filter, SSR handoff, cold fallback/player, favorites passed')
} finally { await browser('tab', 'close') }
