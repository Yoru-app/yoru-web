// Controlled comparison through a loopback proxy; never changes production files.
// --control emulates the reviewed eager SSR removal and disables the new bridge.
import { createServer } from 'node:http'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const control = process.argv.includes('--control')
const run = promisify(execFile)
let replacements = 0
const instrumentation = `(()=>{const s=window.__handoff={seen:false,start:null,gapMs:0};new MutationObserver(()=>{let ssr=document.querySelector('[data-rendering=ssr]'),stage=document.querySelector('.legacy-pending');if(ssr)s.seen=true;if(${control}&&ssr&&stage){ssr.remove();stage.classList.remove('legacy-pending');ssr=null}const view=document.querySelector('#view'),ready=view?.getAttribute('data-ready')==='true'&&!document.querySelector('.legacy-pending');if(s.seen&&!ssr&&!ready&&s.start===null)s.start=performance.now();if(s.start!==null&&ready){s.gapMs=performance.now()-s.start;s.start=null;s.finished=true}}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['class','data-ready']})})()`
const proxy = createServer(async (req, res) => {
  try {
    const up = await fetch('http://127.0.0.1:55367' + req.url, { headers: { cookie: req.headers.cookie || '' }, redirect: 'manual' })
    const type = up.headers.get('content-type') || ''
    let body = Buffer.from(await up.arrayBuffer())
    if (type.includes('text/html')) body = Buffer.from(body.toString().replace('</head>', '<script>' + instrumentation + '</script></head>'))
    if (control && type.includes('javascript') && body.includes(Buffer.from('yoru:ssr-catalog-reused'))) {
      const text = body.toString(); const next = text.replace(/location\.pathname!==[`"]\/catalog[`"]/, 'true')
      assert.notEqual(text, next, 'Control must disable the bridge'); replacements++
      body = Buffer.from(next)
    }
    res.writeHead(up.status, { 'content-type': type, 'cache-control': 'no-store', ...(up.headers.get('location') ? { location: up.headers.get('location') } : {}) }); res.end(body)
  } catch (error) { res.writeHead(502); res.end(String(error)) }
})
await new Promise((resolve, reject) => { proxy.once('error', reject); proxy.listen(55369, '127.0.0.1', resolve) })
async function call(...args) {
  const { stdout } = await run(process.env.ORCA_CLI_COMMAND || 'orca', [...args, '--json'], { timeout: 20000, maxBuffer: 2e6 })
  const value = JSON.parse(stdout); assert(value.ok, JSON.stringify(value)); return value.result
}
let page
try {
  page = (await call('tab', 'create', '--url', 'http://127.0.0.1:55369/login')).browserPageId
  await call('exec', '--page', page, '--command', 'cookies set yoru_v3_s fixture-session-1')
  await call('goto', '--page', page, '--url', 'http://127.0.0.1:55369/catalog?page=2')
  let value
  for (let i = 0; i < 50; i++) {
    value = JSON.parse((await call('eval', '--page', page, '--expression', `JSON.stringify({...window.__handoff,ready:document.querySelector('#view')?.getAttribute('data-ready'),ssr:!!document.querySelector('[data-rendering=ssr]'),gql:performance.getEntriesByType('resource').filter(e=>e.name.includes('/shiki-gql')).length,reused:performance.getEntriesByName('yoru:ssr-catalog-reused').length})`)).result)
    if (value.ready === 'true' && !value.ssr) break
    await new Promise(r => setTimeout(r, 100))
  }
  assert.equal(value.ready, 'true')
  if (control) assert(replacements > 0)
  else assert.equal(value.gapMs, 0)
  await writeFile(`.migration-baseline/handoff-${control ? 'control' : 'fixed'}.json`, JSON.stringify({ control, replacements, ...value }, null, 2))
  console.log(JSON.stringify({ control, ...value }))
} finally { if (page) await call('tab', 'close', '--page', page); proxy.close() }
