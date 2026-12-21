'use strict';
module.exports = function artwork({
  artCache,
  saveArt,
  tmdbKey,
  metrics,
  cache,
  log,
  sendJson,
  ANILIST,
  KITSU,
  TMDB,
  TMDB_IMG,
  ARM,
  ANIMEAPI,
}) {
  const fresh = (e) => e && Date.now() - e.at < (e.b || e.c || e.l || e.id ? 30 : 1 / 144) * 86400e3;
  const IMG_ACCEPT = { Accept: 'application/json' };

  function anilistArt(ids) {
    return cache.once('anilistArt:' + JSON.stringify([ids]), () => fetchanilistArt(ids));
  }
  async function fetchanilistArt(ids) {
    const out = {};
    const query =
      'query($ids:[Int]){Page(perPage:50){media(idMal_in:$ids,type:ANIME){idMal bannerImage coverImage{extraLarge large}}}}';
    try {
      const r = await metrics.provider('AniList')(ANILIST, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { ids } }),
      });
      const j = await r.json();
      if (j.errors && !j.data) throw new Error(j.errors[0].message);
      for (const m of (j.data && j.data.Page && j.data.Page.media) || []) {
        if (m.idMal)
          out[m.idMal] = {
            b: m.bannerImage || null,
            c: (m.coverImage && (m.coverImage.extraLarge || m.coverImage.large)) || null,
          };
      }
      for (const id of ids) if (!out[id]) out[id] = { b: null, c: null };
      return out;
    } catch (e) {
      log('warn', 'AniList');
      return null; // не кэшируем сбой
    }
  }
  function kitsuBanner(id) {
    return cache.once('kitsuBanner:' + JSON.stringify([id]), () => fetchkitsuBanner(id));
  }
  async function fetchkitsuBanner(id) {
    try {
      const q = `${KITSU}/mappings?filter[externalSite]=myanimelist/anime&filter[externalId]=${id}&include=item&fields[anime]=coverImage`;
      const r = await metrics.provider('Kitsu')(q, { headers: { Accept: 'application/vnd.api+json' } });
      if (!r.ok) return undefined;
      const j = await r.json();
      const item = (j.included || []).find((x) => x.type === 'anime');
      const c = item && item.attributes && item.attributes.coverImage;
      return c ? c.original || c.large || null : null;
    } catch {
      return undefined;
    }
  }

  /* ---- TMDB («как на AniScroll»): фон без надписей и логотип названия ---- */
  async function tmdbGet(pathAndQuery, key = tmdbKey()) {
    const bearer = key.length > 60 && key.includes('.');
    const u = new URL(TMDB + pathAndQuery);
    if (!bearer) u.searchParams.set('api_key', key);
    const r = await metrics.provider('TMDB')(u, {
      headers: { ...IMG_ACCEPT, ...(bearer ? { Authorization: 'Bearer ' + key } : {}) },
    });
    if (r.status === 404) return null;
    if (!r.ok) throw Object.assign(new Error('TMDB ' + r.status), { status: r.status });
    return r.json();
  }
  async function tmdbCheck(key) {
    try {
      await tmdbGet('/configuration', key);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.status === 401 ? 'TMDB не принял ключ.' : 'Нет связи с TMDB: ' + e.message };
    }
  }
  const isAnimation = (x) =>
    !!x && ((x.genre_ids || []).includes(16) || (x.genres || []).some((g) => g.id === 16));
  function tmdbMap(mal) {
    return cache.once('tmdbMap:' + JSON.stringify([mal]), () => fetchtmdbMap(mal));
  }
  async function fetchtmdbMap(mal) {
    const c = artCache['m' + mal];
    if (fresh(c)) return c.id ? c : null;
    let ids = {},
      uncertain = false;
    try {
      const r = await metrics.provider('ARM')(`${ARM}/ids?source=myanimelist&id=${mal}`, { headers: IMG_ACCEPT });
      if (!r.ok && r.status !== 404) uncertain = true;
      if (r.ok) ids = (await r.json()) || {};
    } catch {
      uncertain = true;
    }
    if (!ids.thetvdb && !ids.themoviedb && !ids.imdb) {
      try {
        const r = await metrics.provider('AnimeAPI')(`${ANIMEAPI}/myanimelist/${mal}`, { headers: IMG_ACCEPT });
        if (!r.ok && r.status !== 404) uncertain = true;
        if (r.ok) {
          const j = await r.json();
          ids = { themoviedb: j.themoviedb, imdb: j.imdb, thetvdb: j.thetvdb };
        }
      } catch {
        uncertain = true;
      }
    }
    let found = null;
    const find = async (ext, source) => {
      const j = await tmdbGet(`/find/${encodeURIComponent(ext)}?external_source=${source}`);
      const tv = j && (j.tv_results || []).find(isAnimation),
        mv = j && (j.movie_results || []).find(isAnimation);
      return tv ? { type: 'tv', id: tv.id } : mv ? { type: 'movie', id: mv.id } : null;
    };
    if (ids.thetvdb) found = await find(ids.thetvdb, 'tvdb_id');
    if (!found && ids.themoviedb) {
      for (const type of ['movie', 'tv']) {
        const j = await tmdbGet(`/${type}/${Number(ids.themoviedb)}`);
        if (isAnimation(j)) {
          found = { type, id: j.id };
          break;
        }
      }
    }
    if (!found && ids.imdb) found = await find(ids.imdb, 'imdb_id');
    if (!found && uncertain) throw Error('Mapping unavailable');
    artCache['m' + mal] = { ...(found || {}), at: Date.now() };
    return found;
  }
  // TMDB объединяет сезоны одного сериала, а MAL может выделять даже части сезона.
  const pendingEpisodeData = new Map();
  async function episodeData(path) {
    const key = 'episodes:' + path;
    const cached = cache.get(key);
    if (cached) return JSON.parse(cached.text);
    if (!pendingEpisodeData.has(key)) {
      const request = tmdbGet(path + '?language=ru-RU')
        .then((data) => {
          const rows = data?.episodes
            ? data.episodes.map(({ episode_number, air_date, name, still_path }) => ({
                number: episode_number,
                date: air_date,
                name,
                still: still_path,
              }))
            : (data?.seasons || [])
                .filter((s) => s.season_number > 0)
                .map((s) => ({
                  number: s.season_number,
                  date: s.air_date,
                  count: s.episode_count,
                }));
          cache.set(key, 200, 'application/json', JSON.stringify(rows), 6 * 3600e3);
          return rows;
        })
        .finally(() => pendingEpisodeData.delete(key));
      pendingEpisodeData.set(key, request);
    }
    return pendingEpisodeData.get(key);
  }

  async function handleEpisodeMetadata(res, url) {
    const wantStill = url.pathname === '/episode-still';
    const cards = url.pathname === '/episode-cards';
    const from = cards ? Number(url.searchParams.get('from') || 1) : 1;
    const mal = Number(url.searchParams.get('mal'));
    const count = Number(url.searchParams.get(wantStill ? 'episode' : 'count'));
    const premiere = Date.parse(url.searchParams.get('aired') || '');
    if (
      !Number.isSafeInteger(mal) ||
      mal < 1 ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 10000 ||
      !Number.isInteger(from) ||
      from < 1 ||
      from > count
    )
      return sendJson(res, 400, { error: 'Некорректный тайтл или число серий' });
    return sendJson(res, 200, await episodeMetadata({ mal, premiere, from, count, cards, wantStill }));
  }

  async function episodeMetadata({ mal, premiere, from, count, cards, wantStill }) {
    const result = {};
    if (!tmdbKey()) return result;
    try {
      const match = await tmdbMap(mal);
      if (match?.type !== 'tv') return result;
      const path = '/tv/' + match.id;
      const seasons = (await episodeData(path)).sort((a, b) => a.number - b.number);
      const day = 86400e3;
      const near = (date) => Math.abs(Date.parse(date) - premiere) <= 3 * day;
      let start = seasons.findIndex((s) => near(s.date));
      let offset = 0;
      if (start < 0 && Number.isFinite(premiere)) {
        start = seasons.findLastIndex((s) => Date.parse(s.date) <= premiere);
        if (start >= 0) {
          const episodes = await episodeData(path + '/season/' + seasons[start].number);
          const first = episodes.find((e) => near(e.date));
          if (first) offset = first.number - 1;
          else start = -1;
        }
      }
      if (start < 0 && seasons.length === 1 && (!premiere || !seasons[0].date)) start = 0;
      if (start < 0) return result;
      const parts = [];
      let base = -offset;
      for (const season of seasons.slice(start)) {
        if (base >= count || parts.length >= 50) break;
        // Для кадра загружаем только сезон, в который попала нужная серия.
        if (!season.count || base + season.count >= (wantStill ? count : from))
          parts.push({ base, number: season.number });
        if (!season.count) break;
        base += season.count;
      }
      await pool(parts, 3, async ({ base, number }) => {
        for (const ep of await episodeData(path + '/season/' + number)) {
          const n = base + ep.number;
          if (n < from || n > count) continue;
          const still = /^\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(ep.still)
            ? `${TMDB_IMG}/original${ep.still}`
            : null;
          const name = ep.name?.trim();
          const title =
            /[а-яё]/i.test(name) && !/^(?:серия|эпизод)\s*\d+$|^\d+\s*серия$/i.test(name) ? name : null;
          if (cards) result[n] = { title, still };
          else if (wantStill) {
            if (n === count && still) result.still = still;
          } else if (title) result[n] = title;
        }
      });
    } catch {
      /* Метаданные не должны мешать просмотру. */
    }
    return result;
  }

  const LOGO_LANGS = ['en', 'ru', null, 'ja'];
  function pickLogo(logos) {
    const rank = (x) => {
      const i = LOGO_LANGS.indexOf(x.iso_639_1 || null);
      return i < 0 ? 9 : i;
    };
    return (
      (logos || [])
        .slice()
        .sort(
          (a, b) =>
            rank(a) - rank(b) || (b.vote_average || 0) - (a.vote_average || 0) || (b.width || 0) - (a.width || 0),
        )[0] || null
    );
  }
  function pickBackdrop(list) {
    const textless = (list || []).filter((x) => !x.iso_639_1);
    const pool = textless.length ? textless : list || [];
    return (
      pool
        .slice()
        .sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0) || (b.width || 0) - (a.width || 0))[0] ||
      null
    );
  }
  function tmdbArt(mal) {
    return cache.once('tmdbArt:' + JSON.stringify([mal]), () => fetchtmdbArt(mal));
  }
  async function fetchtmdbArt(mal) {
    const c = artCache['t' + mal];
    if (fresh(c)) return c;
    const m = await tmdbMap(mal);
    let out = { b: null, l: null, at: Date.now() };
    if (m) {
      const j = await tmdbGet(`/${m.type}/${m.id}/images?include_image_language=en,ru,ja,null`);
      const bd = j && pickBackdrop(j.backdrops),
        lg = j && pickLogo(j.logos);
      out = {
        b: bd ? `${TMDB_IMG}/w1280${bd.file_path}` : null,
        l: lg ? `${TMDB_IMG}/w500${lg.file_path}` : null,
        at: Date.now(),
      };
    }
    artCache['t' + mal] = out;
    return out;
  }
  async function pool(items, n, fn) {
    const queue = items.slice();
    await Promise.all(
      Array.from({ length: Math.min(n, queue.length) }, async () => {
        while (queue.length) {
          const x = queue.shift();
          try {
            await fn(x);
          } catch (e) {
            log('warn', 'provider');
          }
        }
      }),
    );
  }

  async function artworkFor(ids, { banner, wantCover = false, wantLogo = false }) {
    const useTmdb = !!tmdbKey() && (banner === 'tmdb' || wantLogo);
    const needAnilist = banner === 'all' || banner === 'anilist' || banner === 'tmdb' || wantCover;

    const tmdbTask = useTmdb
      ? pool(
          ids.filter((id) => !fresh(artCache['t' + id])),
          4,
          tmdbArt,
        )
      : null;
    if (needAnilist) {
      const miss = ids.filter((id) => !fresh(artCache['a' + id]));
      for (let i = 0; i < miss.length; i += 50) {
        const got = await anilistArt(miss.slice(i, i + 50));
        if (got) for (const [id, v] of Object.entries(got)) artCache['a' + id] = { ...v, at: Date.now() };
      }
    }
    await tmdbTask;
    if (banner === 'all' || banner === 'kitsu' || banner === 'tmdb') {
      // Kitsu — запасной источник баннеров, не больше 8 запросов за раз
      const need = ids
        .filter((id) => {
          const a = artCache['a' + id],
            t = artCache['t' + id];
          const has = (banner === 'tmdb' && t && t.b) || (banner !== 'kitsu' && a && a.b);
          return !has && !fresh(artCache['k' + id]);
        })
        .slice(0, 8);
      await pool(need, 4, async (id) => {
        const b = await kitsuBanner(id);
        if (b !== undefined) artCache['k' + id] = { b, at: Date.now() };
      });
    }
    const keys = Object.keys(artCache);
    if (keys.length > 5000) for (const key of keys.slice(0, keys.length - 5000)) delete artCache[key];
    saveArt();

    const out = {};
    for (const id of ids) {
      const a = artCache['a' + id] || {},
        k = artCache['k' + id] || {},
        t = artCache['t' + id] || {};
      const chain = { all: [a.b, k.b], anilist: [a.b], kitsu: [k.b], tmdb: [useTmdb && t.b, a.b, k.b], none: [] }[
        banner
      ] || [a.b, k.b];
      out[id] = {
        banners: chain.filter(Boolean),
        c: wantCover ? a.c || null : null,
        l: wantLogo && useTmdb ? t.l || null : null,
      };
    }
    return out;
  }

  // GET /art?ids=1,2&banner=all|anilist|kitsu|tmdb|none&cover=shikimori|anilist&logo=1
  async function handleArt(req, res, url) {
    const ids = [
      ...new Set(
        String(url.searchParams.get('ids') || '')
          .split(',')
          .map(Number)
          .filter((x) => x > 0),
      ),
    ].slice(0, 60);
    const artwork = await artworkFor(ids, {
      banner: url.searchParams.get('banner') || 'all',
      wantCover: url.searchParams.get('cover') === 'anilist',
      wantLogo: url.searchParams.get('logo') === '1',
    });
    const out = Object.fromEntries(
      Object.entries(artwork).map(([id, { banners, c, l }]) => [id, { b: banners[0] || null, c, l }]),
    );
    sendJson(res, 200, out);
  }
  return { artworkFor, tmdbCheck, episodeMetadata, handleEpisodeMetadata, handleArt };
};
