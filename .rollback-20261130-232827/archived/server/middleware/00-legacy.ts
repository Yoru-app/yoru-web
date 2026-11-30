import { createRequire } from 'node:module'
const require = createRequire(process.cwd() + '/server.js')
// Keep the existing API, cookie, admin and streaming contracts in one owner.
const legacy = require(process.cwd() + '/server.js')

export default defineEventHandler(async (event) => {
  if (event.path.startsWith('/_nuxt/')) return
  let render = false
  await legacy.handleRequest(event.node.req, event.node.res, () => { render = true })
  if (!render) event._handled = true
})
