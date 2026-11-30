export async function favoritesRequest(method = 'GET', anime) {
  const response = await fetch('/me/favorites', { method, cache: 'no-store',
    headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-Yoru': '1' },
    body: anime ? JSON.stringify({ id: anime.id, title: anime.title }) : undefined });
  if (!response.ok) throw new Error(response.status === 401 ? 'Нужен вход в Yoru' : 'Не удалось обновить избранное');
  return (await response.json()).items;
}
