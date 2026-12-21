'use strict';
const { createHash } = require('node:crypto');
const setting = (key, n, max) => Math.min(max, Math.max(1, Number(process.env['YORU_CACHE_' + key]) || n));
function ttl(url) {
  const path = url.pathname;
  const [name, seconds] = url.searchParams.has('search')
    ? ['SEARCH', 300]
    : /\/(genres|studios)$/.test(path)
      ? ['REFERENCE', 604800]
      : path.endsWith('/calendar')
        ? ['CALENDAR', 600]
        : path.endsWith('/animes')
          ? url.searchParams.get('order') === 'popularity'
            ? ['POPULAR', 1800]
            : ['CATALOG', 900]
          : ['DETAIL', 86400];
  return setting(name, seconds, 2592000) * 1000;
}
// Accept only the client's shorthand document with one known root. Reject
// fragments, aliases, directives, variables, extra operations and unknown fields.
const fields = new Set(
  'id name russian kind score status episodes episodesAired nextEpisodeAt airedOn year date season poster mainUrl originalUrl english japanese rating duration url franchise releasedOn descriptionHtml description genres studios logoUrl characterRoles character rolesRu rolesEn'.split(
    ' ',
  ),
);
function publicQuery(q) {
  if (!q || typeof q.query !== 'string' || q.query.length > 16000 || Object.keys(q).length !== 1) return false;
  const tokens = q.query.match(/"(?:[^"\\]|\\.)*"|[a-zA-Z_]\w*|\d+|[^\s,]/g) || [];
  let i = 0;
  if (tokens[i++] !== '{' || !['genres', 'animes'].includes(tokens[i++])) return false;
  if (tokens[i] === '(') {
    i++;
    while (i < tokens.length && tokens[i] !== ')') {
      if (
        ![
          'ids',
          'id',
          'entryType',
          'limit',
          'page',
          'order',
          'kind',
          'status',
          'season',
          'search',
          'genre',
          'score',
          'rating',
          'censored',
        ].includes(tokens[i++]) ||
        tokens[i++] !== ':'
      )
        return false;
      const v = tokens[i++];
      if (!v || (!/^\w+$/.test(v) && !v.startsWith('"'))) return false;
    }
    i++;
  }
  function selection(depth) {
    if (depth > 6 || tokens[i++] !== '{') return false;
    while (i < tokens.length && tokens[i] !== '}') {
      if (!fields.has(tokens[i++])) return false;
      if (tokens[i] === '{' && !selection(depth + 1)) return false;
    }
    return tokens[i++] === '}';
  }
  return selection(0) && tokens[i++] === '}' && i === tokens.length;
}
function createCache(storage) {
  const memory = new Map(),
    flight = new Map();
  const maxBytes = setting('MB', 12, 128) * 1048576,
    max = setting('ITEMS', 600, 5000);
  const stale = setting('STALE', 86400, 604800) * 1000;
  let bytes = 0,
    hits = 0,
    misses = 0,
    shared = 0;
  function drop(k) {
    const e = memory.get(k);
    if (e) {
      bytes -= e.bytes;
      memory.delete(k);
    }
  }
  function add(k, e) {
    drop(k);
    e.bytes = Buffer.byteLength(e.text) + Buffer.byteLength(k) + 128;
    if (e.bytes > maxBytes) return;
    memory.set(k, e);
    bytes += e.bytes;
    while (bytes > maxBytes || memory.size > max) drop(memory.keys().next().value);
  }
  function get(k) {
    const e = memory.get(k);
    if (!e || Date.now() >= e.until) {
      drop(k);
      return null;
    }
    memory.delete(k);
    memory.set(k, e);
    return e;
  }
  function once(k, fn) {
    if (flight.has(k)) {
      shared++;
      return flight.get(k);
    }
    if (flight.size >= 128) return Promise.reject(Error('Provider busy'));
    const task = Promise.resolve()
      .then(fn)
      .finally(() => flight.delete(k));
    flight.set(k, task);
    return task;
  }
  async function load(key, lifetime, fetcher) {
    const k = createHash('sha256').update(key).digest('hex');
    const local = get(k);
    if (local) {
      hits++;
      return local;
    }
    return once(k, async () => {
      let old;
      try {
        const item = await storage.call('get', k);
        if (item) old = JSON.parse(item);
      } catch {}
      if (old && old.until > Date.now()) {
        hits++;
        add(k, old);
        return old;
      }
      const update = () =>
        once('refresh:' + k, async () => {
          misses++;
          const r = await fetcher(!!old);
          const text = await r.text();
          const value = {
            status: r.status,
            type: r.headers.get('content-type') || 'application/json',
            text,
            until: Date.now() + lifetime,
          };
          if (!r.ok) return value;
          let parsed;
          try {
            parsed = JSON.parse(text);
          } catch {
            return value;
          }
          if (!parsed || parsed.errors || parsed.error || Buffer.byteLength(text) > 262144) return value;
          add(k, value);
          await storage.call('set', [k, value.until + stale, JSON.stringify(value)]).catch(() => {});
          return value;
        });
      if (old) {
        hits++;
        update().catch(() => {});
        return old;
      }
      return update();
    });
  }
  setInterval(() => {
    for (const [k, e] of memory) if (e.until <= Date.now()) drop(k);
  }, 60000).unref();
  return {
    tasks: () => flight.values(),
    once,
    load,
    get,
    set: (k, status, type, text, ms) => add(k, { status, type, text, until: Date.now() + ms }),
    stats: () => ({ entries: memory.size, bytes, hits, misses, shared, active: flight.size }),
  };
}
module.exports = { createCache, publicQuery, ttl };
