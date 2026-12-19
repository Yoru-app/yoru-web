/* ASS/SSA → WebVTT: только текст и тайминги, без стилей и позиционирования */
export function assToVtt(ass, signsOnly = false) {
  const lines = String(ass).split(/\r?\n/);
  let fmt = null, inEvents = false;
  const cues = [];
  const t = (x) => {
    const m = String(x).trim().match(/(\d+):(\d\d):(\d\d)[.,](\d\d)/);
    return m ? `${m[1].padStart(2, '0')}:${m[2]}:${m[3]}.${m[4]}0` : null;
  };
  for (const line of lines) {
    if (/^\[events\]/i.test(line)) { inEvents = true; continue; }
    if (/^\[/.test(line)) { inEvents = false; continue; }
    if (!inEvents) continue;
    if (/^format:/i.test(line)) { fmt = line.slice(7).split(',').map((x) => x.trim().toLowerCase()); continue; }
    if (!/^dialogue:/i.test(line) || !fmt) continue;
    const parts = line.slice(9).split(',');
    const row = {};
    fmt.forEach((f, i) => { row[f] = i === fmt.length - 1 ? parts.slice(i).join(',') : parts[i]; });
    // Only explicit signs/forced styles. Dialogue in a normal style is never a forced track.
    if (signsOnly && !/(?:^|[^a-zа-яё])(?:signs?|forced|надписи?|надпись|форсированные)(?:$|[^a-zа-яё])/i.test(row.style || '')) continue;
    const start = t(row.start), end = t(row.end);
    if (!start || !end) continue;
    let text = String(row.text || '');
    if (/\\p[1-9]/.test(text)) continue;                    // векторная графика
    text = text.replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n').replace(/\\h/g, ' ').trim();
    if (!text) continue;
    text = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    cues.push({ start, end, text });
  }
  cues.sort((a, b) => a.start.localeCompare(b.start));
  return cues.length ? 'WEBVTT\n\n' + cues.map((c) => `${c.start} --> ${c.end}\n${c.text}`).join('\n\n') + '\n' : '';
}

