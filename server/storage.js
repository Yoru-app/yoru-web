'use strict';
const { Worker } = require('node:worker_threads');
const path = require('node:path');
module.exports = async function connect(dir) {
  const worker = new Worker(path.join(__dirname, 'worker.js'), { workerData: dir });
  const pending = new Map();
  let seq = 0,
    failed = false,
    closed = false;
  const stats = { operations: 0, ms: 0, maxQueue: 0 };
  function fail(error) {
    failed = true;
    for (const job of pending.values()) job.reject(error);
    pending.clear();
  }
  worker.on('error', fail);
  worker.on('exit', () => {
    if (!closed) fail(Error('Storage stopped'));
  });
  worker.on('message', ({ id, result, error, ms }) => {
    const job = pending.get(id);
    if (!job) return;
    pending.delete(id);
    stats.operations++;
    stats.ms += ms || 0;
    if (error) job.reject(Error(error));
    else job.resolve(result);
  });
  function call(op, arg) {
    return new Promise((resolve, reject) => {
      if (failed || pending.size >= 512) return reject(Error('Storage unavailable'));
      const id = ++seq;
      worker.postMessage({ id, op, arg });
      pending.set(id, { resolve, reject });
      stats.maxQueue = Math.max(stats.maxQueue, pending.size);
    });
  }
  const { data, owners } = await call('init');
  const occupied = new Set(owners),
    dirty = new Map(),
    traffic = new Set();
  // Track top-level entities, including changes to their nested fields.
  function track(table) {
    const raw = data[table],
      changed = new Set();
    const cache = new WeakMap();
    function wrap(value, id) {
      if (!value || typeof value !== 'object') return value;
      if (cache.has(value)) return cache.get(value);
      const proxy = new Proxy(value, {
        get(target, key) {
          return wrap(target[key], id ?? key);
        },
        set(target, key, v) {
          if (target[key] !== v) changed.add(id ?? key);
          target[key] = v;
          return true;
        },
        deleteProperty(target, key) {
          changed.add(id ?? key);
          return delete target[key];
        },
      });
      cache.set(value, proxy);
      cache.set(proxy, proxy);
      return proxy;
    }
    const view = wrap(raw);
    dirty.set(table, { changed, raw, view });
    return view;
  }
  const tracked = new Set(['users', 'accounts', 'devices', 'sessions', 'cache.art']);
  const views = Object.fromEntries(Object.keys(data).map((k) => [k, tracked.has(k) ? track(k) : data[k]]));
  const table = (name) => (name === 'art.json' ? 'cache.art' : name.slice(0, -5));
  const read = (name, fallback) => views[table(name)] ?? fallback;
  const queue = new Map();
  let batches = 0,
    scheduled,
    tail = Promise.resolve();
  function save(name, value) {
    const k = table(name),
      entry = dirty.get(k);
    const ids = entry ? entry.changed : new Set([...Object.keys(data[k]), ...Object.keys(value)]);
    for (const id of ids) queue.set(k + ':' + id, [k, id, value]);
    if (entry) entry.changed.clear();
    else data[k] = { ...value };
    if (queue.size && !scheduled)
      scheduled = setImmediate(() => flush().catch(() => console.error('[storage] save failed')));
  }
  function flush() {
    clearImmediate(scheduled);
    scheduled = null;
    if (!queue.size) return tail;
    if (batches >= 128) {
      const error = Error('Write queue exhausted');
      fail(error);
      return Promise.reject(error);
    }
    batches++;
    const batch = Array.from(queue.values(), ([k, id, value]) => [k, id, JSON.stringify(value[id])]);
    queue.clear();
    tail = tail
      .then(() => call('batch', batch))
      .catch((e) => {
        fail(e);
        throw e;
      })
      .finally(() => batches--);
    return tail;
  }
  function saveTraffic() {
    if (!traffic.size) return;
    for (const id of traffic) {
      const t = views.users[id]?.traffic;
      if (t) queue.set('traffic_usage:' + id, ['traffic_usage', id, { [id]: t }]);
    }
    traffic.clear();
    flush().catch(() => console.error('[storage] traffic flush failed'));
  }
  const timer = setInterval(saveTraffic, 10000);
  timer.unref();
  return {
    pending: () => batches || queue.size,
    read,
    save,
    flush,
    occupied,
    traffic,
    call,
    ready: () => !failed && !closed,
    stats: () => ({ ...stats, queue: pending.size }),
    removeOwner(owner) {
      // Persist history deletion with user, session and device changes.
      queue.set('owners:' + owner, ['owners', owner, {}]);
      occupied.delete(owner);
      traffic.delete(owner);
    },
    history(owner, op, arg, search, devices) {
      const write = ['save', 'merge', 'forget', 'prefsPut', 'journalPut'].includes(op);
      if (write) occupied.add(owner);
      return call('history', { owner, op, arg, search, devices, write });
    },
    async close() {
      clearInterval(timer);
      saveTraffic();
      await flush();
      closed = true;
      await call('close');
    },
  };
};
