'use strict';
module.exports = function shikimori({
  getApp,
  shikiRoute,
  SHIKI,
  shikiUA,
  saveUsers,
  storage,
  isGuestAllowed,
  sameOriginWrite,
  sendJson,
  send,
  readBody,
}) {
  const throttle = (() => {
    let last = 0;
    const minute = [];
    let chain = Promise.resolve();
    let waiting = 0;
    return (fn, background = false) => {
      if (waiting >= 100 || (background && waiting > 0)) return Promise.reject(Error('Shikimori busy'));
      waiting++;
      const run = chain.then(async () => {
        for (;;) {
          const now = Date.now();
          while (minute.length && now - minute[0] > 60000) minute.shift();
          const wait = Math.max(
            Math.max(0, last + 250 - now),
            minute.length >= 85 ? 60000 - (now - minute[0]) + 50 : 0,
          );
          if (!wait) break;
          if (wait > 8000 || (background && wait > 300)) throw Error('Shikimori busy');
          await new Promise((r) => setTimeout(r, wait));
        }
        last = Date.now();
        minute.push(last);
      });
      chain = run.catch(() => {});
      return run.finally(() => waiting--).then(fn);
    };
  })();

  const refreshing = new Map(); // uid → promise
  async function refreshToken(u) {
    const app = getApp();
    const t = u.token;
    if (!t || !t.refresh_token || !app) throw Object.assign(new Error('not logged in'), { code: 401 });
    if (!refreshing.has(u.id)) {
      refreshing.set(
        u.id,
        (async () => {
          const r = await shikiRoute.upstream(
            SHIKI + '/oauth/token',
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'User-Agent': shikiUA() },
              body: JSON.stringify({
                grant_type: 'refresh_token',
                client_id: app.client_id,
                client_secret: app.client_secret,
                refresh_token: t.refresh_token,
              }),
            },
            throttle,
          );
          const body = await r.text();
          if (!r.ok) {
            if (r.status === 401 || (r.status === 400 && body.includes('invalid_grant'))) {
              if (u.token === t) {
                u.token = null;
                saveUsers();
              }
              throw Object.assign(new Error('Сессия Shikimori истекла. Войдите снова.'), { code: 401 });
            }
            throw Object.assign(new Error('Shikimori не обновил токен: ' + r.status), { code: r.status });
          }
          const fresh = JSON.parse(body);
          if (u.token === t) {
            u.token = fresh;
            saveUsers();
            await storage.flush();
          }
          return fresh;
        })().finally(() => refreshing.delete(u.id)),
      );
    }
    return refreshing.get(u.id);
  }
  async function accessToken(u) {
    const t = u && u.token;
    if (!t) return null;
    if (Date.now() < ((t.created_at || 0) + (t.expires_in || 0)) * 1000 - 60000) return t.access_token;
    return (await refreshToken(u)).access_token;
  }
  async function shikiFetch(url, { method = 'GET', body, user = null, token: given, background = false } = {}) {
    const doFetch = async (token) => {
      const headers = { 'User-Agent': shikiUA(), Accept: 'application/json' };
      if (body != null) headers['Content-Type'] = 'application/json';
      if (token) headers.Authorization = 'Bearer ' + token;
      for (let attempt = 0; ; attempt++) {
        const r = await shikiRoute.upstream(url, { method, headers, body }, (fn) => throttle(fn, background));
        const retry = r.headers.get('retry-after');
        const delay = Number(retry) * 1000 || Math.max(0, Date.parse(retry) - Date.now()) || 0;
        if (
          (method === 'GET' ||
            (method === 'POST' && url.endsWith('/api/graphql') && publicQuery(JSON.parse(body)))) &&
          [429, 502, 503, 504].includes(r.status) &&
          attempt < 2 &&
          !background &&
          delay <= 10000
        ) {
          await r.body?.cancel().catch(() => {});
          await new Promise((ok) => setTimeout(ok, Math.max(delay, 300 * 2 ** attempt) + Math.random() * 180));
          continue;
        }
        return r;
      }
    };
    let token = given || null;
    if (!token && user) {
      try {
        token = await accessToken(user);
      } catch {
        token = null;
      }
    }
    let r = await doFetch(token);
    if (r.status === 401 && token && user) {
      try {
        token = (await refreshToken(user)).access_token;
        const next = await doFetch(token);
        await r.body?.cancel();
        r = next;
      } catch {
        /* вернём 401 */
      }
    }
    return r;
  }

  const { createCache, publicQuery, ttl } = require('./cache');
  const cache = createCache(storage);

  function publicRest(url) {
    const target = SHIKI + '/api/' + url.pathname.slice(7) + url.search;
    return cache.load(target, ttl(url), (background) => shikiFetch(target, { background }));
  }

  async function handleShiki(req, res, url) {
    const rest = url.pathname.slice('/shiki/'.length) + url.search;
    const method = req.method;
    if (method !== 'GET' && !req.device && !sameOriginWrite(req))
      return sendJson(res, 403, { error: 'forbidden' });
    if (method !== 'GET' && !req.user.token)
      return sendJson(res, 401, { error: 'Войдите через Shikimori снова, чтобы менять список.' });
    if (method === 'GET' && url.searchParams.get('order') !== 'random' && isGuestAllowed(req, url)) {
      const c = await publicRest(url);
      return send(res, c.status, c.text, c.type);
    }
    const body = method === 'GET' || method === 'HEAD' ? undefined : await readBody(req);
    const up = await shikiFetch(SHIKI + '/api/' + rest, { method, body: body || undefined, user: req.user });
    const text = await up.text();
    const type = up.headers.get('content-type') || 'application/json; charset=utf-8';

    send(res, up.status, text, type);
  }
  async function handleGql(req, res) {
    const body = await readBody(req);
    let q;
    try {
      q = JSON.parse(body);
    } catch {
      return sendJson(res, 400, { errors: [{ message: 'bad json' }] });
    }
    if (publicQuery(q) && !/\border\s*:\s*random\b/.test(q.query)) {
      const key = 'g:' + SHIKI + body;
      const url = new URL('/animes', 'http://local');
      if (q.query.includes('search:')) url.searchParams.set('search', '1');
      const entry = await cache.load(key, ttl(url), (background) =>
        shikiFetch(SHIKI + '/api/graphql', { method: 'POST', body, background }),
      );
      return send(res, entry.status, entry.text, entry.type);
    }
    const up = await shikiFetch(SHIKI + '/api/graphql', { method: 'POST', body, user: req.user });
    send(res, up.status, await up.text(), up.headers.get('content-type') || 'application/json');
  }

  /* ------------------------------------------------------------- страницы входа */
  return { cache, throttle, shikiFetch, handleShiki, handleGql, publicRest };
};
