'use strict';

const PUBLIC_FIELDS = new Set(
  'data id name russian english japanese title titles kind status score episodes episodes_aired aired_on released_on duration rating description descriptionHtml description_html synopsis episodeInt episodeFull episodeTitle episodeType isActive numberOfEpisodes myAnimeListId seriesId episodeId type typeKind language authors author studio season year next_episode_at anime series episode'.split(
    ' ',
  ),
);
function publicMetadata(value, path) {
  if (Array.isArray(value)) return value.slice(0, 100).map((item) => publicMetadata(item, path));
  if (!value || typeof value !== 'object') return value;
  if (/^\/api\/animes\/\d+\/franchise$/.test(path)) {
    const { nodes, links } = value;
    if (!Array.isArray(nodes) || !Array.isArray(links)) return null;
    return {
      nodes: nodes.map(({ id, date, name, image_url, year, kind, weight }) => ({
        id,
        date,
        name,
        image_url,
        year,
        kind,
        weight,
      })),
      links: links.map(({ source_id, target_id, relation }) => ({ source_id, target_id, relation })),
    };
  }
  // Scoped public shapes for character screens: role cards and the character page.
  // Only these two paths widen the general filter; every other guest response stays on PUBLIC_FIELDS.
  if (/^\/api\/animes\/\d+\/roles$/.test(path)) return pickRole(value);
  if (/^\/api\/characters\/\d+$/.test(path)) return pickCharacter(value);
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => PUBLIC_FIELDS.has(k))
      .map(([k, v]) => [k, publicMetadata(v)]),
  );
}
// Guest role list for a title: character identity + portrait, no people/seyu links.
const pickImage = (image) =>
  image && typeof image === 'object'
    ? Object.fromEntries(
        ['original', 'preview', 'x96', 'x48']
          .filter((k) => typeof image[k] === 'string')
          .map((k) => [k, image[k]]),
      )
    : null;
function pickCard(value) {
  const out = {};
  for (const k of [
    'id',
    'name',
    'russian',
    'kind',
    'status',
    'score',
    'episodes',
    'episodes_aired',
    'aired_on',
    'released_on',
    'description',
    'descriptionHtml',
  ]) {
    if (value[k] != null) out[k] = value[k];
  }
  const image = pickImage(value.image);
  if (image) out.image = image;
  return out;
}
function pickRole(value) {
  const out = { id: value.id };
  for (const k of ['roles', 'roles_en', 'roles_russian', 'role']) {
    if (Array.isArray(value[k])) out[k] = value[k].filter((x) => typeof x === 'string').slice(0, 6);
    else if (typeof value[k] === 'string') out[k] = value[k];
  }
  if (value.character && typeof value.character === 'object') {
    const ch = value.character,
      c = {};
    for (const k of ['id', 'name', 'russian']) if (ch[k] != null) c[k] = ch[k];
    const poster =
      pickImage(ch.image) ||
      (ch.poster && typeof ch.poster.mainUrl === 'string' ? pickImage({ original: ch.poster.mainUrl }) : null);
    // Existing renderers read character.poster.mainUrl; expose portrait there and keep image too.
    if (poster?.original) c.poster = { mainUrl: poster.original };
    if (poster) c.image = poster;
    out.character = c;
  }
  return out;
}
function pickCharacter(value) {
  const out = {};
  for (const k of [
    'id',
    'name',
    'russian',
    'altname',
    'japanese',
    'description',
    'description_html',
    'descriptionHtml',
  ]) {
    if (value[k] != null) out[k] = typeof value[k] === 'string' ? value[k] : value[k];
  }
  const image = pickImage(value.image);
  if (image) out.image = image;
  if (Array.isArray(value.animes)) {
    out.animes = value.animes
      .slice(0, 100)
      .map((a) =>
        a && typeof a === 'object' ? { ...pickCard(a), role: typeof a.role === 'string' ? a.role : undefined } : a,
      );
  }
  if (Array.isArray(value.mangas))
    out.mangas = value.mangas.slice(0, 100).map((m) => (m && typeof m === 'object' ? pickCard(m) : m));
  return out;
}
module.exports = { publicMetadata };
