'use strict';
const { monitorEventLoopDelay, createHistogram } = require('node:perf_hooks');
const levels = ['error', 'warn', 'info', 'debug'];
function log(level, event, code = '') {
  if (levels.indexOf(level) <= Math.max(0, levels.indexOf(process.env.YORU_LOG_LEVEL || 'info')))
    console[level]('[yoru]', event, code);
}
function monitor() {
  const delay = monitorEventLoopDelay({ resolution: 20 }),
    hist = createHistogram();
  delay.enable();
  const pools = new Map();
  async function acquire(name, signal) {
    if (!pools.has(name)) pools.set(name, { free: name === 'media' ? 48 : 8, wait: [] });
    const pool = pools.get(name);
    signal.throwIfAborted();
    if (pool.free > 0) pool.free--;
    else
      await new Promise((resolve, reject) => {
        if (pool.wait.length >= 100) return reject(Error('Provider overloaded'));
        function cancel() {
          const index = pool.wait.indexOf(take);
          if (index !== -1) pool.wait.splice(index, 1);
          reject(signal.reason);
        }
        function take() {
          signal.removeEventListener('abort', cancel);
          resolve();
        }
        pool.wait.push(take);
        signal.addEventListener('abort', cancel, { once: true });
      });
    return () => {
      if (pool.wait.length) pool.wait.shift()();
      else pool.free++;
    };
  }
  const providers = {},
    http = { total: 0, active: 0, errors: 0, streams: 0, bytes: 0 };
  function observe(req, res) {
    http.total++;
    http.active++;
    const start = performance.now();
    if (process.env.YORU_SERVER_TIMING === '1') {
      const write = res.writeHead;
      res.writeHead = function (...args) {
        this.setHeader('Server-Timing', 'app;dur=' + (performance.now() - start).toFixed(2));
        return write.apply(this, args);
      };
    }
    res.once('close', () => {
      http.active--;
      if (res.statusCode >= 400) http.errors++;
      hist.record(Math.max(1, Math.round((performance.now() - start) * 1000)));
    });
  }
  function provider(name) {
    const state = (providers[name] ??= { calls: 0, errors: 0, timeouts: 0, failures: 0, until: 0 });
    return async (url, options = {}) => {
      const read = !options.method || options.method === 'GET';
      if (read && state.until > Date.now()) throw Error('Provider temporarily unavailable');
      const signal =
        options.signal || AbortSignal.timeout(['ARM', 'AnimeAPI', 'Kitsu'].includes(name) ? 3500 : 8000);
      const release = await acquire(name, signal);
      state.calls++;
      function failure() {
        state.errors++;
        if (read && ++state.failures >= 5) {
          state.until = Date.now() + 15000;
          state.failures = 0;
        }
      }
      try {
        const r = await fetch(url, { ...options, signal });
        if (r.status >= 500) failure();
        else {
          state.failures = 0;
          if (!r.ok) state.errors++;
        }
        return r;
      } catch (e) {
        if (e.name !== 'AbortError') failure();
        if (e.name === 'TimeoutError') state.timeouts++;
        throw e;
      } finally {
        release();
      }
    };
  }
  function snapshot() {
    return {
      uptime: process.uptime(),
      cpu: process.cpuUsage(),
      memory: process.memoryUsage(),
      providers,
      http,
      eventLoopP95ms: delay.percentile(95) / 1e6,
      latencyMs: {
        p50: hist.percentile(50) / 1000,
        p95: hist.percentile(95) / 1000,
        p99: hist.percentile(99) / 1000,
      },
    };
  }
  return { observe, provider, snapshot, http };
}
module.exports = { monitor, log };
