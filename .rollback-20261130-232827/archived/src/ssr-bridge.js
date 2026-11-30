let snapshot;
export function seedCatalogSnapshot(value) { snapshot = value; }
export function takeCatalogSnapshot(params) {
  if (!snapshot || location.pathname !== '/catalog' || snapshot.path !== location.pathname + location.search) return null;
  const q = new URLSearchParams(location.search);
  if (Number(params.page || 1) !== Math.max(1, Number(q.get('page')) || 1) || Number(params.limit || 30) !== 30 || params.search || params.ids || params.excludeIds || params.censored === false) return null;
  for (const key of ['genre', 'kind', 'status', 'season', 'order']) {
    if (String(params[key] || (key === 'order' ? 'popularity' : '')) !== (q.get(key) || (key === 'order' ? 'popularity' : ''))) return null;
  }
  const result = snapshot.items.map(a => ({ ...a, name: a.title, russian: a.title, posterBig: a.poster, score: Number(a.score) || 0, year: a.year || 0, genres: [], studios: [] }));
  snapshot = null;
  performance.mark('yoru:ssr-catalog-reused');
  return result;
}
