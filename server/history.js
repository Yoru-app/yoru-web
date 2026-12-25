'use strict';
const account = require('./account');
const journal = require('./watch-journal.cjs');

// Each invocation owns a short-lived view inside the single SQLite worker.
let lastRead = 0;
module.exports = function history({ sql, rows, put }, { owner, op, arg, search = '', devices }) {
  const url = new URL('/' + search, 'http://local');
  const q = url.searchParams;
  const since = Number(q.get('since')) || 0;
  const write = ['save', 'merge', 'forget', 'prefsPut', 'journalPut'].includes(op);
  if (write) sql('INSERT OR IGNORE INTO owners(id) VALUES(?)').run(owner);
  if (op === 'journal')
    return Object.values(rows('watch_sessions', owner, "AND json_extract(data,'$.ms') >= ? ORDER BY json_extract(data,'$.start') DESC LIMIT 1500", [journal.MIN_MS]));
  let preferences = op === 'overview' || op === 'journalPut' ? undefined : rows('preferences', owner).prefs;
  const previousPrefs = JSON.stringify(preferences);
  const clock = sql('SELECT cursor FROM owners WHERE id=?').get(owner)?.cursor || 0;
  const now = Math.max(clock, Date.now());
  const stamp = Math.max(Date.now(), clock + 1, lastRead + 1);
  if (!write) lastRead = Math.max(lastRead, now);
  const conditions = [],
    args = [];
  if (op === 'get') {
    if (q.get('eid')) {
      conditions.push('id=?');
      args.push(q.get('eid'));
    }
    if (Number(q.get('aid'))) {
      conditions.push('aid=?');
      args.push(Number(q.get('aid')));
    }
  }
  if ((op === 'get' || op === 'view') && since) {
    conditions.push('at>?');
    args.push(since);
  }
  const deletions =
    op === 'forget' || (op === 'merge' && Array.isArray(arg?.history) && arg.history.some((h) => h?.del));
  if ((op === 'save' || op === 'merge') && !deletions) {
    const ids =
      op === 'save'
        ? Array.isArray(arg)
          ? arg.slice(0, 200).map((x) => x?.eid)
          : []
        : [
            ...Object.keys(arg?.progress || {}).slice(0, 2000),
            ...(Array.isArray(arg?.history) ? arg.history.slice(0, 200).map((h) => h?.eid) : []),
          ];
    conditions.push('id IN (SELECT value FROM json_each(?))');
    args.push(JSON.stringify(ids.map((id) => String(Number(id)))));
  }
  let filter = conditions.length ? 'AND ' + conditions.join(' AND ') : '';
  const limit = Math.max(1, Math.min(1500, Math.trunc(Number(q.get('limit')) || 500)));
  // A since cursor cannot split rows with the same timestamp.
  const incremental = op === 'get' && q.has('since') && !q.has('eid') && !q.has('aid');
  if (op === 'get' && !incremental) {
    filter += ' ORDER BY at DESC LIMIT ?';
    args.push(limit);
  }
  if (incremental) {
    conditions.push(
      'at<=COALESCE((SELECT at FROM watch_progress WHERE owner=? AND at>? ORDER BY at LIMIT 1 OFFSET ?),?)',
    );
    args.push(owner, since, limit - 1, Number.MAX_SAFE_INTEGER);
    filter = 'AND ' + conditions.join(' AND ');
  }
  const box = ['get', 'view', 'save', 'merge', 'forget'].includes(op)
    ? rows('watch_progress', owner, filter, args)
    : {};
  const before = write ? { ...box } : null;
  let journalBox, oldItems;
  function journalOf() {
    if (!journalBox) {
      oldItems = rows(
        'watch_sessions',
        owner,
        op === 'journalPut' ? 'AND id IN (SELECT value FROM json_each(?))' : '',
        op === 'journalPut' ? [JSON.stringify(arg.slice(0, 40).map((x) => x?.id))] : [],
      );
      journalBox = { ...rows('journal_meta', owner).meta, items: Object.values(oldItems) };
    }
    return journalBox;
  }
  const PROGRESS_MAX = 1500;
  const cleanStr = (v, n = 200) => (v == null ? '' : String(v).slice(0, n));
  // Завершённая серия для обзора: реальная длительность и просмотр >= 85%.
  const isCompleted = (t, d) => Number.isFinite(d) && d > 60 && Number.isFinite(t) && t >= d * 0.85;
  function recordedCompletion(entry) {
    if (!entry) return 0;
    if (Number.isFinite(entry.cm) && entry.cm > 0) return entry.cm;
    if (!isCompleted(entry.t, entry.d)) return 0;
    return [entry.cat, entry.at].find((at) => Number.isFinite(at) && at > 0) || 0;
  }
  // Перевод, с которым смотрели серию: id перевода Anime365 (свой у каждой серии) и автор+тип — по ним
  // на следующей серии выбирается та же озвучка. Пустые поля не затирают известные.
  const TR_KINDS = ['voice', 'sub', 'raw'];
  function trFields(x, prev = {}) {
    const tr = Number(x.tr) || 0,
      author = cleanStr(x.trAuthor, 200),
      kind = TR_KINDS.includes(x.trKind) ? x.trKind : '';
    if (!tr && !author)
      return prev.tr || prev.trAuthor
        ? { tr: prev.tr || 0, trAuthor: prev.trAuthor || '', trKind: prev.trKind || '', trLang: prev.trLang || '' }
        : {};
    return {
      tr,
      trAuthor: author || (tr === prev.tr ? prev.trAuthor || '' : ''),
      trKind: kind || (tr === prev.tr ? prev.trKind || '' : ''),
      trLang: cleanStr(x.trLang, 8),
    };
  }
  function putProgress(items) {
    const now = stamp;
    let n = 0;
    for (const x of Array.isArray(items) ? items.slice(0, 200) : []) {
      const eid = Number(x && x.eid);
      const t = Number(x.t),
        d = Number(x.d);
      if (!(eid > 0) || !Number.isFinite(t) || t < 0 || !Number.isFinite(d) || d < 0 || d > 6 * 3600) continue;
      const prev = box[eid] || {};
      const nextT = Math.round(Math.min(t, d || t) * 10) / 10,
        nextD = Math.round(d * 10) / 10;
      // at — серверный курсор для since, cat — время просмотра на устройстве (для
      // разрешения конфликтов, как в syncMerge). Принимаем запись, только если она
      // не старше уже сохранённой по своему eid: поздняя доставка старой серии и
      // запоздалый откат не перекрывают более свежую позицию.
      const hasCat = Number.isFinite(Number(x.cat)) && Number(x.cat) > 0;
      const cat = hasCat ? Math.min(Number(x.cat), now + 60e3) : now;
      const deleted = preferences?.forgotten;
      if (hasCat && cat <= Math.max(deleted?.['*'] || 0, deleted?.[x.aid || prev.aid] || 0)) continue;
      if (hasCat && cat < (prev.cat || prev.at || 0)) continue;
      // Первое завершение фиксируется один раз (cm) и не сдвигается рутинными
      // обновлениями метаданных/позиции; месячный обзор опирается на него.
      const cm = recordedCompletion(prev) || (isCompleted(nextT, nextD) ? cat : 0);
      box[eid] = {
        ...(prev.sid ? { sid: prev.sid } : {}),
        t: nextT,
        d: nextD,
        at: now,
        cat,
        ...(cm ? { cm } : {}),
        aid: Number(x.aid) || prev.aid || 0,
        n: Number(x.n) || prev.n || 0,
        ep: cleanStr(x.ep, 80) || prev.ep || '',
        ...trFields(x, prev),
        title: cleanStr(x.title) || prev.title || '',
        name: cleanStr(x.name) || prev.name || '',
        poster: cleanStr(x.poster, 400) || prev.poster || '',
      };
      if (
        hasCat &&
        prev.cat === cat &&
        Object.keys(box[eid]).every((key) => key === 'at' || box[eid][key] === prev[key])
      )
        box[eid] = prev;
      unforget(box[eid].aid, cat);
      n++;
    }
    return n;
  }
  function accountOverview() {
    // When old rows omit MAL, resolve it from another episode in the same series.
    const groups = sql(`WITH all_rows AS (
      SELECT id,aid,json_extract(data,'$.sid') sid,json_extract(data,'$.d') d,
             json_extract(data,'$.t') t,coalesce(nullif(json_extract(data,'$.cm'),0),
             nullif(json_extract(data,'$.cat'),0),at) completed
      FROM watch_progress WHERE owner=?
    ), linked AS (
      SELECT sid,aid,max(CAST(id AS INTEGER)) FROM all_rows WHERE aid>0 AND sid>0 GROUP BY sid
    )
    SELECT strftime('%Y-%m',completed/1000,'unixepoch') month,
           coalesce(nullif(a.aid,0),linked.aid,CASE WHEN a.sid>0 THEN 's'||a.sid END) title,
           count(*) episodes,sum(d) seconds
    FROM all_rows a LEFT JOIN linked ON a.sid=linked.sid
    WHERE d>60 AND t>=d*0.85 GROUP BY month,title`).all(owner);
    const months = account.monthRange(Date.now(), 12);
    const titles = new Set(),
      byMonth = new Map();
    let seconds = 0,
      episodes = 0;
    for (const g of groups) {
      if (g.title) titles.add(g.title);
      episodes += g.episodes;
      seconds += g.seconds;
      const agg = byMonth.get(g.month) || { seconds: 0, episodes: 0 };
      agg.episodes += g.episodes;
      agg.seconds += g.seconds;
      byMonth.set(g.month, agg);
    }
    const monthly = months.map((month) => ({
      month,
      minutes: Math.round((byMonth.get(month)?.seconds || 0) / 60),
      episodes: byMonth.get(month)?.episodes || 0,
    }));
    return { episodes, titles: titles.size, minutes: Math.round(seconds / 60), devices, monthly };
  }
  function forgetTitles(aids, all, { at: devAt = 0, before = Infinity } = {}) {
    const now = stamp;
    const p = preferences || (preferences = { trRank: {} });
    const f = p.forgotten || (p.forgotten = {});
    const info = p.forgottenInfo || (p.forgottenInfo = {}); // для Yoru TV: метки history[].del
    journal.forget(journalOf(), aids, all, Math.min(devAt || now, now));

    if (all)
      aids = [
        ...new Set(
          Object.values(box)
            .map((x) => x.aid)
            .filter(Boolean),
        ),
      ];
    let n = 0;
    for (const aid of aids) {
      let last = null;
      for (const [eid, x] of Object.entries(box)) {
        if (x.aid !== aid) continue;
        if (!last || (x.at || 0) > (last.x.at || 0)) last = { eid: +eid, x };
        // запись новее метки (смотрели уже после удаления) — оставляем
        if ((x.cat || x.at || 0) <= before) {
          delete box[eid];
          n++;
        }
      }
      f[aid] = now;
      info[aid] = {
        eid: last ? last.eid : (info[aid] && info[aid].eid) || 0,
        sid: (last && last.x.sid) || (info[aid] && info[aid].sid) || 0,
        at: devAt || now,
        st: now,
      };
    }
    if (all) {
      for (const [eid, x] of Object.entries(box))
        if (!x.aid && (x.cat || x.at || 0) <= before) {
          delete box[eid];
          n++;
        }
      f['*'] = now;
    }
    // старые отметки не нужны: все устройства давно синхронизировались
    for (const [k, at] of Object.entries(f))
      if (now - at > 90 * 86400e3) {
        delete f[k];
        delete info[k];
      }

    return n;
  }
  // Новый обычный просмотр тайтла снимает метку удаления (запись новее метки)
  function unforget(aid, at) {
    const p = preferences;
    if (!aid || !p || !p.forgotten || !p.forgotten[aid]) return;
    const info = (p.forgottenInfo || {})[aid];
    if (at <= Math.max(p.forgotten[aid], (info && info.at) || 0)) return;
    delete p.forgotten[aid];
    if (p.forgottenInfo) delete p.forgottenInfo[aid];
  }
  function forgottenSince(since) {
    const f = (preferences || {}).forgotten || {};
    return Object.fromEntries(Object.entries(f).filter(([, at]) => !since || at > since));
  }

  /* ---- /api/sync — формат Yoru TV поверх того же хранилища, что и /me/progress ----
   * GET  /api/sync?since=<ms> → { now, progress: { [eid]: { t, d, at, sid, mal, tr, st } }, history: [{ eid, sid, mal, n, ep, title, poster, tr, trKind, trLang, trAuthor, del?, at, st }] }
   * POST /api/sync { progress: { [eid]: { t, d, at, sid?, mal? } }, history: [{ eid, sid?, mal?, n?, ep?, title?, poster?, at }] } → { ok, now }
   * at — время устройства (по нему решаются конфликты), st — время сервера (по нему работает since). */
  function syncView(since) {
    const out = { progress: {}, history: [] };
    const latest = new Map(); // тайтл → самая свежая серия
    for (const [eid, x] of Object.entries(box)) {
      const st = x.at || 0;
      const at = x.cat || x.at || 0;
      const trOut =
        x.tr || x.trAuthor
          ? {
              ...(x.tr ? { tr: x.tr } : {}),
              ...(x.trAuthor ? { trAuthor: x.trAuthor } : {}),
              ...(x.trKind ? { trKind: x.trKind } : {}),
            }
          : {};
      if (x.d > 0 && (!since || st > since))
        out.progress[eid] = {
          t: Math.round(x.t),
          d: Math.round(x.d),
          at,
          st,
          ...(x.sid ? { sid: x.sid } : {}),
          ...(x.aid ? { mal: x.aid } : {}),
          ...trOut,
          ...(x.trLang ? { trLang: x.trLang } : {}),
        };
      const title = x.aid || (x.sid ? 's' + x.sid : 'e' + eid);
      const prev = latest.get(title);
      if (!prev || st > prev.st) latest.set(title, { eid: +eid, st, at, x });
    }
    for (const { eid, st, at, x } of latest.values()) {
      if (since && st <= since) continue;
      const h = { eid, at, st };
      if (x.sid) h.sid = x.sid;
      if (x.aid) h.mal = x.aid;
      if (x.n) h.n = x.n;
      if (x.ep) h.ep = x.ep;
      if (x.title || x.name) h.title = x.title || x.name;
      if (x.poster) h.poster = x.poster;
      if (x.tr) h.tr = x.tr;
      if (x.trAuthor) h.trAuthor = x.trAuthor;
      if (x.trKind) h.trKind = x.trKind;
      if (x.trLang) h.trLang = x.trLang;
      out.history.push(h);
    }
    // метки удаления из «Продолжить просмотр»
    const info = (preferences || {}).forgottenInfo || {};
    for (const [aid, inf] of Object.entries(info)) {
      if (!inf.eid || (since && inf.st <= since)) continue;
      out.history.push({
        eid: inf.eid,
        ...(inf.sid ? { sid: inf.sid } : {}),
        mal: +aid,
        del: true,
        at: inf.at,
        st: inf.st,
      });
    }
    out.history.sort((a, b) => b.at - a.at);
    if (out.history.length > 60) {
      // Leave the cursor before the first omitted group. Equal stamps are delivered together.
      if (since) {
        out.history.sort((a, b) => a.st - b.st);
        const cutoff = out.history[59].st;
        out.history = out.history.filter((x) => x.st <= cutoff);
        out.now = cutoff;
        out.history.sort((a, b) => b.at - a.at);
      } else out.history = out.history.slice(0, 60);
    }
    return out;
  }
  function syncMerge(body) {
    const now = stamp;
    const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    // тайтл убрали из «Продолжить» — старые записи с телевизора его не возвращают, новый просмотр — возвращает
    const isForgotten = (mal, at) => {
      const forgot = (preferences || {}).forgotten || {};
      return at <= Math.max(forgot['*'] || 0, (mal && forgot[mal]) || 0);
    };
    let n = 0;
    const inP = body && body.progress && typeof body.progress === 'object' ? body.progress : {};
    for (const [k, p] of Object.entries(inP).slice(0, 2000)) {
      const eid = num(k),
        t = num(p && p.t),
        d = num(p && p.d),
        at = num(p && p.at);
      if (!(eid > 0) || d <= 0 || d > 6 * 3600 || t < 0 || at <= 0) continue;
      if (isForgotten(num(p.mal) || (box[eid] && box[eid].aid), at)) continue;
      const old = box[eid];
      if (old && at <= (old.cat || old.at || 0)) continue; // на сервере запись новее
      const nextT = Math.round(Math.min(t, d) * 10) / 10,
        nextD = Math.round(d * 10) / 10;
      // Первое завершение (cm) не перезаписывается рутинной синхронизацией.
      const cm = recordedCompletion(old) || (isCompleted(nextT, nextD) ? Math.min(at, now) : 0);
      box[eid] = {
        ...(old || {}),
        t: nextT,
        d: nextD,
        at: now,
        cat: Math.min(at, now + 60e3),
        ...(cm ? { cm } : {}),
        ...(num(p.sid) ? { sid: num(p.sid) } : {}),
        ...(num(p.mal) ? { aid: num(p.mal) } : {}),
        ...trFields(p, old || {}),
      };
      unforget(box[eid].aid, at);
      n++;
    }
    const inH = body && Array.isArray(body.history) ? body.history.slice(0, 200) : [];
    for (const h of inH) {
      const eid = num(h && h.eid);
      if (!(eid > 0) || !num(h.at)) continue;
      // history[].del: true — тайтл убрали из «Продолжить просмотр» на телевизоре
      if (h.del === true) {
        let aid = num(h.mal) || (box[eid] && box[eid].aid) || 0;
        if (!aid && num(h.sid)) {
          const e = Object.values(box).find((x) => x.sid === num(h.sid) && x.aid);
          aid = e ? e.aid : 0;
        }
        const inf = aid && preferences && preferences.forgottenInfo && preferences.forgottenInfo[aid];
        if (aid && num(h.at) > ((inf && inf.at) || 0)) {
          forgetTitles([aid], false, { at: Math.min(num(h.at), now + 60e3), before: num(h.at) });
          n++;
        }
        continue;
      }
      if (box[eid] && num(h.at) < (box[eid].cat || 0)) continue;
      if (isForgotten(num(h.mal) || (box[eid] && box[eid].aid), num(h.at))) continue;
      const old = box[eid] || { t: 0, d: 0, at: now, cat: num(h.at) };
      const cm = recordedCompletion(old);
      box[eid] = {
        ...old,
        ...(cm ? { cm } : {}),
        ...(num(h.sid) ? { sid: num(h.sid) } : {}),
        ...(num(h.mal) ? { aid: num(h.mal) } : {}),
        ...(h.n != null && num(h.n) ? { n: num(h.n) } : {}),
        ...(h.ep ? { ep: cleanStr(h.ep, 80) } : {}),
        ...(h.title ? { title: cleanStr(h.title) } : {}),
        ...(h.poster ? { poster: cleanStr(h.poster, 400) } : {}),
        ...(h.tr || h.trAuthor ? trFields(h, old) : {}),
      };
      unforget(box[eid].aid, num(h.at));
      // история новее позиции — значит, тайтл открывали только что: поднимаем в «Продолжить»
      if (num(h.at) > (old.cat || 0)) {
        box[eid].at = now;
        box[eid].cat = Math.min(num(h.at), now + 60e3);
      }
      n++;
    }
    return now;
  }
  function prefsOf() {
    const p = preferences || {};
    return { trKind: p.trKind || 'auto', trKindAt: p.trKindAt || 0, trRank: p.trRank || {}, at: p.at || 0 };
  }
  function putPrefs(b) {
    const p = preferences || (preferences = { trRank: {} });
    const now = stamp;
    let changed = false;
    if (b.trKind && ['auto', 'voice', 'sub'].includes(b.trKind) && Number(b.trKindAt || now) > (p.trKindAt || 0)) {
      p.trKind = b.trKind;
      p.trKindAt = Math.min(Number(b.trKindAt) || now, now + 60e3);
      changed = true;
    }
    const rank = b.trRank && typeof b.trRank === 'object' ? b.trRank : {};
    for (const [k0, r] of Object.entries(rank).slice(0, 300)) {
      const k = cleanStr(k0, 120);
      if (!k || !r || k === '__proto__') continue;
      const at = Math.min(Number(r.at) || Number(r.last) || 0, now + 60e3);
      p.trRank ||= {};
      const old = p.trRank[k];
      if (old && at <= (old.at || 0)) continue;
      if (r.deleted) p.trRank[k] = { deleted: true, at };
      else
        p.trRank[k] = {
          author: cleanStr(r.author, 200),
          kind: TR_KINDS.includes(r.kind) ? r.kind : 'voice',
          count: Math.max(0, Math.min(1e5, Number(r.count) || 0)),
          last: Number(r.last) || 0,
          pinned: !!r.pinned,
          at,
        };
      changed = true;
    }
    if (changed) {
      p.at = now;
    }
    return prefsOf();
  }
  let result;
  switch (op) {
    case 'get': {
      const items = Object.entries(box)
        .map(([eid, v]) => ({ eid: +eid, ...v }))
        .sort((a, b) => b.at - a.at);
      const cursor = incremental && items.length >= limit ? items[0].at : now;
      return { items, forgotten: forgottenSince(since), now: cursor };
    }
    case 'view':
      return { now, ...syncView(since), prefs: prefsOf(), forgotten: forgottenSince(since) };
    case 'prefs':
      return prefsOf();
    case 'overview':
      return accountOverview();
    case 'journalPut':
      journal.merge(journalOf(), arg);
      result = { ok: true, journal: true };
      break;
    case 'save':
      result = { saved: putProgress(arg), now: stamp };
      break;
    case 'merge':
      if (arg?.prefs) putPrefs(arg.prefs);
      result = { ok: true, now: syncMerge(arg) };
      break;
    case 'forget':
      result = { removed: forgetTitles(arg.aids, arg.all), now: stamp };
      break;
    case 'prefsPut':
      result = putPrefs(arg);
      break;
    default:
      throw Error('Unknown history operation');
  }
  if (previousPrefs !== JSON.stringify(preferences)) put('preferences', owner, 'prefs', preferences);
  if (journalBox) {
    const { items, ...meta } = journalBox;
    put('journal_meta', owner, 'meta', meta);
    const next = Object.fromEntries(items.map((x) => [x.id, x]));
    for (const id of Object.keys(oldItems)) if (!next[id]) put('watch_sessions', owner, id, undefined);
    for (const x of items) if (oldItems[x.id] !== x) put('watch_sessions', owner, x.id, x);
    sql(
      "DELETE FROM watch_sessions WHERE owner=? AND id IN (SELECT id FROM watch_sessions WHERE owner=? ORDER BY json_extract(data,'$.start') DESC LIMIT -1 OFFSET 1500)",
    ).run(owner, owner);
  }
  for (const id of Object.keys(before)) if (!box[id]) put('watch_progress', owner, id, undefined);
  for (const [id, x] of Object.entries(box)) if (before[id] !== x) put('watch_progress', owner, id, x);
  if (op === 'save' || op === 'merge')
    sql(
      'DELETE FROM watch_progress WHERE owner=? AND id IN (SELECT id FROM watch_progress WHERE owner=? ORDER BY at DESC,id DESC LIMIT -1 OFFSET ?)',
    ).run(owner, owner, PROGRESS_MAX);
  if (
    op !== 'journalPut' &&
    (previousPrefs !== JSON.stringify(preferences) ||
      Object.keys(before).some((id) => !box[id]) ||
      Object.keys(box).some((id) => box[id] !== before[id]))
  )
    sql('UPDATE owners SET cursor=? WHERE id=?').run(stamp, owner);
  return result;
};
