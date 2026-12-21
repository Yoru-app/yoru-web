'use strict';
const { pipeline } = require('node:stream/promises');
const { Readable } = require('node:stream');
async function pipeResponse(up, res, counter) {
  const h = { 'Cache-Control': counter ? 'private, no-store' : 'public, max-age=3600' };
  for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) {
    const v = up.headers.get(k);
    if (v) h[k] = v;
  }
  if (up.headers.get('content-encoding')) delete h['content-length'];
  res.writeHead(up.status, h);
  if (!up.body) return res.end();
  const source = Readable.fromWeb(up.body);
  await pipeline(...(counter ? [source, counter, res] : [source, res]));
}
async function forward(url, headers, res, request, playlist, counter) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  res.once('close', abort);
  const connect = setTimeout(abort, 12000);
  let idle;
  try {
    const up = await request(url, {
      headers: { ...headers, 'Accept-Encoding': 'identity' },
      signal: controller.signal,
    });
    clearTimeout(connect);
    const refresh = () => {
      clearTimeout(idle);
      idle = setTimeout(abort, 45000);
    };
    refresh();
    if (
      up.ok &&
      (/\.m3u8(\?|$)/i.test(up.url || url.pathname) || /mpegurl/i.test(up.headers.get('content-type')))
    ) {
      const chunks = [];
      let size = 0;
      for await (const chunk of up.body) {
        if ((size += chunk.length) > 4 * 1024 * 1024) throw Error('Oversized playlist');
        chunks.push(chunk);
      }
      const text = Buffer.concat(chunks).toString();
      if (!text.trimStart().startsWith('#EXTM3U')) throw Error('Invalid playlist');
      return playlist(text, up.url || url.href);
    }
    counter.on('data', refresh);
    await pipeResponse(up, res, counter);
  } finally {
    clearTimeout(connect);
    clearTimeout(idle);
    res.off('close', abort);
    abort();
  }
}
module.exports = { forward, pipeResponse };
