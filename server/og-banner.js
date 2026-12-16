'use strict';
const fs = require('node:fs');
const path = require('node:path');
let sharp = null;
try { sharp = require('sharp'); } catch { /* The route can serve the static fallback. */ }

const W = 1200, H = 630;
const CHIP_TOP = 40, CHIP_HEIGHT = 59, CHIP_RADIUS = CHIP_HEIGHT / 2;
const STRIP_HEIGHT = 136;
const brand = fs.readFileSync(path.join(__dirname, '../public/logo.svg'), 'utf8')
  .replace('<svg ', '<svg data-role="brand" x="1067" y="33" width="87" height="87" ')
  .replaceAll('#f0bc68', '#E3BA76');
const kinds = { tv: 'ТВ', movie: 'Фильм', ova: 'OVA', ona: 'ONA', special: 'Спешл', tv_special: 'ТВ-спешл', music: 'Клип', pv: 'Проморолик', cm: 'Реклама' };
// Значения kinds — уже переведённые подписи. bannerFacts() может прислать как
// исходный kind ('tv'), так и готовую подпись ('ТВ'): обе оставляем читаемыми,
// а не превращаем подпись в прочерк.
const KIND_LABELS = new Set(Object.values(kinds));
const statuses = {
  ongoing: ['Выходит', '#E8B867'],
  released: ['Вышел', '#8bd5af'],
  anons: ['Анонс', '#aba9eb'],
};
const icons = {
  score: '<path d="m12 2.4 2.9 6.1 6.8.9-4.9 4.7 1.2 6.7-6-3.2-6 3.2 1.2-6.7-4.9-4.7 6.8-.9Z"/>',
  episodes: '<path d="M7 5h14M7 12h14M7 19h14M2.5 5h.2M2.5 12h.2M2.5 19h.2"/>',
  type: '<rect x="2.5" y="6.5" width="19" height="15" rx="2"/><path d="m8 2 4 4.5L16 2"/>',
};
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

function metadataChips(data) {
  const [status, color] = Object.hasOwn(statuses, data.status) ? statuses[data.status] : ['—', '#bcbfc7'];
  const kind = Object.hasOwn(kinds, data.kind) ? kinds[data.kind]
    : typeof data.kind === 'string' && KIND_LABELS.has(data.kind) ? data.kind
    : '—';
  const numbers = [data.aired, data.episodes].map(Number);
  const count = (n, fallback) => Number.isSafeInteger(n) && n > 0 ? Math.min(n, 999999) : fallback;
  const facts = [
    { key: 'score', value: Number(data.score) > 0 ? Number(data.score).toFixed(2) : '—', color: '#F0C275', size: 32, min: 157, iconLeft: 25, textLeft: 57 },
    { key: 'episodes', value: count(numbers[0], 0) + '/' + count(numbers[1], '?'), color: '#FFFFFF', size: 24, min: 165, iconLeft: 34, textLeft: 66 },
    { key: 'status', value: status, color, size: 24, min: 202, iconLeft: 29, textLeft: 57 },
    { key: 'type', value: kind, color: '#6BC063', size: 24, min: 144, iconLeft: 32, textLeft: 67 },
  ];
  let x = 33;
  return facts.map((fact) => {
    const w = Math.ceil(Math.max(fact.min, textWidth(fact.value, fact.size) + fact.textLeft + 16));
    const placed = { ...fact, x, w };
    x += w + 18;
    return placed;
  });
}

function chipShape({x, w}, extra = '') {
  return '<rect x="' + x + '" y="' + CHIP_TOP + '" width="' + w + '" height="' + CHIP_HEIGHT + '" rx="' + CHIP_RADIUS + '"' + extra + '/>';
}

function chipIcon({key, color, x, iconLeft}) {
  if (key === 'status') return '<circle cx="' + (x + iconLeft + 9.5) + '" cy="70.5" r="9.5" fill="' + color + '"/>';
  return '<svg x="' + (x + iconLeft) + '" y="57" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="' + color +
    '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">' + icons[key] + '</svg>';
}

function sampleRgb(source, x, y, channel) {
  const sx = Math.max(0, Math.min(W - 1.001, x));
  const sy = Math.max(0, Math.min(STRIP_HEIGHT - 1.001, y));
  const left = Math.floor(sx), top = Math.floor(sy);
  const dx = sx - left, dy = sy - top;
  const offset = (top * W + left) * 3 + channel;
  const below = offset + W * 3;
  return Math.round((1 - dy) * (source[offset] * (1 - dx) + source[offset + 3] * dx)
    + dy * (source[below] * (1 - dx) + source[below + 3] * dx));
}

async function refractArtwork(background, chips) {
  const bounds = { left: 0, top: 0, width: W, height: STRIP_HEIGHT };
  const source = await sharp(background).extract(bounds).blur(1.35).removeAlpha().raw().toBuffer();
  const glass = Buffer.from(source);
  for (const { x: left, w } of chips) {
    const right = left + w;
    for (let y = CHIP_TOP; y < CHIP_TOP + CHIP_HEIGHT; y++) {
      const dy = y + 0.5 - CHIP_TOP - CHIP_RADIUS;
      for (let x = left; x < right; x++) {
        const centre = Math.max(left + CHIP_RADIUS, Math.min(right - CHIP_RADIUS, x + 0.5));
        const dx = x + 0.5 - centre;
        const distance = Math.hypot(dx, dy);
        if (distance > CHIP_RADIUS || !distance) continue;

        // The middle magnifies slightly. The rounded bevel bends rays in the
        // opposite direction and samples the cover outside the chip.
        const bevel = Math.max(0, 1 - (CHIP_RADIUS - distance) / 22);
        const bend = 35 * Math.pow(bevel, 1.25) - 0.15 * distance;
        const dispersion = 1.4 * bevel * bevel;
        const nx = dx / distance, ny = dy / distance;
        const offset = (y * W + x) * 3;
        for (let channel = 0; channel < 3; channel++) {
          const ray = bend + (1 - channel) * dispersion;
          glass[offset + channel] = sampleRgb(source, x + nx * ray, y + ny * ray, channel);
        }
      }
    }
  }
  return sharp(glass, { raw: { width: W, height: STRIP_HEIGHT, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer();
}

function buildSvg(data, { fontFamily = 'Inter', hasArt = false, refractedStrip } = {}) {
  const title = data.title || data.name || 'Без названия';
  const subtitle = [data.name, data.english, data.japanese].find((candidate) => candidate && candidate !== title);
  const titleBottom = subtitle ? 540 : 575;
  const titleLines = wrap(title, 40, 1095, 2);
  const titleSvg = titleLines.map((line, index) =>
    '<text x="40" y="' + (titleBottom - (titleLines.length - 1 - index) * 47) + '" font-size="40" font-weight="700" fill="#FFF6E6">' + xml(line) + '</text>').join('');
  const altSvg = subtitle ? '<text x="45" y="584" font-size="20" font-weight="500" fill="#E7BF7A">' +
    xml(wrap(subtitle, 20, 940, 1)[0] || '') + '</text>' : '';
  const fonts = xml(fontFamily) + ", 'Noto Sans', 'DejaVu Sans', 'Segoe UI', sans-serif";
  const chips = metadataChips(data);
  const mask = refractedStrip ? '<clipPath id="glass-mask">' + chips.map((chip) => chipShape(chip)).join('') + '</clipPath>' : '';
  const refraction = refractedStrip ? '<g clip-path="url(#glass-mask)" opacity=".91"><image width="1200" height="' + STRIP_HEIGHT + '" xlink:href="data:image/png;base64,' +
    refractedStrip.toString('base64') + '"/></g>' : '';
  const glass = chips.map((chip) => chipShape(chip, ' fill="#ffffff" fill-opacity="0.1" stroke="url(#rim)"') +
    chipShape(chip, ' fill="url(#edge-light)"') +
    '<rect x="' + (chip.x + 7) + '" y="47" width="' + (chip.w - 14) + '" height="45" rx="22.5" fill="#100D0A" fill-opacity=".64"/>' +
    chipIcon(chip) +
    '<text x="' + (chip.x + chip.textLeft) + '" y="70" dy=".35em" font-size="' + chip.size + '" font-weight="700" fill="#FEFEFE" stroke="#101322" stroke-opacity=".46" stroke-width="1.4" paint-order="stroke">' +
    xml(chip.value) + '</text>').join('');

  return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+ W +'" height="'+ H +'">' +
    '<defs>' + mask +
    '<linearGradient id="sky" x2="1" y2="1"><stop stop-color="#34281A"/><stop offset="1" stop-color="#100E0D"/></linearGradient>' +
    '<linearGradient id="shade" x2="0" y2="1"><stop stop-color="#140F09" stop-opacity=".33"/><stop offset=".24" stop-color="#140F09" stop-opacity=".12"/><stop offset=".48" stop-color="#0b0813" stop-opacity="0"/><stop offset="1" stop-color="#0F0C09" stop-opacity=".70"/></linearGradient>' +
    '<radialGradient id="title-shade" cx=".04" cy=".98" r=".68" gradientTransform="translate(0 .31) scale(1 .68)"><stop stop-color="#100C08" stop-opacity=".86"/><stop offset="1" stop-color="#100C08" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="edge-light" x2="0" y2="1"><stop stop-color="#ffffff" stop-opacity=".14"/><stop offset=".17" stop-color="#ffffff" stop-opacity="0"/><stop offset=".75" stop-color="#091121" stop-opacity=".07"/><stop offset="1" stop-color="#08111f" stop-opacity=".26"/></linearGradient>' +
    '<linearGradient id="rim" x2=".78" y2="1"><stop stop-color="#ffe2a2" stop-opacity=".9"/><stop offset=".46" stop-color="#d69748" stop-opacity=".16"/><stop offset="1" stop-color="#ffdb96" stop-opacity=".48"/></linearGradient>' +
    '<filter id="brand-glow" x="-.25" y="-.25" width="1.5" height="1.5"><feGaussianBlur stdDeviation="10" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '</defs>' +
    (hasArt ? '' : '<rect width="1200" height="630" fill="url(#sky)"/>') +
    '<rect width="1200" height="630" fill="url(#shade)"/><rect width="1200" height="630" fill="url(#title-shade)"/>' +
    '<g fill="none" stroke="#E3BA76" stroke-opacity=".84"><rect x="14" y="14" width="1172" height="602" rx="26" stroke-width="2"/>' +
    '<path d="M37 22H560M640 22H1163M37 608H560M640 608H1163M22 40V590M1178 40V590"/>' +
    '<path fill="#E3BA76" d="M600 10q0 12 16 12-16 0-16 12 0-12-16-12 16 0 16-12M600 596q0 12 16 12-16 0-16 12 0-12-16-12 16 0 16-12"/></g>' +
    '<g font-family="' + fonts + '"><g data-role="facts">' + refraction + glass + '</g>' + titleSvg + altSvg + '</g>' +
    '<text x="1151" y="579" text-anchor="end" font-family="' + fonts + '" font-size="18" font-weight="700" letter-spacing="5" fill="#E3BA76">YORU</text>' +
    '<g filter="url(#brand-glow)">' + brand + '</g></svg>');
}

async function fitArtwork(art) {
  const { data: cover, info } = await sharp(art, { limitInputPixels: 40e6 })
    .rotate().resize(W, H, { fit: 'inside' })
    .flatten({ background: '#121625' }).toColourspace('srgb')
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
  let background, refractedStrip;
  if (art?.length) {
    try {
      background = await fitArtwork(art);
      refractedStrip = await refractArtwork(background, metadataChips(data));
    } catch { /* Keep the same layout for unavailable artwork. */ }
  }
  const overlay = buildSvg(data, { fontFamily, hasArt: Boolean(background), refractedStrip });
  const canvas = background ? sharp(background) : sharp({ create: { width: W, height: H, channels: 3, background: '#121625' } });
  return canvas.composite([{ input: overlay, left: 0, top: 0 }])
    .jpeg({ quality: 85, mozjpeg: true, chromaSubsampling: '4:4:4' }).toBuffer();
}

module.exports = { render, buildSvg, wrap, textWidth, W, H, available: Boolean(sharp) };
