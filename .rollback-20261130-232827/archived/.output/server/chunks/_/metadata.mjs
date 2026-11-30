import { g as getQuery, e as getRouterParam, f as createError, h as setHeader, i as getHeader, j as defineCachedFunction } from './nitro.mjs';
import { createHash } from 'node:crypto';

const origin = () => (process.env.SHIKIMORI_ORIGIN || "https://shikimori.io").replace(/\/+$/, "");
function select(a) {
  var _a;
  if (!a || !Number.isSafeInteger(Number(a.id)) || Number(a.id) <= 0) throw createError({ statusCode: 502, statusMessage: "Invalid metadata" });
  return {
    id: Number(a.id),
    title: String(a.russian || a.name || ""),
    description: String(a.description || "").replace(/<[^>]*>|\[[^\]]*\]/g, ""),
    kind: String(a.kind || ""),
    status: String(a.status || ""),
    episodes: Number(a.episodes) || 0,
    poster: ((_a = a.image) == null ? void 0 : _a.original) ? new URL(a.image.original, origin()).href : "",
    score: Number(a.score) || 0,
    year: Number(String(a.aired_on || "").slice(0, 4)) || 0
  };
}
async function loadMetadata(path) {
  const response = await fetch(origin() + "/api/" + path, {
    headers: { Accept: "application/json", "User-Agent": "Yoru" },
    signal: AbortSignal.timeout(1e4)
  });
  if (!response.ok) throw createError({ statusCode: response.status === 404 ? 404 : 502, statusMessage: "Metadata unavailable" });
  const value = await response.json();
  if (!Array.isArray(value) && !(value == null ? void 0 : value.id)) throw createError({ statusCode: 502, statusMessage: "Invalid metadata" });
  return (Array.isArray(value) ? value : [value]).map(select);
}
const publicMetadata = defineCachedFunction(loadMetadata, {
  name: "public-anime-metadata-v1",
  maxAge: 60,
  swr: true,
  staleMaxAge: 60,
  getKey: (path) => createHash("sha256").update(origin() + ":" + path).digest("hex")
});
async function pageMetadata(event) {
  var _a;
  const query = getQuery(event);
  const id = getRouterParam(event, "id");
  let path;
  if (id) {
    if (!/^\d+$/.test(id)) throw createError({ statusCode: 404 });
    path = "animes/" + id;
  } else {
    const params = new URLSearchParams();
    for (const key of ["genre", "genre_v2", "kind", "status", "season", "order", "page", "limit", "censored"]) {
      if (query[key] != null) params.set(key, String(query[key]));
    }
    if (query.genre != null) {
      const genres = String(query.genre).split(",").map(Number).filter(Number.isFinite);
      params.delete("genre");
      if (genres.some((id2) => id2 < 0)) params.set("genre", genres.filter((id2) => id2 < 0).map(Math.abs).join(","));
      if (genres.some((id2) => id2 > 0)) params.set("genre_v2", genres.filter((id2) => id2 > 0).join(","));
    }
    if (!params.has("limit")) params.set("limit", "30");
    if (!params.has("order")) params.set("order", "popularity");
    if (!params.has("censored")) params.set("censored", "true");
    params.sort();
    path = "animes?" + params;
  }
  setHeader(event, "cache-control", "private, no-store");
  const metadata = await (query.catalog === "1" ? loadMetadata(path) : publicMetadata(path));
  if (query.episode != null) {
    if (!/^\d+$/.test(String(query.episode))) throw createError({ statusCode: 404 });
    const episode = await $fetch("/api/episodes/" + query.episode, {
      headers: { cookie: getHeader(event, "cookie") || "", authorization: getHeader(event, "authorization") || "" }
    });
    if (!((_a = episode == null ? void 0 : episode.data) == null ? void 0 : _a.id)) throw createError({ statusCode: 404, statusMessage: "Episode unavailable" });
    return metadata.map((a) => {
      var _a2;
      return {
        ...a,
        episodeNumber: String(episode.data.episodeFull || episode.data.episodeInt || ""),
        hasTranslations: Boolean((_a2 = episode.data.translations) == null ? void 0 : _a2.length)
      };
    });
  }
  return metadata;
}

export { pageMetadata as p };
//# sourceMappingURL=metadata.mjs.map
