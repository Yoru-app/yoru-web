// Run while `node tests/hybrid-smoke.mjs --serve` owns the loopback fixture.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const run = promisify(execFile)
const cli = process.env.ORCA_CLI_COMMAND || 'orca'
const events = []
async function call(...args) {
  const { stdout } = await run(cli, [...args, '--json'], { timeout: 20000, maxBuffer: 2e6 })
  const result = JSON.parse(stdout)
  assert(result.ok, JSON.stringify(result))
  return result.result
}
const page = (await call('tab', 'create', '--url', 'http://127.0.0.1:55367/login')).browserPageId
const browser = (...args) => call(...args, '--page', page)
const evalJS = async code => (await browser('eval', '--expression', code)).result
async function state() {
  return JSON.parse(await evalJS('JSON.stringify({url:location.href,route:window.yoruRoute?.(),video:!!document.querySelector("video"),title:document.title})'))
}
async function until(test) {
  for (let i = 0; i < 50; i++) {
    const value = await state()
    if (test(value)) { events.push(value); return value }
    await new Promise(r => setTimeout(r, 100))
  }
  throw Error('Browser state did not settle: ' + JSON.stringify(await state()))
}
try {
  await browser('exec', '--command', 'cookies set yoru_v3_s fixture-session-1')
  await browser('goto', '--url', 'http://127.0.0.1:55367/?kind=tv#anime-2')
  await until(s => s.url.endsWith('/anime/2?kind=tv') && s.route?.id === 2)
  await evalJS('location.hash="watch-1-101"')
  await until(s => s.url.includes('/watch/1/101?kind=tv') && s.video)
  await evalJS('location.hash="watch-1-102"')
  await until(s => s.url.includes('/watch/1/102?kind=tv') && s.route?.eid === 102)
  await browser('back')
  await until(s => s.url.includes('/watch/1/101') && s.route?.eid === 101)
  await browser('exec', '--command', 'forward')
  await until(s => s.url.includes('/watch/1/102') && s.route?.eid === 102)
  await browser('goto', '--url', 'http://127.0.0.1:55367/catalog?kind=tv&status=released&q=Fixture')
  await until(s => s.route?.name === 'catalog' && s.title.includes('Yoru'))
  const catalog = await evalJS('document.querySelector("#q")?.value')
  assert.equal(catalog, 'Fixture')
  await browser('goto', '--url', 'http://127.0.0.1:55367/library')
  await until(s => s.route?.name === 'library')
  await browser('screenshot')
  await browser('goto', '--url', 'http://127.0.0.1:55367/logout')
  await browser('goto', '--url', 'http://127.0.0.1:55367/?kind=tv#anime-1')
  const login = await evalJS('document.querySelector("a.login-button")?.getAttribute("href")')
  assert(login.includes('next='))
  await browser('goto', '--url', 'http://127.0.0.1:55367' + login)
  await until(s => s.url.includes('/anime/1?kind=tv') && s.route?.id === 1)
  await writeFile('.migration-baseline/browser.json', JSON.stringify({ passed: true, events }, null, 2))
  console.log('Orca browser smoke passed: hash/query, player mount, episode navigation, Back/Forward, catalog search, library, OAuth return to saved hash.')
} finally { await browser('tab', 'close') }
