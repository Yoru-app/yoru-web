'use strict';
// A device sends cumulative snapshots. Older or duplicate snapshots never add time.
const MIN_MS = 120000;
const devices = new Set(['Web', 'Desktop', 'TV', 'Mobile']);
const text = (value, n) => typeof value === 'string' ? value.trim().slice(0, n) : '';
const positive = value => Number.isSafeInteger(value) && value > 0;
function merge(box, rows, now = Date.now()) {
  const items = new Map(box.items.map(x => [x.id, x]));
  for (const x of rows.slice(0, 40)) {
    if (!x || typeof x.id !== 'string' || !/^[a-zA-Z0-9-]{12,64}$/.test(x.id) ||
        !positive(x.aid) || !positive(x.eid) || !devices.has(x.device) ||
        !positive(x.start) || !positive(x.end) || x.end < x.start || x.end > now + 60000 ||
        x.start <= Math.max(box.clear || 0, box.removed?.[x.aid] || 0) ||
        !Number.isFinite(x.ms) || Math.min(x.ms, x.end - x.start) < MIN_MS || !positive(x.seq)) continue;
    const prev = items.get(x.id);
    if (prev && (prev.seq >= x.seq || prev.start !== x.start || prev.eid !== x.eid ||
        prev.aid !== x.aid || prev.device !== x.device || prev.end > x.end || prev.ms > x.ms)) continue;
    items.set(x.id, {
      id:x.id, aid:x.aid, eid:x.eid, start:x.start, end:x.end, seq:x.seq,
      ms: Math.min(Math.round(x.ms), x.end - x.start), device:x.device,
      pct: Math.min(100, Math.max(0, Math.round(Number(x.pct) || 0))),
      title:text(x.title, 240), ep:text(x.ep, 90), voice:text(x.voice, 100),
      n: Number.isInteger(x.n) && x.n > 0 && x.n <= 10000 ? x.n : 0,
      aired:text(x.aired, 10), poster:text(x.poster, 500)
    });
  }
  box.items = [...items.values()].sort((a,b) => b.start - a.start).slice(0, 1500);
}
function forget(box, aids, all, at) {
  if (all) { box.clear = Math.max(box.clear || 0, at); box.removed = {}; }
  else {
    box.removed ||= {};
    for (const aid of aids) if (positive(aid)) box.removed[aid] = Math.max(box.removed[aid] || 0, at);
  }
  box.items = box.items.filter(x => x.start > Math.max(box.clear || 0, box.removed?.[x.aid] || 0));
}
module.exports = { merge, forget, MIN_MS };
