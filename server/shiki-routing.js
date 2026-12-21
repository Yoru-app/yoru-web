const ORIGINAL = 'https://shikimori.io';
const MIRROR = 'https://shiki-mori.com';
const beforeSend = new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ENETUNREACH','EHOSTUNREACH','UND_ERR_CONNECT_TIMEOUT']);

function createRouting(origin, enabled, request = fetch, now = Date.now) {
  const mirror = enabled && origin === ORIGINAL ? MIRROR : null;
  let retryAfter = 0;
  async function upstream(url, options = {}, schedule = fn => fn()) {
    if (!mirror || new URL(url).origin !== origin) return schedule(() => request(url, options));
    const { pathname, search } = new URL(url);
    const path = pathname + search;
    // Check server connectivity before submitting a single-use OAuth code.
    if (pathname === '/oauth/token' && now() >= retryAfter) {
      try {
        const probe = await upstream(origin + '/api/animes/1', {
          headers: { 'User-Agent': options.headers['User-Agent'], Accept: 'application/json' }
        }, schedule);
        await probe.body?.cancel();
      } catch { /* The token endpoint may still work. */ }
    }
    const read = !options.method || ['GET','HEAD'].includes(options.method) ||
      (path === '/api/graphql' && !/\bmutation\b/i.test(options.body || ''));
    const first = now() < retryAfter ? mirror : origin;
    async function run(base) {
      return schedule(() => request(base + path, {
        ...options, redirect: options.redirect || 'error', signal: AbortSignal.any([...(options.signal?[options.signal]:[]),AbortSignal.timeout(read ? 7000 : 12000)])
      }));
    }
    const blocked = r => r.status >= 500 || [408,451].includes(r.status) ||
      ((r.ok || r.status === 403) && /text\/html/i.test(r.headers.get('content-type') || ''));
    let response;
    try {
      response = await run(first);
      if (!blocked(response)) return response;
      if (!read && response.status !== 451) {
        if (first === origin) retryAfter = now() + 60000;
        return response;
      }
    } catch (e) {
      if(options.signal?.aborted)throw e;
      // A timeout after sending a write may mean the server already applied it.
      if (!read && !beforeSend.has(e.cause?.code)) {
        if (first === origin) retryAfter = now() + 60000;
        throw e;
      }
    }
    const second = first === origin ? mirror : origin;
    let fallback;
    try { fallback = await run(second); }
    catch (e) { if (response) return response; throw e; }
    if (!blocked(fallback)) retryAfter = second === mirror ? now() + 60000 : 0;
    await response?.body?.cancel().catch(() => {});
    return fallback;
  }
  return { mirror, upstream };
}

// Test reachability on the user's network. Only the two OAuth links carry state.
function authorizePage(primary, backup, escape) {
  return '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="referrer" content="no-referrer"><title>Вход в Yoru</title>' +
    '<style>body{background:#0e0d0e;color:#fff4e5;display:grid;place-items:center;min-height:90vh;font:16px system-ui;text-align:center}a{display:block;color:#f6c575;padding:12px}p{color:#c4b8aa}</style>' +
    '<main><h1>Вход через Shikimori</h1><p id="status">Проверяем подключение…</p>' +
    '<a id="primary" href="' + escape(primary) + '">Открыть shikimori.io</a>' +
    '<a id="backup" href="' + escape(backup) + '">Открыть shiki-mori.com</a></main>' +
    '<script>(' + function choose() {
      const probe = id => new Promise(resolve => {
        const image = new Image();
        const timer = setTimeout(() => resolve(false), 3000);
        image.onload = image.onerror = event => {
          clearTimeout(timer);
          resolve(event.type === 'load');
        };
        image.referrerPolicy = 'no-referrer';
        image.src = document.getElementById(id).origin + '/favicon.ico?yoru=' + Date.now();
      });
      probe('primary').then(async ok => {
        const id = ok ? 'primary' : await probe('backup') ? 'backup' : null;
        if (id) location.replace(document.getElementById(id).href);
        else document.getElementById('status').textContent = 'Не удалось проверить подключение. Выберите адрес вручную.';
      });
    }.toString() + ')()</script></html>';
}
module.exports = { createRouting, authorizePage };