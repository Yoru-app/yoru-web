import { reactive } from 'vue';

export const animeFilterDefaults = () => ({ genres: [], kind: [], status: [], season: [] });
export const animeFilterParams = (filters) => ({
  genre: filters.genres.join(','),
  kind: filters.kind.join(','),
  status: filters.status.join(','),
  season: filters.season.join(','),
});
export const hasAnimeFilters = (filters) => Object.values(animeFilterParams(filters)).some(Boolean);
const defaults = () => ({ ...animeFilterDefaults(), search: '', order: 'popularity' });
export const catalog = reactive({ ...defaults(), showAll: false });
export const catalogLocation = reactive({ page: 1, revision: 0 });
let locationSignature = '';
export function applyCatalogLocation(query) {
  const next = { search: String(query.q || query.search || ''), order: String(query.order || 'popularity') };
  for (const [field, key] of [['genres', 'genre'], ['kind', 'kind'], ['status', 'status'], ['season', 'season']]) {
    next[field] = String(query[key] || '').split(',').filter(Boolean);
  }
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const signature = JSON.stringify([next, page]);
  const changed = signature !== locationSignature;
  locationSignature = signature;
  for (const [key, value] of Object.entries(next)) {
    if (JSON.stringify(catalog[key]) !== JSON.stringify(value)) catalog[key] = value;
  }
  catalogLocation.page = page;
  if (changed) catalogLocation.revision++;
}
export function resetCatalog() { Object.assign(catalog, defaults()); }
