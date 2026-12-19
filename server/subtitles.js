const { assToVtt } = require('../public/js/subtitle-format.mjs');

const MAX_BYTES = 2 * 1024 * 1024;
const issue = status => Object.assign(new Error('Subtitle provider unavailable'), { status });

async function readTrack(response) {
  if (!response.ok || !response.body) return '';
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_BYTES) return '';
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1251').decode(bytes); }
}

function toVtt(raw, signsOnly = false) {
  const text = raw.trim().replace(/\r\n?/g, '\n');
  if (/^\[events\]/im.test(text)) return assToVtt(text, signsOnly);
  if (signsOnly) return '';
  const normalized = text.replace(/^((?:\d+:)?\d\d:\d\d),(\d{3})\s+-->\s+((?:\d+:)?\d\d:\d\d),(\d{3})/gm, '$1.$2 --> $3.$4');
  if (!/^(?:\d+:)?\d\d:\d\d\.\d{3}\s+-->\s+(?:\d+:)?\d\d:\d\d\.\d{3}/m.test(normalized)) return '';
  return (normalized.startsWith('WEBVTT') ? '' : 'WEBVTT\n\n') + normalized + '\n';
}

async function animeTrack({ site, token, agent, eid, forced, translation, signal }) {
  const headers = { 'User-Agent': agent, Referer: site + '/' };
  function request(path) {
    const url = new URL(path, site);
    if (url.origin === new URL(site).origin && token) url.searchParams.set('access_token', token);
    return fetch(url, { headers, signal, redirect: 'error' });
  }
  async function api(path) {
    const r = await request('/api/' + path);
    if (!r.ok) throw issue(r.status);
    return (await r.json()).data;
  }
  const episode = await api('episodes/' + eid);
  if (+episode?.id !== eid) return '';
  const candidates = (episode.translations || []).filter(t =>
    Number(t.id) > 0 && t.isActive !== false && Number(t.isActive ?? 1) !== 0 &&
    (!t.typeLang || /^ru\b/i.test(t.typeLang)) &&
    (t.typeKind === 'sub' || /^sub/i.test(t.type) || (forced && +t.id === translation))
  ).sort((a,b) => (+b.id === translation) - (+a.id === translation));
  for (const t of candidates.slice(0, 4)) {
    if (signal.aborted) break;
    try {
      const embed = await api('translations/embed/' + Number(t.id));
      const path = forced ? embed?.subtitlesUrl : embed?.subtitlesVttUrl || embed?.subtitlesUrl;
      if (!path) continue;
      const url = new URL(path, site);
      if (url.origin !== new URL(site).origin && !(url.protocol === 'https:' &&
          /(^|\.)(anime365\.ru|anime-365\.ru|smotret-anime\.(org|app|ru|online))$/i.test(url.hostname))) continue;
      const track = toVtt(await readTrack(await request(url)), forced);
      if (track) return track;
    } catch { /* Another translation may have a separate track. */ }
  }
  return '';
}

const limits = new Map();
async function subtitles(req, res, url, { site, agent, token, send }) {
  const reply = (code, text = '') => send(res, code, text, 'text/vtt; charset=utf-8', { 'X-Content-Type-Options': 'nosniff' });
  const q = url.searchParams;
  const mode = q.get('mode'), forced = mode === 'forced';
  const eid = +q.get('eid'), mal = +q.get('mal'), translation = +q.get('tr');
  if (req.method !== 'GET' || req.headers['x-yoru'] !== '1') return reply(403);
  if (![eid, mal].every(n => Number.isSafeInteger(n) && n > 0) || !['full','forced'].includes(mode)) return reply(400);
  const now = Date.now();
  for (const [id, rec] of limits) if (rec.until <= now) limits.delete(id);
  const rec = limits.get(req.user.id) || { count: 0, until: now + 60000 };
  limits.set(req.user.id, rec);
  if (++rec.count > 12) return reply(429);
  try {
    const track = await animeTrack({ site, token, agent, eid, forced, translation, signal: AbortSignal.timeout(8500) });
    return reply(track ? 200 : 404, track);
  } catch (e) { return reply(e.status === 429 ? 429 : 502); }
}
module.exports = { subtitles, toVtt };
