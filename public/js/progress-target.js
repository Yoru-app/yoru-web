// Чистая логика «Продолжить просмотр» и очереди записи позиции.
// Без DOM и хранилища: только данные, поэтому легко покрыть тестами.

// Порог «серия просмотрена». Совпадает с lib.seen() и серверным учётом (t >= 85%).
export const WATCHED_RATIO = 0.85;

// Номер серии из episodeInt; 0, если номера нет (фильмы, спецвыпуски, мусор).
export const episodeNumber = (ep) => {
  const n = parseFloat(ep && (ep.episodeInt ?? ep.n));
  return isNaN(n) ? 0 : n;
};

// Считается ли позиция досмотренной по тому же порогу, что и lib.seen/saveProgress.
export const isWatchedProgress = (p) => !!(p && p.d > 0 && p.t / p.d >= WATCHED_RATIO);

// Реально доступная следующая серия после текущей по номеру. Список — уже
// отфильтрованные и отсортированные серии ({ id, n }). Смотрим строго вперёд,
// ничего не угадываем: если номер не найден — null.
export function nextAvailableEpisode(episodes, currentN) {
  if (!Array.isArray(episodes) || !episodes.length) return null;
  let best = null;
  for (const ep of episodes) {
    const n = episodeNumber(ep);
    if (!(n > currentN)) continue;
    if (!best || n < episodeNumber(best)) best = ep;
  }
  return best;
}

// План карточки/перехода «Продолжить».
//   currentEid — серия, которую открывали последней (история тайтла)
//   episodes   — реально доступные серии [{ id, n }], по возрастанию
//   progress   — карта позиций { [eid]: { t, d } }
//   titleStatus/totalEpisodes — данные тайтла для решения «завершён ли»
// Возвращает:
//   { action: 'resume', eid }        — открыть серию с сохранённой позиции
//   { action: 'next',   eid }        — перейти на ближайшую следующую не досмотренную
//   { action: 'finished' }           — тайтл досмотрен до конца: убрать из «Продолжить»
//   { action: 'unknown', eid }       — данных мало (онгоинг/неполные): безопасно оставить как есть
export function planContinue({ currentEid, episodes, progress = {}, titleStatus = '', totalEpisodes = 0 } = {}) {
  if (!currentEid) return { action: 'unknown', eid: currentEid || 0 };
  const list = Array.isArray(episodes) ? episodes : [];
  const idx = list.findIndex((ep) => ep.id === currentEid);
  const current = idx >= 0 ? list[idx] : null;
  const currentP = progress[currentEid];

  // Не знаем реального списка или текущей серии в нём — ничего не двигаем.
  if (!list.length || !current) return { action: 'unknown', eid: currentEid };

  // Свежая частичная серия приоритетнее любой «следующей»: продолжаем её.
  if (!isWatchedProgress(currentP)) return { action: 'resume', eid: currentEid };

  const currentN = episodeNumber(current);
  // Идём вперёд, пропуская уже досмотренные серии: первая не досмотренная — цель.
  for (let i = idx + 1; i < list.length; i++) {
    const ep = list[i];
    if (!isWatchedProgress(progress[ep.id])) return { action: 'next', eid: ep.id };
  }

  // Дальше нет не досмотренных серий. Завершённый тайтл убираем из «Продолжить».
  if (isFinishedTitle({ status: titleStatus, totalEpisodes, currentN, lastAvailableN: episodeNumber(list[list.length - 1]) })) {
    return { action: 'finished' };
  }
  // Для онгоинга не предлагаем повторно последнюю вышедшую серию, когда она
  // уже просмотрена: следующей доступной серии пока нет.
  if (currentN > 0 && currentN >= episodeNumber(list[list.length - 1])) return { action: 'finished' };
  // Онгоинг или неполные данные — карточку не прячем и не угадываем новую серию.
  return { action: 'unknown', eid: currentEid };
}

// Тайтл действительно досмотрен до конца: вышел целиком, известно число серий,
// и текущая серия не раньше последней. Любой пробел в данных — «нет».
export function isFinishedTitle({ status, totalEpisodes, currentN, lastAvailableN }) {
  if (String(status || '') !== 'released') return false;
  const total = Number(totalEpisodes) || 0;
  if (!(total > 0)) return false;
  const n = Number(currentN) || 0;
  const last = Number(lastAvailableN) || 0;
  return n >= total && n >= last ? true : n >= total && last === 0;
}

// Синхронный вариант для continueHistory(): можно ли уже без сети понять, что
// тайтл полностью досмотрен, имея только запись истории ({ n }) и данные тайтла.
export function isFinishedHistoryEntry(entry, progress = {}) {
  const e = entry || {};
  const anime = e.anime || {};
  const n = Number(e.n) || 0;
  const eid = e.eid;
  const p = eid != null ? progress[eid] : null;
  if (!p || !isWatchedProgress(p)) return false;
  return isFinishedTitle({ status: anime.status, totalEpisodes: anime.episodes, currentN: n, lastAvailableN: n });
}

// Новый эпизод может быть в истории всего с несколькими секундами прогресса
// сразу после перехода с предыдущего. Считаем это продолжением, если соседняя
// серия того же тайтла уже досмотрена; случайный короткий запуск не проходит.
export function followsWatchedEpisode(entry, progress = {}) {
  const n = Number(entry?.n) || 0;
  const aid = Number(entry?.aid) || 0;
  if (!aid || n <= 1) return false;
  return Object.values(progress).some(p => Number(p?.aid) === aid && Number(p?.n) === n - 1 && isWatchedProgress(p));
}

// Время просмотра записи: cat (момент просмотра), иначе at (легаси/курсор).
export const viewTime = (x) => Number(x && x.cat) || Number(x && x.at) || 0;

// Принять ли позицию в локальную карту по её eid: только не старше уже
// сохранённой по времени просмотра. Запоздалый откат того же eid — нет.
export function shouldAcceptView(local, incoming) {
  if (!incoming) return false;
  return !local || viewTime(incoming) >= (Number(local.at) || 0);
}

// Должна ли запись incoming стать серией истории тайтла вместо old.
// Историю ведёт время просмотра: свежий осознанный возврат на более раннюю
// серию побеждает, запоздалая доставка старой — нет. При равном времени
// (пакет/соседние записи) не теряем более новую серию: тай-брейк по номеру.
export function historyEntryBeats(old, incoming) {
  if (!old) return !!incoming;
  if (!incoming) return false;
  const tNew = viewTime(incoming), tOld = Number(old.at) || 0;
  if (tNew > tOld) return true;
  if (tNew < tOld) return false;
  if (incoming.eid === old.eid) return false;
  const nNew = Number(incoming.n) || 0, nOld = Number(old.n) || 0;
  return nNew > nOld || (nNew === nOld && Number(incoming.eid) > Number(old.eid));
}

