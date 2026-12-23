import { stripHtml } from '../public/js/core.js';
import { cached } from '../public/js/shiki.js';

export function notificationEntry(item, remote) {
  if (!remote) {
    const anime = cached(item.aid) || { id: item.aid, title: item.title, poster: item.poster };
    const href = item.kind === 'episode' ? `#cont-${item.aid}-${Math.max(0, item.ep - 1)}` : `#anime-${item.aid}`;
    return { ...item, anime, href, title: anime.title || item.title };
  }
  const linked = item.linked;
  const animeId = linked && (item.linked_type === 'Anime' || linked.episodes !== undefined || linked.kind) ? linked.id : null;
  const anime = animeId ? cached(animeId) || { id: animeId, title: linked.russian || linked.name || '' } : null;
  return { id: item.id, anime, href: animeId ? `#anime-${animeId}` : '', title: anime?.title, read: item.read,
    text: stripHtml(item.html_body || item.body || ''), at: item.created_at };
}
