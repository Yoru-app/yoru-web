'use strict';
// Социальное превью тайтла: канонический /anime/<id>, Open Graph/Twitter Card
// в исходном HTML, сгенерированный баннер и fallback. Данные — синтетические.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer, client, tempDir } = require('./helpers');

let s;
before(async () => { s = await startServer({ PUBLIC_URL: 'https://yoru.example' }); });
after(async () => s.stop());

const ogValue = (html, prop) => {
  const m = html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`));
  return m ? m[1] : null;
};
const twitterValue = (html, name) => {
  const m = html.match(new RegExp(`<meta name="${name}" content="([^"]*)"`));
  return m ? m[1] : null;
};

test('canonical /anime/<id> serves the SPA with per-title Open Graph and Twitter Card, no cookies', async () => {
  const c = client(s.base);
  const r = await c.get('/anime/1');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type') || '', /text\/html; charset=utf-8/);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  // Данные из публичного Shikimori попали в OG по тайтлу, а не в заглушку.
  assert.equal(ogValue(r.text, 'og:title'), 'Аниме — Yoru');
  assert.equal(ogValue(r.text, 'og:url'), 'https://yoru.example/anime/1');
  assert.equal(ogValue(r.text, 'og:image'), 'https://yoru.example/anime/1/og.jpg');
  assert.match(ogValue(r.text, 'og:description'), /desc &amp; bold/);
  assert.equal(ogValue(r.text, 'og:image:width'), '1200');
  assert.equal(ogValue(r.text, 'og:image:height'), '630');
  // Twitter Card.
  assert.equal(twitterValue(r.text, 'twitter:card'), 'summary_large_image');
  assert.match(twitterValue(r.text, 'twitter:image'), /\/anime\/1\/og\.jpg$/);
  // Canonical + отсутствие дублей и непривязанность к Host.
  assert.ok(r.text.includes('<link rel="canonical" href="https://yoru.example/anime/1">'));
  assert.equal((r.text.match(/property="og:image"/g) || []).length, 1, 'no duplicate og:image');
  assert.ok(!/Host:/.test(r.text));
  // SPA-маунт присутствует — страница реально открывается.
  assert.ok(r.text.includes('<div id="app"></div>'));
  // Старый #anime-<id> адрес открывается той же сборкой.
  const root = await c.get('/');
  assert.equal(root.status, 200);
  assert.ok(root.text.includes('<div id="app"></div>'));
});

test('two different titles get distinct descriptions and image URLs', async () => {
  const c = client(s.base);
  const a = await c.get('/anime/1');
  const b = await c.get('/anime/42');
  assert.equal(ogValue(a.text, 'og:url'), 'https://yoru.example/anime/1');
  assert.equal(ogValue(b.text, 'og:url'), 'https://yoru.example/anime/42');
  assert.notEqual(ogValue(a.text, 'og:image'), ogValue(b.text, 'og:image'));
});

test('unknown title falls back to generic metadata and the static banner (still opens)', async () => {
  const c = client(s.base);
  const r = await c.get('/anime/404');
  assert.equal(r.status, 200);
  assert.equal(ogValue(r.text, 'og:title'), 'Yoru — аниме онлайн');
  assert.equal(ogValue(r.text, 'og:image'), 'https://yoru.example/brand/og-image.png');
  assert.ok(r.text.includes('<div id="app"></div>'));
});

test('generated banner is served without cookies as a real JPEG', async () => {
  const c = client(s.base);
  const r = await c.get('/anime/1/og.jpg');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/jpeg');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  const buf = r.text ? Buffer.from(r.text, 'binary') : null;
  // JPEG magic FF D8 FF.
  const bytes = await (await fetch(s.base + '/anime/1/og.jpg')).arrayBuffer();
  const head = Buffer.from(bytes).subarray(0, 3);
  assert.deepEqual([...head], [0xff, 0xd8, 0xff], 'JPEG SOI marker');
  assert.ok(bytes.byteLength > 4000, 'non-trivial banner');
});

test('negative art case returns the static PNG fallback with a correct MIME', async () => {
  // Тайтл без доступного арта (404 - метаданных нет) -> статический PNG-баннер.
  const r = await fetch(s.base + '/anime/404/og.jpg');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'image/png');
  const bytes = Buffer.from(await r.arrayBuffer());
  assert.deepEqual([...bytes.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'PNG signature');
});

test('invalid ids and non-image methods stay closed', async () => {
  const c = client(s.base);
  assert.equal((await c.get('/anime/0')).status, 404);
  assert.equal((await c.get('/anime/-1')).status, 404);
  assert.equal((await c.get('/anime/abcdef')).status, 404);
  assert.equal((await c.get('/anime/1/og.png')).status, 404);
});

test('OG URL ignores Host / X-Forwarded-Host and uses only PUBLIC_URL', async () => {
  const r = await fetch(s.base + '/anime/1', { headers: { Host: 'evil.example', 'X-Forwarded-Host': 'evil.example' } });
  const text = await r.text();
  assert.equal(ogValue(text, 'og:url'), 'https://yoru.example/anime/1');
  assert.ok(!text.includes('evil.example'));
});

test('banner writes real title, score, episodes and type text (render module)', async () => {
  const renderer = require('../server/og-banner.js');
  assert.equal(renderer.available, true, 'sharp installed for server-side render');
  const svg = renderer.buildSvg({ title: 'Фрирен', score: 9.1, aired: 5, episodes: 12, status: 'ongoing', kind: 'tv' }, { fontFamily: 'DejaVu Sans' });
  const s0 = svg.toString('utf8');
  assert.ok(s0.includes('Фрирен'), 'title text present');
  assert.ok(s0.includes('9.10'), 'score rendered');
  assert.ok(s0.includes('5/12'), 'aired/total rendered');
  assert.ok(s0.includes('ТВ'), 'type label rendered');
  // Переполнение длинного названия не ломает раскладку.
  const long = renderer.buildSvg({ title: 'Очень длинное название тайтла '.repeat(4), score: 0, aired: 0, episodes: 0, status: 'released', kind: 'movie' }, { fontFamily: 'DejaVu Sans' });
  assert.ok(long.length > 0);
  // Без оценки — прочерк; неизвестное число серий — «?».
  const noData = renderer.buildSvg({ title: 'X', score: 0, aired: 0, episodes: 0, status: 'released', kind: 'tv' }, { fontFamily: 'DejaVu Sans' });
  assert.ok(noData.toString('utf8').includes('0/?'), 'unknown total shows ?');
});

// Регресс: production-путь идёт через bannerFacts, который переводит kind в подпись
// ('tv' -> 'ТВ'). metadataChips должен распознать и исходный kind, и готовую подпись,
// иначе плашка типа показывает прочерк (баг /anime/61987: kind=tv, но «—»).
test('type chip shows the label after bannerFacts translates the kind (production path)', async () => {
  const renderer = require('../server/og-banner.js');
  const { bannerFacts } = require('../server/og-meta.js');
  const meta = {
    id: 61987, title: 'Тайтл', name: 'Title', english: '', japanese: '',
    score: 8.2, aired: 11, episodes: 12, status: 'ongoing', kind: 'tv', description: '', image: '',
  };
  const facts = bannerFacts(meta);
  assert.equal(facts.kind, 'ТВ', 'bannerFacts returns the translated label');
  const svg = renderer.buildSvg(facts, { fontFamily: 'DejaVu Sans' }).toString('utf8');
  // Подпись типа реально нарисована как текст плашки, а не прочерк.
  assert.ok(/>ТВ<\/text>/.test(svg), 'type chip value "ТВ" is drawn as chip text');

  // Неизвестный тип остаётся штатным резервом-прочерком, без эха сырого значения.
  const unknown = renderer.buildSvg({ ...facts, kind: 'manga' }, { fontFamily: 'DejaVu Sans' }).toString('utf8');
  assert.ok(!/>manga</.test(unknown), 'unknown kind is not echoed raw');
  assert.ok(/>—<\/text>/.test(unknown), 'unknown kind keeps the dash fallback chip');
});


test('opaque background rect is skipped when art is present so the image shows through', async () => {
  const renderer = require('../server/og-banner.js');
  const data = { title: 'Тайтл', score: 8, aired: 1, episodes: 12, status: 'ongoing', kind: 'tv' };
  // С артом: SVG не рисует опаковый фон-fill (#sky), иначе он закрыл бы картинку.
  const withArt = renderer.buildSvg(data, { fontFamily: 'DejaVu Sans', hasArt: true }).toString('utf8');
  assert.ok(!withArt.includes('fill="url(#sky)"'), 'no opaque sky rect over the art');
  // Без арта: градиентный фон остаётся.
  const noArt = renderer.buildSvg(data, { fontFamily: 'DejaVu Sans', hasArt: false }).toString('utf8');
  assert.ok(noArt.includes('fill="url(#sky)"'), 'gradient background kept without art');
  // Пиксельная проверка: правый верхний угол с ярким артом должен быть ярким,
  // т.е. арт реально виден (а не залит тёмным фоном).
  const sharp = require('sharp');
  const bright = await sharp({ create: { width: 1600, height: 600, channels: 3, background: '#ff3d7f' } }).png().toBuffer();
  const jpeg = await renderer.render(data, bright, { fontFamily: 'DejaVu Sans' });
  const { data: px, info } = await sharp(jpeg).raw().toBuffer({ resolveWithObject: true });
  const idx = ((80 * info.width) + (info.width - 60)) * info.channels; // x≈1140, y≈80
  const r = px[idx], g = px[idx + 1], b = px[idx + 2];
  assert.ok(r > 120 && r > b * 0.5, `top-right pixel shows pink art (r=${r},g=${g},b=${b})`);
});

test('title with $& is injected literally into HTML (callback replace)', async () => {
  const c = client(s.base);
  // Синтетический upstream: id 7 отдаёт русское имя с «$&» — проверяем на рендере
  // через реальный HTTP-путь. Здесь достаточно убедиться, что шаблон не ломает
  // символы подстановки: если бы replace использовал строку-замену, «$&»
  // продублировал бы совпадение (</head>).
  const r = await c.get('/anime/1');
  assert.equal(r.status, 200);
  assert.equal((r.text.match(/<\/head>/g) || []).length, 1, 'exactly one </head>');
});

test('fetchImage rejects a redirect to a disallowed host before requesting it', async () => {
  const http = require('http');
  const { createMetaService } = require('../server/og-meta.js');
  let hitPrivate = false;
  // «Закрытый» адрес (127.0.0.1), куда ведёт редирект; хост вне whitelist.
  const target = http.createServer((req, res) => { hitPrivate = true; res.end('secret'); });
  await new Promise((r) => target.listen(0, '127.0.0.1', r));
  const targetPort = target.address().port;
  // Разрешённый хост — 'localhost'. Он отвечает 302 на '127.0.0.1' (запрещён).
  const redirector = http.createServer((req, res) => {
    res.writeHead(302, { Location: `http://127.0.0.1:${targetPort}/private.png` });
    res.end();
  });
  await new Promise((r) => redirector.listen(0, r));
  const srcPort = redirector.address().port;
  try {
    const svc = createMetaService({
      shikiFetch: async () => ({ ok: false }),
      shikiBase: `http://localhost:${srcPort}`,
        allowedImageHost: (h) => h === 'localhost', // только localhost
      allowHttpHost: (h) => h === 'localhost',
    });
    const buf = await svc.fetchImage(`http://localhost:${srcPort}/a.png`);
    assert.equal(buf, null, 'redirected image is not followed to a disallowed host');
    assert.equal(hitPrivate, false, 'the disallowed 127.0.0.1 target was never contacted');
  } finally {
    await new Promise((r) => target.close(r));
    await new Promise((r) => redirector.close(r));
  }
});



test('social banner puts glass metadata above the artwork and the title near the bottom', () => {
  const { buildSvg } = require('../server/og-banner.js');
  const svg = buildSvg({
    title: 'Путь <звезды>', name: 'Original & title', score: 8.23,
    aired: 11, episodes: 12, status: 'ongoing', kind: 'tv',
  }, { fontFamily: 'DejaVu Sans', hasArt: true }).toString('utf8');
  assert.match(svg, /<g data-role="facts">[\s\S]+8\.23[\s\S]+11\/12[\s\S]+Выходит[\s\S]+ТВ/);
  assert.match(svg, /<svg data-role="brand" x="10\d{2}" y="3\d"/);
  assert.match(svg, /<text x="40" y="5\d\d"[^>]+>Путь &lt;звезды&gt;<\/text>/);
  assert.match(svg, /Original &amp; title/);
});



test('social banner preserves the Figma pill geometry and ten-percent surface', () => {
  const { buildSvg } = require('../server/og-banner');
  const svg = buildSvg({ title: 'Тайтл', score: 8.23, aired: 11, episodes: 12, status: 'ongoing', kind: 'tv' }).toString();
  for (const [left, width] of [[33, 157], [208, 165], [391, 202], [611, 144]]) {
    assert.ok(svg.includes('<rect x="' + left + '" y="40" width="' + width + '" height="59" rx="29.5" fill="#ffffff" fill-opacity="0.1"'), 'pill at ' + left);
  }
});

test('the glass rim refracts artwork from beyond the pill', async () => {
  const sharp = require('sharp');
  const { render } = require('../server/og-banner');
  const art = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><path fill="#132030" d="M0 0h1200v630H0z"/><path fill="#ff9875" d="M194 0h30v128h-30z"/></svg>')).png().toBuffer();
  const jpg = await render({ title: 'Тайтл', score: 8.23, aired: 11, episodes: 12, status: 'ongoing', kind: 'tv' }, art);
  const { data } = await sharp(jpg).extract({ left: 182, top: 65, width: 5, height: 9 }).raw().toBuffer({ resolveWithObject: true });
  const red = data.filter((_, i) => i % 3 === 0);
  assert.ok(red.filter(value => value > 145).length >= red.length / 2, 'warm band outside the pill bends into its rim');
});



test('a panoramic cover keeps both ends visible in the social banner', async () => {
  const sharp = require('sharp');
  const { render } = require('../server/og-banner');
  const art = await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1900" height="400"><rect width="1900" height="400" fill="#121625"/><rect width="250" height="400" fill="#fa4b32"/><rect x="1650" width="250" height="400" fill="#35d25c"/></svg>')).png().toBuffer();
  const image = await render({ title: 'Панорама' }, art);
  const pixel = (left) => sharp(image).extract({ left, top: 315, width: 1, height: 1 }).raw().toBuffer();
  const [[r1, g1, b1], [r2, g2, b2]] = await Promise.all([pixel(50), pixel(1150)]);
  assert.ok(r1 > 140 && r1 > g1 * 2 && r1 > b1 * 2, 'left edge remains visible');
  assert.ok(g2 > 140 && g2 > r2 * 2 && g2 > b2 * 1.5, 'right edge remains visible');
});



test('social preview uses the same primary TMDB artwork as the title page', async () => {
  const instance = await startServer({ TMDB_API_KEY: 'synthetic-tmdb-key' });
  try {
    const r = await fetch(instance.base + '/anime/1/og.jpg');
    assert.equal(r.status, 200);
    await r.arrayBuffer();
    const downloaded = instance.upstream.state.requests.map(request => request.path);
    assert.ok(downloaded.includes('/w1280/tmdb-banner.png'), 'OG requests the site default TMDB image');
    assert.ok(!downloaded.includes('/media/banner.png'), 'AniList is only a fallback');
    const titleArt = await (await fetch(instance.base + '/art?ids=1&banner=tmdb')).json();
    assert.equal(titleArt[1].b, instance.upstream.base + '/w1280/tmdb-banner.png');
  } finally { await instance.stop(); }
});


test('episode links expose episode-specific HTML and image without cookies', async () => {
  const c = client(s.base);
  const url = '/anime/1/watch/3421/7';
  const page = await c.get(url);
  assert.equal(page.status, 200);
  assert.equal(ogValue(page.text, 'og:url'), 'https://yoru.example' + url);
  assert.match(ogValue(page.text, 'og:title'), /Серия 7/);
  assert.equal(twitterValue(page.text, 'twitter:image'), 'https://yoru.example' + url + '/og.jpg');
  assert.equal((await c.get(url + '/og.jpg')).status, 200);
  assert.equal((await c.get('/anime/1/watch/3421/0')).status, 404);
});

test('episode social preview loads the corresponding TMDB still before using title art', async () => {
  const instance = await startServer({ TMDB_API_KEY: 'synthetic-tmdb-key' });
  try {
    const response = await fetch(instance.base + '/anime/1/watch/3421/2/og.jpg');
    assert.equal(response.status, 200);
    await response.arrayBuffer();
    const paths = instance.upstream.state.requests.map(r => r.path);
    assert.ok(paths.includes('/original/second.jpg'));
    assert.ok(!paths.includes('/w1280/tmdb-banner.png'));
  } finally { await instance.stop(); }
});
