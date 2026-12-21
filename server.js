'use strict';
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const connect = require('./server/storage');
const application = require('./server/application');
const { log } = require('./server/monitor');

async function start() {
  const dir = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  const storage = await connect(dir);
  const { route, cache } = await application(storage, dir);
  const active = new Set();
  const server = http.createServer((req, res) => {
    const task = route(req, res)
      .catch(() => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      })
      .finally(() => active.delete(task));
    active.add(task);
  });
  const port = Number(process.env.PORT || 5366);
  server.listen(port, process.env.HOST || '127.0.0.1', () => log('info', 'listening', port));
  let closing = false;
  async function shutdown() {
    if (closing) return;
    closing = true;
    const deadline = setTimeout(() => process.exit(1), 9000);
    setTimeout(() => server.closeAllConnections(), 4500).unref();
    await new Promise((resolve) => server.close(resolve));
    await Promise.race([
      Promise.allSettled([...active, ...cache.tasks()]),
      new Promise((resolve) => setTimeout(resolve, 2500).unref()),
    ]);
    await storage.close();
    clearTimeout(deadline);
    process.exit(0);
  }
  const stop = () => shutdown().catch(() => process.exit(1));
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  if (process.send)
    process.on('message', (message) => {
      if (message === 'shutdown') stop();
    });
}
start().catch((e) => {
  log('error', 'startup', e.code || e.message);
  process.exit(1);
});
