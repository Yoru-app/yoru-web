'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
module.exports = function assets({ ROOT, BUILD_ROOT, MIME, send, missingPage }) {
  let template;
  async function index() {
    const file = path.join(BUILD_ROOT, 'index.html');
    const { mtimeMs, size } = await fs.promises.stat(file);
    if (template?.mtimeMs !== mtimeMs || template.size !== size) {
      const value = fs.promises.readFile(file, 'utf8');
      template = { value, mtimeMs, size };
      value.catch(() => {
        if (template?.value === value) template = null;
      });
    }
    return template.value;
  }
  async function serve(req, res, url, status = 200) {
    let p = decodeURIComponent(url.pathname);
    if (p === '/') p = '/index.html';
    const root = p === '/index.html' || p === '/admin.html' || p.startsWith('/assets/') ? BUILD_ROOT : ROOT;
    const file = path.normalize(path.join(root, p));
    if (!file.startsWith(root + path.sep)) return send(res, 403, 'forbidden');
    const st = await fs.promises.stat(file).catch(() => null);
    if (!st?.isFile()) return status === 404 ? send(res, 404, 'not found') : missingPage(req, res);
    const tag = 'W/"' + st.size + '-' + st.mtimeMs + '"';
    const immutable = /^\/assets\/[^/]+-[\w-]{8}\.(js|css|png|svg|jpe?g|webp|woff2)$/.test(p);
    const headers = {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      ETag: tag,
      'Cache-Control': immutable
        ? 'public, max-age=31536000, immutable'
        : /\.(png|svg|jpe?g|webp|woff2)$/.test(p)
          ? 'public, max-age=3600'
          : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    };
    if (status === 200 && req.headers['if-none-match']?.split(/,\s*/).includes(tag)) {
      res.writeHead(304, headers);
      return res.end();
    }
    res.writeHead(status, headers);
    if (req.method === 'HEAD') return res.end();
    await pipeline(fs.createReadStream(file), res).catch(() => res.destroy());
  }
  return { index, serve };
};
