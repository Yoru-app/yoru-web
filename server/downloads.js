'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');

async function catalog(dir) {
  const entries = JSON.parse(await fs.readFile(path.join(dir, 'platforms.json'), 'utf8').then(s => s.replace(/^\uFEFF/, '')));
  if (!Array.isArray(entries)) throw new Error('Invalid platform list');
  const result = new Map();
  for (const item of entries) {
    if (!item || !['ready','soon'].includes(item.status)) continue;
    const { id, name, status, file, url, version } = item;
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) || typeof name !== 'string' || !name.trim()) continue;
    const info = { id, name, version: typeof version === 'string' ? version : '', status };
    if (status === 'ready') {
      if (url && !file && typeof url === 'string' && URL.canParse(url) && /^https?:\/\//i.test(url)) {
        info.url = new URL(url).href;
      } else if (!url && typeof file === 'string' && /^[\p{L}\d_][\p{L}\d_. ()+-]*\.(apk|aab|exe|msi|msix|dmg|pkg|zip|deb|rpm|appimage|ipa|tar\.gz)$/iu.test(file)) {
        const stat = await fs.lstat(path.join(dir, file)).catch(() => null);
        if (stat?.isFile() && stat.size) {
          info.file = file;
          info.bytes = stat.size;
        }
      }
      if (!info.file && !info.url) info.status = 'soon';
    }
    result.set(id, info);
  }
  return result;
}

module.exports = function downloads(dir, sendJson, redirect) {
  return async (req, res, pathname, enabled) => {
    const missing = () => sendJson(res, 404, { error: 'Загрузка недоступна' });
    if (!enabled || !['GET','HEAD'].includes(req.method)) return missing();
    const platforms = await catalog(dir).catch(e => e.code === 'ENOENT' ? new Map() : null);
    if (!platforms) return sendJson(res, 503, { error: 'Не удалось прочитать список платформ' });
    if (pathname === '/downloads') {
      return sendJson(res, 200, [...platforms.values()].map(({file, url, ...info}) => info));
    }
    const item = platforms.get(pathname.slice('/downloads/'.length));
    if (item?.status !== 'ready') return missing();
    if (item.url) return redirect(res, item.url);
    const handle = await fs.open(path.join(dir, item.file), 'r').catch(() => null);
    if (!handle) return missing();
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(item.file).replace(/\(/g,'%28').replace(/\)/g,'%29'),
      'Content-Length': item.bytes,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') { await handle.close(); return res.end(); }
    await pipeline(handle.createReadStream(), res).catch(() => res.destroy());
  };
};
