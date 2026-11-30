import { shallowReactive } from 'vue';
import { listLabel, rateOf } from '../public/js/shiki.js';

const changes = shallowReactive(new Map());

export function posterRate(id) {
  changes.get(Number(id));
  return rateOf(id);
}

export function refreshPosterRate(id) {
  changes.set(id, (changes.get(id) || 0) + 1);
  const rate = rateOf(id);
  for (const poster of document.querySelectorAll(`.poster[data-quick-list][data-poster-id="${id}"]`)) {
    const old = poster.querySelector('.badge.list');
    if (!rate?.status) { old?.remove(); continue; }
    const badge = old || document.createElement('span');
    badge.className = `badge list st-${rate.status}`;
    badge.textContent = listLabel(rate.status);
    if (!old) poster.append(badge);
  }
}
