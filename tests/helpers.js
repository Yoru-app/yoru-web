'use strict';
// Тестовый стенд: поднимает сервер Yoru на случайном порту с временным DATA_DIR
// и синтетическим upstream (Shikimori, Anime365, AniList, Kitsu, TMDB, ARM).
// Реальные данные, .env, токены и аккаунты не читаются.
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

const created=new Set();
process.once('exit',()=>{
  for(const dir of created)fs.rmSync(dir,{recursive:true,force:true,maxRetries:3});
});
function tempDir(prefix = 'yoru-test-') {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  created.add(dir);
  return dir;
}

// Синтетический upstream — принимает всё, отвечает заготовками.
function startUpstream() {
  const state = {
    requests: [],
    whoami: { id: 4242, nickname: 'tester', avatar: 'https://shikimori.io/a.png', image: { x80: 'https://shikimori.io/a.png' } },
    tokenFor: 'good-code',
    accessToken: 'access-365',
  };
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const u = new URL(req.url, 'http://local');
      state.requests.push({ path: u.pathname, query: Object.fromEntries(u.searchParams), authorization: !!req.headers.authorization });
      const json = (o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
      // Shikimori
      if (u.pathname === '/oauth/token') {
        let code = '';
        try { code = JSON.parse(body || '{}').code || ''; } catch { /* */ }
        const access = code === 'good2' ? 'shiki-access-2' : 'shiki-access';
        return json({ access_token: access, refresh_token: 'shiki-refresh', expires_in: 86400, created_at: Math.floor(Date.now() / 1000), scope: 'user_rates' });
      }
      if (u.pathname === '/api/users/whoami') {
        const auth = req.headers.authorization || '';
        if (auth === 'Bearer good' || auth === 'Bearer shiki-access') return json(state.whoami);
        if (auth === 'Bearer good2' || auth === 'Bearer shiki-access-2') return json({ ...state.whoami, id: 5555, nickname: 'second' });
        return json({}, 401);
      }
      if (u.pathname === '/api/animes') return json([{ id: 1, name: 'Anime', russian: 'Anime', kind: 'tv', aired_on: '2026-01-01' }]);
      if (u.pathname === '/api/animes/1/roles') return json([{ id: 10, roles: ['Main'], roles_en: ['Main'], roles_russian: ['Главный герой'], character: { id: 51, name: 'Char A', russian: 'Персонаж А', image: { original: '/system/characters/original/51.jpg' }, seyu: [{ id: 9 }], favoured: false } }, { id: 11, roles: ['Supporting'], roles_russian: ['Второстепенный'], character: { id: 52, name: 'Char B', russian: 'Персонаж Б', image: { original: '/system/characters/original/52.jpg' } } }]);
      if (u.pathname === '/api/genres') return json([]);
      if (u.pathname === '/api/calendar') return json([{ id: 1, name: 'X', russian: 'Икс' }]);
      if (/^\/api\/animes\/\d+$/.test(u.pathname)) {
        const id = Number(u.pathname.split('/').pop());
        if (id === 404) return json({}, 404);
        return json({ id, name: 'Anime', russian: 'Аниме', descriptionHtml: '<p>desc &amp; <b>bold</b></p>', description: 'Описание тайтла', kind: 'tv', aired_on: '2025-01-01', status: 'ongoing', score: '8.5', episodes: 12, episodes_aired: 5, image: { original: '/system/animes/original/' + id + '.jpg' } });
      }
      if (/^\/api\/characters\/\d+$/.test(u.pathname)) { if (u.pathname.endsWith('/999')) return json({}, 404); return json({ id: 1, name: 'Character', russian: 'Персонаж', altname: 'Alt Name', japanese: 'キャラ', description: '<b>desc</b>', description_html: '<b>desc</b>', favoured: true, thread_id: 9, image: { original: '/system/characters/original/1.jpg', preview: '/system/characters/preview/1.jpg' }, seyu: [{ id: 9, name: 'VA' }], animes: [{ id: 1, name: 'Anime', russian: 'Аниме', kind: 'tv', status: 'released', score: '8.5', aired_on: '2020-01-01', description: 'desc', image: { original: '/system/animes/original/1.jpg' }, role: 'Main', roles: ['Main'], episodes: 12 }], mangas: [{ id: 5, name: 'Manga', russian: 'Манга', kind: 'manga', image: { original: '/system/mangas/original/5.jpg' }, volumes: 3 }] }); }
      if (u.pathname === '/api/graphql') return json({ data: { animes: [] } });
      // Anime365
      if (u.pathname === '/api/series') return json({ data: [{ id: 10, myAnimeListId: 1, title: 'S', numberOfEpisodes: 12 }] });
      if (/^\/api\/series\/\d+$/.test(u.pathname)) return json({ data: { id: 10, title: 'S', episodes: [{ id: 100, episodeInt: '1', episodeFull: '1 серия', isActive: 1 }] } });
      if (/^\/api\/episodes\/\d+$/.test(u.pathname)) return json({ data: { id: 100, episodeFull: '1 серия', privateField: 'private', stream: ['closed'], access_token: 'synthetic-secret' } });
      if (u.pathname.startsWith('/api/translations/embed/')) return json({ data: { stream: [{ urls: [`http://127.0.0.1:${server.address().port}/media/test.m3u8`] }], download: [] } });
      if (u.pathname === '/media/test.m3u8') { res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' }); return res.end('#EXTM3U\nsegment.ts\n'); }
      if (u.pathname === '/media/segment.ts') { res.writeHead(200, { 'Content-Type': 'video/mp2t' }); return res.end('synthetic media'); }
      // Синтетический баннер для OG (валидный PNG с «широким» цветом).
      if (u.pathname === '/original/second.jpg' || u.pathname === '/media/banner.png' || u.pathname === '/w1280/tmdb-banner.png') {
        const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAF0lEQVR42mP8z8BQz0AEYBxVSF+FAP5FBA0FHZiNAAAAAElFTkSuQmCC', 'base64');
        res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': png.length }); return res.end(png);
      }
      if (u.pathname === '/api/translations') return json({ data: [{ id: 100 }] });
      // AniList / Kitsu / TMDB / ARM
      if (u.pathname === '/ids' && u.searchParams.get('id') === '1') return json({ themoviedb: 501 });
      if (u.pathname === '/movie/501') return json({}, 404);
      if (u.pathname === '/tv/501') return json({ id: 501, genre_ids: [16], seasons: [
        { season_number: 0, episode_count: 1 }, { season_number: 1, air_date: '2024-01-01', episode_count: 1 },
        { season_number: 2, air_date: '2025-01-01', episode_count: 3 },
      ] });
      if (u.pathname === '/tv/501/season/1') return json({ episodes: [{ episode_number: 1, name: 'Начало' }] });
      if (u.pathname === '/tv/501/season/2' && u.searchParams.get('language') === 'ru-RU') return json({ episodes: [
        { episode_number: 1, name: 'Возвращение', air_date: '2025-01-01' },
        { episode_number: 2, name: 'Episode 2', air_date: '2025-01-08', still_path: '/second.jpg' },
        { episode_number: 3, name: 'Новый путь', air_date: '2025-04-01', still_path: '/third.jpg' },
      ] });
      if (u.pathname === '/tv/501/images') return json({ backdrops: [{ file_path: '/tmdb-banner.png', iso_639_1: null }] });
      if (u.pathname === '/graphql') {
        const base = `http://127.0.0.1:${server.address().port}`;
        const media = { idMal: 1, bannerImage: base + '/media/banner.png', coverImage: { extraLarge: base + '/media/banner.png' } };
        const ids = JSON.parse(body || '{}').variables?.ids || [];
        return json({ data: { Media: media, Page: { media: ids.includes(1) ? [media] : [] } } });
      }
      return json({ data: [] });
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    resolve({ server, base, state });
  }));
}

// Запускает сервер Yoru с временными данными и синтетическим upstream.
async function startServer(envExtra = {}) {
  const dataDir = envExtra.DATA_DIR || tempDir();
  const upstream = await startUpstream();
  const upstreamHost = new URL(upstream.base).hostname;
  const listener=http.createServer();
  await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));
  const port=listener.address().port;
  await new Promise(resolve=>listener.close(resolve));
  const env = {
    ...process.env,
    DATA_DIR: dataDir,
    PORT: String(port),
    HOST: '127.0.0.1',
    PUBLIC_URL: '',
    YORU_TRUSTED_ORIGINS: '',
    ANIME365_TOKEN: '',
    TMDB_API_KEY: '',
    TMDB_TOKEN: '',
    SHIKIMORI_ORIGIN: upstream.base,
    ANIME365_SITE: upstream.base,
    ANILIST_URL: upstream.base + '/graphql',
    KITSU_URL: upstream.base,
    TMDB_URL: upstream.base,
    TMDB_IMG: upstream.base,
    ARM_URL: upstream.base,
    ANIMEAPI_URL: upstream.base,
    YORU_ADMIN_LOGIN: 'admin',
    YORU_ADMIN_PASSWORD: 'admin-pass-123456',
    SHIKIMORI_CLIENT_ID: 'test-client',
    SHIKIMORI_CLIENT_SECRET: 'test-secret',
    YORU_REGISTER_LIMIT: '100',
    YORU_LOGIN_LIMIT: '100',
    YORU_VAULT_KEY: require('crypto').randomBytes(32).toString('base64'),
    YORU_OG_IMG_HOSTS: upstreamHost,
    ...envExtra,
  };
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe','ipc'] });
  let out = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  const base = `http://127.0.0.1:${port}`;
  // ждём готовности
  const deadline = Date.now() + 8000;
  for (;;) {
    try {
      const r = await fetch(base + '/healthz');
      if (r.ok) break;
    } catch { /* ещё не поднялся */ }
    if (child.exitCode!==null || Date.now() > deadline) { upstream.server.close(); child.kill(); throw new Error('server did not start:\n' + out); }
    await new Promise((r) => setTimeout(r, 100));
  }
  return {
    base, dataDir, upstream, child, log: () => out,
    stop: () => new Promise((resolve) => {
      upstream.server.close();
      if(child.exitCode!==null)return resolve();
      const deadline=setTimeout(()=>child.kill('SIGKILL'),10000);
      child.once('exit', () => {
        clearTimeout(deadline);

        resolve();
      });
      if(child.connected) child.send('shutdown');else child.kill();
    }),
  };
}

// fetch-обёртка с cookie jar и заголовком X-Yoru для записи.
function client(base) {
  const jar = new Map();
  const cookieHeader = () => [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  async function req(method, pathAndQuery, { body, form, headers = {}, origin = base } = {}) {
    const h = { Accept: 'application/json', ...headers };
    if (jar.size) h.Cookie = cookieHeader();
    let payload;
    if (form) { h['Content-Type'] = h['Content-Type'] || 'application/x-www-form-urlencoded'; payload = new URLSearchParams(form).toString(); }
    else payload = body == null ? undefined : (typeof body === 'string' ? body : JSON.stringify(body));
    if (method !== 'GET' && method !== 'HEAD') { h['X-Yoru'] = '1'; if (!h['Content-Type']) h['Content-Type'] = 'application/json'; if (!h.Origin) h.Origin = origin; }
    const res = await fetch(base + pathAndQuery, { method, headers: h, body: payload, redirect: 'manual' });
    const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
    for (const c of setCookie) {
      const m = /^([^=]+)=([^;]*)/.exec(c);
      if (!m) continue;
      if (/Max-Age=0/i.test(c) || m[2] === '') jar.delete(m[1]); else jar.set(m[1], m[2]);
    }
    const text = await res.text();
    let json = null; try { json = text ? JSON.parse(text) : null; } catch { /* not json */ }
    return { status: res.status, headers: res.headers, text, json };
  }
  return { get: (p, o) => req('GET', p, o), post: (p, b, o) => req('POST', p, { body: b, ...o }), req, jar };
}

module.exports = { ROOT, tempDir, startServer, client };