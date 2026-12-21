const fs = require('node:fs');
const { monitorEventLoopDelay } = require('node:perf_hooks');
const lag = monitorEventLoopDelay({ resolution: 5 });
let cpu,
  writes = 0,
  bytes = 0;
// In the SQLite worker count changed statements and JSON payload, excluding migration.
const { isMainThread, BroadcastChannel, parentPort } = require('node:worker_threads');
if (!isMainThread) {
  const events = new BroadcastChannel('bench');
  events.unref();
  const { StatementSync } = require('node:sqlite');
  const run = StatementSync.prototype.run;
  let active = false,
    changes = 0,
    payload = 0;
  parentPort.on('message', ({ op }) => {
    if (op === 'init') active = true;
    if (op === 'close') events.close();
  });
  events.onmessage = () => events.postMessage({ changes, payload, workerHeap: process.memoryUsage().heapUsed });
  StatementSync.prototype.run = function (...params) {
    const value = run.apply(this, params);
    if (active && value.changes) {
      changes++;
      const last = params.at(-1);
      if (typeof last === 'string' && last.startsWith('{')) payload += Buffer.byteLength(last);
    }
    return value;
  };
}
const original = fs.writeFileSync;
fs.writeFileSync = function (file, data, ...rest) {
  writes++;
  bytes += Buffer.byteLength(data);
  return original(file, data, ...rest);
};
require('node:diagnostics_channel')
  .channel('http.server.request.start')
  .subscribe(({ request }) => {
    if (request.url === '/healthz' && !cpu) {
      lag.enable();
      cpu = process.cpuUsage();
      writes = bytes = 0;
    }
    if (request.url === '/healthz?bench') {
      const usage = process.cpuUsage(cpu);
      const sample = {
        cpu: (usage.user + usage.system) / 1000,
        ...process.memoryUsage(),
        lag: lag.percentile(95) / 1e6,
        writes,
        bytes,
      };
      const channel = new BroadcastChannel('bench');
      const timer = setTimeout(() => done({}), 25);
      function done(extra) {
        clearTimeout(timer);
        channel.close();
        console.log('BENCH' + JSON.stringify({ ...sample, ...extra }));
      }
      channel.onmessage = (e) => done(e.data);
      channel.postMessage('snapshot');
    }
  });
