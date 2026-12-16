'use strict';
const fs = require('node:fs');
const path = require('node:path');
let sharp = null;
try { sharp = require('sharp'); } catch { /* The route can serve the static fallback. */ }

const W = 1200, H = 630;
const xml = (value) => String(value ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
  .replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]));

// Conservative widths for fontconfig fallbacks, including wide Cyrillic.
function textWidth(text, size) {
  let width = 0;
  for (const c of text) {
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Extended_Pictographic}]/u.test(c)) width += 1.06;
    else if (/[ЖМШЩЫЮжмшщыюMW@%]/u.test(c)) width += 0.96;
    else if (/[il.,:;!'|/()[\] ]/u.test(c)) width += 0.36;
    else if (/[0-9]/u.test(c)) width += 0.65;
    else width += 0.72;
  }
  return width * size;
}

function wrap(text, size, maxWidth, maxLines) {
  let remaining = Array.from(String(text || '').replace(/\s+/g, ' ').trim()).slice(0, 360);
  const lines = [];
  while (remaining.length && lines.length < maxLines) {
    if (textWidth(remaining.join(''), size) <= maxWidth) {
      lines.push(remaining.join(''));
      break;
    }
    const last = lines.length === maxLines - 1;
    let count = 1;
    while (count < remaining.length && textWidth(remaining.slice(0, count + 1).join('') + (last ? '…' : ''), size) <= maxWidth) count++;
    const wordEnd = remaining.lastIndexOf(' ', count);
    if (wordEnd >= count * 0.6) count = wordEnd;
    lines.push(remaining.slice(0, count).join('').trimEnd() + (last ? '…' : ''));
    remaining = remaining.slice(count + Number(remaining[count] === ' '));
  }
  return lines;
}

const frame = fs.readFileSync(path.join(__dirname, '../public/brand/frame-wide.svg'), 'utf8')
  .replace('<svg ', '<svg x="22" y="17" width="1156" height="596" ');

function buildSvg(data, { fontFamily = 'Inter', hasArt = false } = {}) {
  const title = data.title || data.name || 'Без названия';
  const subtitle = data.episode || [...new Set([data.name || data.english, data.japanese])]
    .filter(value => value && value !== title).join(' / ');
  const size = Math.max(43, Math.min(67, Math.floor(1000 / textWidth(title, 1))));
  const lines = wrap(title, size, 1000, 2);
  const caption = wrap(subtitle, 24, 960, 1)[0];
  const last = caption ? 416 : 432;
  const text = lines.map((line, index) =>
    `<text x="600" y="${last - (lines.length - 1 - index) * (size + 7)}" font-size="${size}" font-weight="700">${xml(line)}</text>`).join('')
    + (caption ? `<text x="600" y="463" fill="#e5e3e3" font-size="24" font-weight="500">${xml(caption)}</text>` : '');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <defs>
      <radialGradient id="edge"><stop offset=".6635" stop-opacity="0"/><stop offset="1" stop-opacity=".35"/></radialGradient>
      <radialGradient id="shade" cy=".65" r=".55" gradientTransform="translate(0 .39) scale(1 .4)">
        <stop stop-opacity=".48"/><stop offset="1" stop-opacity="0"/>
      </radialGradient>
      <filter id="shadow" x="-15%" y="-50%" width="130%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
    </defs>
    ${hasArt ? '' : '<rect width="1200" height="630" fill="#181411"/>'}
    <rect width="1200" height="630" fill="url(#edge)"/>
    ${frame}
    <rect width="1200" height="630" fill="url(#shade)"/>
    <g text-anchor="middle" font-family="${xml(fontFamily)}, Noto Sans, DejaVu Sans, sans-serif">
      <g transform="translate(0 3)" filter="url(#shadow)" opacity=".8">${text.replace('fill="#e5e3e3"', '')}</g>
      <g fill="#fff">${text}</g>
    </g>
  </svg>`);
}


async function fitArtwork(art) {
  const { data: cover, info } = await sharp(art, { limitInputPixels: 40e6 })
    .rotate().resize(W, H, { fit: 'inside' })
    .flatten({ background: '#121010' }).toColourspace('srgb')
    .png({ compressionLevel: 1 }).toBuffer({ resolveWithObject: true });
  if (info.width === W && info.height === H) return cover;

  const left = Math.floor((W - info.width) / 2);
  const top = Math.floor((H - info.height) / 2);
  // Extend the edge colours and soften them behind the intact artwork.
  const padding = await sharp(cover).extend({
    left, top, right: W - info.width - left, bottom: H - info.height - top,
    extendWith: 'copy',
  }).raw().toBuffer();
  return sharp(padding, { raw: { width: W, height: H, channels: 3 } }).blur(20)
    .composite([{ input: cover, left, top }]).png({ compressionLevel: 1 }).toBuffer();
}

async function render(data, art, { fontFamily = 'Inter' } = {}) {
  if (!sharp) return null;
  let background;
  if (art?.length) {
    try {
      background = await fitArtwork(art);
    } catch { /* Keep the same layout for unavailable artwork. */ }
  }
  const overlay = buildSvg(data, { fontFamily, hasArt: Boolean(background) });
  const canvas = background ? sharp(background) : sharp({ create: { width: W, height: H, channels: 3, background: '#121010' } });
  return canvas.composite([{ input: overlay, left: 0, top: 0 }])
    .jpeg({ quality: 85, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();
}

module.exports = { render, buildSvg, wrap, textWidth, W, H, available: Boolean(sharp) };
