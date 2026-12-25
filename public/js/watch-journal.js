import { state, store } from './core.js';
const send = (...args) => fetch(...args);
let sending;
const MIN_MS = 120000;
const pending = () => store.get('pendingSessions', []);
export async function flushJournal() {
  if (!state.me || sending) return sending;
  const rows = pending().filter(x => x.ms >= MIN_MS);
  if (!rows.length) return;
  sending = send('/api/sync', {
    method: 'POST', keepalive: true,
    headers: { 'Content-Type': 'application/json', 'X-Yoru': '1' },
    body: JSON.stringify({ sessions: rows })
  }).then(async r => {
    if (!r.ok || !(await r.json()).journal) return;
    const rest = pending().filter(x => !rows.some(y => x.id === y.id && x.seq === y.seq));
    store.set('pendingSessions', rest);
    if (rest.length) setTimeout(flushJournal, 0);
  }).catch(() => {}).finally(() => { sending = null; });
  return sending;
}
export async function historyRows() {
  await flushJournal();
  const response = await send('/api/sync?journal=1', { cache: 'no-store' });
  if (!response.ok) throw new Error();
  const { sessions } = await response.json();
  if (!Array.isArray(sessions)) throw new Error();
  return sessions.filter(x => x.ms >= MIN_MS);
}

export function observePlayback(video, meta, voice) {
  if (!state.me) return () => {};
  let row, tick, timer;
  function snapshot() {
    if (tick == null) return;
    const now = performance.now();
    row.ms += Math.max(0, now - tick);
    tick = now;
    row.end = Date.now();
    if (row.ms < MIN_MS) return;
    row.seq++;
    if (video.duration > 0) row.pct = Math.round(video.currentTime * 100 / video.duration);
    store.set('pendingSessions', [row, ...pending().filter(x => x.id !== row.id)].slice(0, 40));
    flushJournal();
  }
  function stop() {
    snapshot();
    clearInterval(timer);
    tick = null;
  }
  function finish() { stop(); row = null; }
  function start() {
    if (video.paused || video.ended || video.seeking || tick != null) return;
    const start = Date.now();
    if (!row || start - row.end > 30 * 60000 || row.voice !== voice()) {
      row = { ...meta, device: 'Web', voice: voice(), start, ms: 0, seq: 0,
        id: Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('') };
    }
    tick = performance.now();
    snapshot();
    timer = setInterval(snapshot, 15000);
  }
  function resume() {
    if (video.readyState >= 3) start();
  }
  const events = { playing:start, seeked:resume, pause:stop, waiting:stop, seeking:stop, emptied:stop, ended:finish };
  for (const [k,v] of Object.entries(events)) video.addEventListener(k,v);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', resume);
  return () => {
    finish();
    window.removeEventListener('pagehide', stop);
    window.removeEventListener('pageshow', resume);
    for (const [k,v] of Object.entries(events)) video.removeEventListener(k,v);
  };
}
