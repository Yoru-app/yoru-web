'use strict';

const choices = ['skip', 'completed', 'watching', 'planned', 'favorite'];
const validId = n => Number.isSafeInteger(n) && n > 0;
function validFilters(f) {
  return f && [10, 25, 50, 100].includes(f.size) &&
    ['kind', 'status', 'genres'].every(key => Array.isArray(f[key]) && f[key].length <= 250 &&
      f[key].every(x => typeof x === 'string' || typeof x === 'number')) &&
    [f.min, f.max, f.from, f.to].every(Number.isFinite) &&
    f.min >= 0 && f.min <= f.max && f.max <= 10 && f.from >= 1900 && f.from <= f.to && f.to <= 2100 &&
    JSON.stringify(f).length <= 4096;
}

function initial() {
  return { rev: 0, deck: [], picks: [], seen: [], skipped: [], cursor: 0, applying: false, batches: 0 };
}

// Each accepted action advances the revision, including retries from a different browser.
function transition(s, b, now = Date.now()) {
  if (!b || b.rev !== s.rev) return null;
  const next = { ...s, rev: s.rev + 1 };
  const n = s.deck.length;
  if (s.applying) {
    if (b.action === 'resume' && s.until <= now) return { ...next, until: now + 60000 };
    if (b.action === 'pause') return { ...next, until: 0 };
    if (b.action !== 'advance' || !s.until) return null;
    if (s.cursor + 1 < n) return { ...next, cursor: s.cursor + 1, until: now + 60000 };
    return { ...initial(), rev: next.rev, filters: s.filters, batches: s.batches + 1,
      seen: s.seen.concat(s.deck.filter((_, i) => s.picks[i] !== 'skip')),
      skipped: s.skipped.concat(s.deck.filter((_, i) => s.picks[i] === 'skip')) };
  }
  if (!n) {
    if (b.action === 'reset') return { ...next, skipped: [] };
    const ids = b.deck;
    if (b.action !== 'start' || !validFilters(b.filters) || !Array.isArray(ids) ||
        !ids.length || ids.length > b.filters.size || !ids.every(validId)) return null;
    const known = new Set([...s.seen, ...s.skipped, ...ids]);
    if (known.size !== s.seen.length + s.skipped.length + ids.length || known.size > 100000) return null;
    return { ...next, deck: ids, filters: b.filters };
  }
  if (b.action === 'undo' && s.picks.length) return { ...next, picks: s.picks.slice(0, -1) };
  if (b.action === 'pick' && choices.includes(b.choice) && s.picks.length < n)
    return { ...next, picks: [...s.picks, b.choice] };
  if (b.action === 'apply' && s.picks.length === n) return { ...next, applying: true, until: now + 60000 };
  return null;
}
module.exports = { initial, transition };
