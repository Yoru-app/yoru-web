import { bottomSheet } from './bottom-sheet.js';
// Плеер Yoru: свои контролы поверх <video>, HLS, субтитры, каналы CDN.
import { $$, esc, store, fmtTime, absUrl } from './core.js';
import { translationLabel } from './translation-names.js';
import { cancelSurfaceMotion, surfaceMotion } from './interface-motion.js';

export const KIND = { voice: 'Озвучка', sub: 'Субтитры', raw: 'Оригинал' };
export const LANG = { ru: 'рус', en: 'англ', ja: 'яп', uk: 'укр' };
export const kindOf = (tr) => (tr.typeKind === 'voice' || tr.typeKind === 'sub' || tr.typeKind === 'raw') ? tr.typeKind : (String(tr.type || '').startsWith('voice') ? 'voice' : String(tr.type || '').startsWith('sub') ? 'sub' : 'raw');
export const trMeta = (t) => [LANG[t.typeLang] || t.typeLang, t.height ? t.height + 'p' : ''].filter(Boolean).join(', ');

const IC = {
  play: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#play"/></svg>',
  pause: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#pause"/></svg>',
  back: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#seek-ccw"/></svg>',
  fwd: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#seek-cw"/></svg>',
  next: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#skip-forward"/></svg>',
  vol: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#volume-2"/></svg>',
  volLow: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#volume-1"/></svg>',
  mute: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#volume-x"/></svg>',
  cc: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#subtitles"/></svg>',
  voice: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#mic"/></svg>',
  gear: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#settings"/></svg>',
  pip: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#picture-in-picture"/></svg>',
  fs: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#fullscreen"/></svg>',
  fsExit: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#shrink"/></svg>',
  check: '<svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#check"/></svg>',
};

/*
 * Плеер: свои контролы поверх <video>.
 * h — связь со страницей: groups(), cur(), pickTr(tr), next/prev, onProgress, onEnded, fallbackMp4(height)
 */
// Каналы CDN: разные хосты в stream[].urls. Название угадываем по адресу.
const hostOf = (u) => { try { return new URL(u).host; } catch { return ''; } };
export function cdnLabel(host) {
  if (/cloudflare|(^|[.-])cf\d*[.-]/i.test(host)) return 'CDN Cloudflare';
  if (/bunny|b-cdn/i.test(host)) return 'CDN Bunny';
  if (/\.(ru|su|xn--p1ai)$/i.test(host)) return 'РФ';
  return host;
}
export const preferredHost = () => store.get('cdnHost', '');

// Скорость канала: качаем кусок видео (или первый сегмент HLS) через локальный прокси.
export async function measure(url, limitBytes = 2_000_000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    let target = '/fwd?u=' + encodeURIComponent(url);
    if (/\.m3u8(\?|$)/i.test(url)) {
      for (let depth = 0; depth < 2; depth++) {
        const text = await (await fetch(target, { signal: ctl.signal })).text();
        const line = text.split(/\r?\n/).map((x) => x.trim()).find((x) => x && !x.startsWith('#'));
        if (!line) throw new Error('пустой плейлист');
        target = line;
        const inner = decodeURIComponent((line.match(/[?&]u=([^&]+)/) || [])[1] || '');
        if (!/\.m3u8(\?|$)/i.test(inner)) break;
      }
    }
    const t0 = performance.now();
    const r = await fetch(target, { headers: { Range: `bytes=0-${limitBytes - 1}` }, signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const reader = r.body.getReader();
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes >= limitBytes) { ctl.abort(); break; }
    }
    const sec = (performance.now() - t0) / 1000;
    return { mbps: bytes * 8 / sec / 1e6, bytes, sec };
  } catch (e) {
    return { error: e.name === 'AbortError' ? 'нет ответа' : e.message };
  } finally { clearTimeout(timer); }
}

export function makePlayer(root, h) {
  const P = () => ({ vol: 1, muted: false, rate: 1, subs: true, subSize: 1, ...store.get('player', {}) });
  const setP = (patch) => store.set('player', { ...P(), ...patch });
  const isTouch = matchMedia('(hover: none)').matches;

  let uid = 0;
  const makeShell = () => {
    const fsId = `vpFs-${++uid}-${Date.now().toString(36)}`;
    const shell = document.createElement('div');
    shell.className = 'vp';
    shell.tabIndex = 0;
    shell.dataset.fsId = fsId;
    shell.innerHTML = `
    <video playsinline preload="metadata"></video>
    <div class="vp-hit"></div>
    <div class="vp-subs" aria-hidden="true"></div>
    <div class="vp-ripple l"><span>-10 с</span></div><div class="vp-ripple r"><span>+10 с</span></div>
    <button class="vp-big" type="button" aria-label="Смотреть"><svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#play"/></svg></button>
    <div class="vp-spin" hidden><span class="spin"></span></div>
    <div class="vp-flash" role="status"></div>
    <div class="vp-top"><div class="vp-t1"></div><div class="vp-t2"></div></div>
    <div class="vp-logo" aria-hidden="true"><img alt=""><div class="vp-logo-sub"></div></div>
    <div class="vp-up" hidden></div>
    <div class="vp-ctrl">
      <div class="vp-bar" role="slider" aria-label="Перемотка" tabindex="-1">
        <div class="vp-track"><div class="vp-buf"></div><div class="vp-played"></div></div>
        <div class="vp-thumb"></div><div class="vp-tip"><div class="vp-prev"><video muted playsinline preload="none" disablepictureinpicture tabindex="-1"></video></div><span>0:00</span></div>
      </div>
      <div class="vp-row">
        <div class="vp-transport">
          <button class="vp-b" data-a="back" type="button" aria-label="Назад на 10 секунд (J)">${IC.back}</button>
          <button class="vp-b vp-play" data-a="play" type="button" aria-label="Воспроизведение (пробел)">${IC.play}</button>
          <button class="vp-b" data-a="fwd" type="button" aria-label="Вперёд на 10 секунд (L)">${IC.fwd}</button>
          <button class="vp-b" ${h.layout?.singleFilm ? 'hidden' : ''} data-a="next" type="button" aria-label="Следующая серия (Shift+N)">${IC.next}</button>
        </div>
        <div class="vp-vol"><button class="vp-b" data-a="mute" type="button" aria-label="Звук (M)">${IC.vol}</button>
          <input class="vp-volr" type="range" min="0" max="1" step="0.02" aria-label="Громкость" aria-controls="${fsId}-video"></div>
        <span class="vp-time">0:00 / 0:00</span>
        <span class="vp-sp"></span>
        <div class="vp-util">
          <button class="vp-pill" data-menu="tr" type="button" aria-label="Озвучка">${IC.voice}<span class="vp-tr-name">Озвучка</span></button>
          <button class="vp-pill vp-q" data-menu="q" type="button" aria-label="Качество"><span>Авто</span></button>
          <button class="vp-b" data-a="cc" data-menu="sub" type="button" aria-haspopup="menu" aria-label="Субтитры (C)" aria-pressed="false">${IC.cc}</button>
          <button class="vp-b" data-menu="set" type="button" aria-label="Настройки плеера">${IC.gear}</button>
          <button class="vp-b vp-hide-s" data-a="pip" type="button" aria-label="Картинка в картинке">${IC.pip}</button>
          ${h.layout && !h.layout.singleFilm ? `<button class="vp-b vp-layout-control" data-a="episodes" type="button" aria-label="Список серий" aria-controls="watchEpisodes" aria-expanded="false"><svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#list"/></svg></button>` : ''}
          ${h.layout ? `<button class="vp-b vp-layout-control vp-wide-control" data-a="wide" type="button" aria-label="Широкий режим" aria-pressed="false"><svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#rectangle-horizontal"/></svg></button>` : ''}
          <button class="vp-b" data-a="fs" type="button" aria-label="Полный экран (F)" aria-pressed="false">${IC.fs}</button>
        </div>
      </div>
    </div>
    <div class="vp-menu" hidden role="menu"></div>
    <div class="vp-msg" hidden></div>`;
    const video = shell.querySelector('video');
    video.id = `${fsId}-video`;
    return shell;
  };
  const shell = makeShell();
  root.replaceChildren(shell);
  const q = (s) => shell.querySelector(s);
  const v = q('video'), bar = q('.vp-bar'), played = q('.vp-played'), buf = q('.vp-buf'), thumb = q('.vp-thumb'), tip = q('.vp-tip');
  const subsEl = q('.vp-subs'), menu = q('.vp-menu'), msgEl = q('.vp-msg'), flashEl = q('.vp-flash');
  const btn = (a) => q(`[data-a="${a}"]`);
  function syncLayout() {
    if (!h.layout) return;
    const wide = h.layout.isWide();
    btn('wide').setAttribute('aria-pressed', String(wide));
    btn('wide').querySelector('use').setAttribute('href', wide ? '/yoru-icons.svg#panel-right' : '/yoru-icons.svg#rectangle-horizontal');
    btn('wide').setAttribute('aria-label', wide ? 'Свернуть док' : 'Развернуть док');
    btn('wide').title = wide ? 'Свернуть док' : 'Развернуть док';
    syncEpisodesBtn();
  }
  let hls = null, streams = [], stream = null, cand = [], candIdx = 0, subBlob = null, hasSubs = false;
  const speeds = {};
  let idleT = 0, flashT = 0, upT = 0, menuKind = null, scrub = false, lastTap = { t: 0, side: '' }, dead = false, loadSeq = 0;

  // На iOS Safari (и части WebKit) HTMLMediaElement.volume только для чтения: присваивание молча игнорируется,
  // loudness управляется только кнопками устройства. Проверяем это один раз, чтобы не обещать софт-громкость.
  const volumeWritable = (() => {
    const before = v.volume;
    try { v.volume = before > 0.5 ? 0.4 : 0.9; } catch { /* readonly */ }
    const ok = Math.abs(v.volume - (before > 0.5 ? 0.4 : 0.9)) < 0.02;
    try { v.volume = before; } catch { /* ignore */ }
    return ok;
  })();
  // начальное состояние из настроек
  const p0 = P();
  if (volumeWritable) v.volume = p0.vol;
  v.muted = p0.muted;
  q('.vp-volr').value = volumeWritable ? (p0.muted ? 0 : p0.vol) : (p0.muted ? 0 : 1);
  shell.style.setProperty('--sub-scale', p0.subSize);
  shell.classList.toggle('vp-no-vol', !volumeWritable);
  if (!document.pictureInPictureEnabled) btn('pip').remove();

  const flash = (text) => {
    flashEl.textContent = text; flashEl.classList.add('on');
    clearTimeout(flashT); flashT = setTimeout(() => flashEl.classList.remove('on'), 900);
  };
  const setTitle = (t1, t2) => { q('.vp-t1').textContent = t1; q('.vp-t2').textContent = t2; q('.vp-logo-sub').textContent = t2; };
  // Логотип названия по центру вместо текстового заголовка (как на AniScroll). Не загрузился — остаётся текст.
  const setLogo = (url, alt) => {
    const img = q('.vp-logo img');
    if (!url) { shell.classList.remove('has-logo'); return; }
    img.onload = () => { if (img.naturalWidth > 0) shell.classList.add('has-logo'); };
    img.onerror = () => shell.classList.remove('has-logo');
    img.alt = alt || '';
    img.src = url;
  };

  /* --- видимость контролов --- */
  let seekTimer;
  const endKeySeek = () => {
    clearTimeout(seekTimer);
    shell.classList.remove('key-seek');
  };
  const wake = () => {
    endKeySeek();
    shell.classList.remove('idle');
    clearTimeout(idleT);
    idleT = setTimeout(() => {
      const f = document.activeElement;
      if (!v.paused && !menuKind && !scrub && !(f && f.closest && f.closest('.vp-ctrl') && f.matches(':focus-visible'))) shell.classList.add('idle');
    }, 2600);
  };
  let mouseX, mouseY;
  shell.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || (mouseX === e.clientX && mouseY === e.clientY)) return;
    mouseX = e.clientX;
    mouseY = e.clientY;
    wake();
  });
  shell.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !v.paused && !menuKind && !shell.classList.contains('key-seek')) shell.classList.add('idle'); });
  shell.addEventListener('focusin', wake);

  /* --- воспроизведение --- */
  const toggle = () => { if (v.paused || v.ended) v.play().catch(() => {}); else v.pause(); };
  const seekBy = (d) => {
    if (!isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration - 0.3, v.currentTime + d));
  };
  function keySeek(delta, fraction) {
    if (!isFinite(v.duration)) return true;
    if (fraction != null) v.currentTime = v.duration * fraction;
    else seekBy(delta);
    drawTime();
    flash(fraction != null ? fmtTime(v.currentTime) : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} с`);
    clearTimeout(seekTimer);
    clearTimeout(idleT);
    // Панель остаётся скрытой весь цикл. Временно показываем только шкалу.
    shell.classList.add('idle', 'key-seek');
    seekTimer = setTimeout(() => {
      if (v.paused || menuKind || scrub) wake();
      else endKeySeek();
    }, 1200);
    return true;
  }
  const setVol = (x) => {
    if (!volumeWritable) { flash('Громкость — кнопками устройства'); return false; }
    x = Math.max(0, Math.min(1, x));
    v.volume = x; v.muted = x === 0;
    setP({ vol: x || P().vol, muted: x === 0 });
    return true;
  };
  // Свайп по видео меняет «условную» громкость: на устройствах с софт-громкостью это реальный volume,
  // на iOS — подсказка о кнопках, потому что WebKit не даёт менять громкость из JS.
  const drawVol = () => {
    const m = btn('mute');
    m.innerHTML = v.muted || v.volume === 0 ? IC.mute : v.volume < 0.5 ? IC.volLow : IC.vol;
    if (volumeWritable) {
      q('.vp-volr').value = v.muted ? 0 : v.volume;
      q('.vp-volr').style.setProperty('--p', (v.muted ? 0 : v.volume) * 100 + '%');
    }
  };
  const drawPlay = () => {
    endKeySeek();
    const playing = !v.paused && !v.ended;
    shell.classList.toggle('playing', playing);
    btn('play').innerHTML = playing ? IC.pause : IC.play;
    btn('play').setAttribute('aria-label', playing ? 'Пауза (пробел)' : 'Смотреть (пробел)');
    if (!playing) shell.classList.remove('idle'); else wake();
  };
  const drawTime = () => {
    const d = v.duration, t = scrub ? scrub.t : v.currentTime;
    const pct = isFinite(d) && d ? t / d * 100 : 0;
    played.style.width = pct + '%'; thumb.style.left = pct + '%';
    let b = 0;
    for (let i = 0; i < v.buffered.length; i++) if (v.buffered.start(i) <= v.currentTime + 1) b = v.buffered.end(i);
    buf.style.width = (isFinite(d) && d ? b / d * 100 : 0) + '%';
    q('.vp-time').textContent = `${fmtTime(t)} / ${isFinite(d) ? fmtTime(d) : '0:00'}`;
    bar.setAttribute('aria-valuenow', Math.round(t));
  };

  v.addEventListener('play', drawPlay);
  v.addEventListener('pause', drawPlay);
  v.addEventListener('ended', () => { drawPlay(); h.onEnded && h.onEnded(); });
  v.addEventListener('timeupdate', () => { drawTime(); h.onProgress && h.onProgress(v.currentTime, v.duration); });
  v.addEventListener('progress', drawTime);
  v.addEventListener('durationchange', drawTime);
  v.addEventListener('volumechange', drawVol);
  v.addEventListener('waiting', () => { q('.vp-spin').hidden = false; });
  ['playing', 'canplay', 'seeked', 'pause'].forEach((ev) => v.addEventListener(ev, () => { q('.vp-spin').hidden = true; }));
  v.addEventListener('loadedmetadata', () => { v.playbackRate = P().rate; });
  v.addEventListener('ratechange', () => setP({ rate: v.playbackRate }));
  v.addEventListener('error', () => { if (v.error && v.getAttribute('src')) failover('Браузер не смог открыть поток.'); });

  /* --- перемотка мышью и пальцем --- */
  const posToTime = (x) => {
    const r = bar.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (x - r.left) / r.width));
    return { f, t: f * (v.duration || 0) };
  };
  bar.addEventListener('pointermove', (e) => {
    if (!isFinite(v.duration)) return;
    const { f, t } = posToTime(e.clientX);
    tipTime.textContent = fmtTime(t);
    // подсказка не вылезает за края плеера
    const w = bar.clientWidth, half = (tip.offsetWidth || 0) / 2;
    tip.style.left = Math.max(half - 6, Math.min(w - half + 6, f * w)) + 'px';
    previewAt(t);
    if (scrub) { scrub = { t }; drawTime(); }
  });

  /* --- миниатюры при перемотке: второй, невидимый плеер на самом лёгком качестве ---
   * Только когда видео идёт напрямую с CDN: через сервер миниатюры тратили бы трафик VPS. */
  const tipTime = tip.querySelector('span');
  const pv = { v: q('.vp-prev video'), hls: null, src: '', want: null, busy: false, failed: '' };
  const previewEnabled = () => store.get('scrubPreview', true);
  function previewSource() {
    const c = cand[candIdx];
    if (!c || !c.direct || c.mp4 || !streams.length) return null;
    const low = streams.slice().sort((a, b) => a.height - b.height)[0];
    const host = hostOf(c.url);
    const u = (low.urls || []).find((x) => hostOf(x) === host) || c.url;
    return absUrl(u);
  }
  function previewReset() {
    if (pv.hls) { try { pv.hls.destroy(); } catch { /* ignore */ } pv.hls = null; }
    if (pv.src) { pv.v.removeAttribute('src'); try { pv.v.load(); } catch { /* ignore */ } }
    pv.src = ''; pv.want = null; pv.busy = false;
    shell.classList.remove('has-prev');
  }
  function previewInit() {
    const src = previewEnabled() ? previewSource() : null;
    if (!src || src === pv.failed) { if (pv.src) previewReset(); return false; }
    if (pv.src === src) return true;
    previewReset();
    pv.src = src;
    const isHls = /\.m3u8(\?|$)/i.test(src);
    if (isHls && !pv.v.canPlayType('application/vnd.apple.mpegurl')) {
      loadHls().then((Hls) => {
        if (dead || pv.src !== src || !Hls || !Hls.isSupported()) return;
        // крошечный буфер: на каждую точку грузится один фрагмент низкого качества
        pv.hls = new Hls({ startLevel: 0, capLevelToPlayerSize: true, maxBufferLength: 1, maxMaxBufferLength: 2, maxBufferSize: 1e6, backBufferLength: 0, startPosition: pv.want || 0 });
        pv.hls.on(Hls.Events.ERROR, (_, d) => { if (d.fatal) { pv.failed = src; previewReset(); } });
        pv.hls.loadSource(src);
        pv.hls.attachMedia(pv.v);
      });
    } else {
      pv.v.preload = 'metadata';
      pv.v.src = src;
    }
    return true;
  }
  function previewAt(t) {
    if (!previewInit()) return;
    pv.want = t;
    if (pv.busy || pv.v.readyState < 1) return;
    if (Math.abs(pv.v.currentTime - t) < 1.5 && shell.classList.contains('has-prev')) return;
    pv.busy = true;
    try { pv.v.currentTime = t; } catch { pv.busy = false; }
  }
  pv.v.addEventListener('loadedmetadata', () => { if (pv.want != null) previewAt(pv.want); });
  pv.v.addEventListener('seeked', () => {
    pv.busy = false;
    shell.classList.add('has-prev');
    // пока грузился кадр, мышь ушла дальше — догоняем
    if (pv.want != null && Math.abs(pv.v.currentTime - pv.want) > 1.5) previewAt(pv.want);
  });
  pv.v.addEventListener('error', () => { if (pv.src && pv.v.getAttribute('src')) { pv.failed = pv.src; previewReset(); } });
  bar.addEventListener('pointerdown', (e) => {
    if (!isFinite(v.duration)) return;
    bar.setPointerCapture(e.pointerId);
    scrub = { t: posToTime(e.clientX).t };
    shell.classList.add('scrub'); drawTime();
  });
  const endScrub = () => {
    if (!scrub) return;
    v.currentTime = scrub.t; scrub = false;
    shell.classList.remove('scrub'); wake();
  };
  bar.addEventListener('pointerup', endScrub);
  bar.addEventListener('pointercancel', endScrub);

  /* --- касания по картинке ---
   * Палец: одиночное касание всегда показывает контролы сразу; по центру — ещё и пауза/воспроизведение;
   * двойное касание слева/справа — ±10 с; вертикальный свайп вверх/вниз — громкость;
   * два пальца, расходящихся по горизонтали (pinch-out), — заполнить экран кадром (cover), обратный — вернуть contain.
   * Жесты работают только над самим видео (.vp-hit), не над контролами, полосой и панелью серий.
   * Мышь и клавиатура — как раньше: клик пауза, двойной клик — полный экран. */
  const hit = q('.vp-hit');
  const TAP_MOVE = 10;      // px: больше — это уже свайп, а не тап
  const TAP_TIME = 320;     // ms: окно двойного касания
  const gesture = { id: null, x0: 0, y0: 0, t0: 0, axis: null, vol0: 0, active: false };
  const pointers = new Map();
  const PINCH_THRESHOLD = 24;
  let pinchStart = null;
  let suppressClickUntil = 0;
  function pinchDistance() {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
  const ripple = (side) => { const rp = q('.vp-ripple.' + side); if (!rp) return; rp.classList.add('on'); setTimeout(() => rp.classList.remove('on'), 450); };

  hit.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { hit.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    if (pointers.size > 1) {
      gesture.active = false;
      gesture.id = null;
      lastTap = { t: 0, side: '' };
      pinchStart = pointers.size === 2 ? pinchDistance() : null;
      return;
    }
    gesture.id = e.pointerId;
    gesture.x0 = e.clientX; gesture.y0 = e.clientY; gesture.t0 = Date.now();
    gesture.axis = null; gesture.active = true; gesture.vol0 = v.muted ? 0 : v.volume;
  });
  hit.addEventListener('pointermove', (e) => {
    const point = pointers.get(e.pointerId);
    if (!point) return;
    point.x = e.clientX;
    point.y = e.clientY;
    if (pinchStart !== null) return;
    if (!gesture.active || e.pointerId !== gesture.id) return;
    const dx = e.clientX - gesture.x0, dy = e.clientY - gesture.y0;
    if (!gesture.axis) {
      if (Math.hypot(dx, dy) < TAP_MOVE) return;
      gesture.axis = Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    }
    if (gesture.axis === 'y') {
      // Вертикальный свайп над видео управляет громкостью; прокрутку страницы здесь не трогаем.
      e.preventDefault();
      if (volumeWritable) { setVol(gesture.vol0 + (-dy) / 300); flash(`Громкость ${Math.round(v.volume * 100)}%`); }
    }
  });
  const endGesture = (e, cancelled) => {
    if (!gesture.active || e.pointerId !== gesture.id) return;
    const dx = e.clientX - gesture.x0, dy = e.clientY - gesture.y0;
    const moved = Math.hypot(dx, dy) > TAP_MOVE;
    const wasAxis = gesture.axis;
    gesture.active = false; gesture.id = null;
    if (cancelled) return;
    if (wasAxis === 'y') { if (!volumeWritable) flash('Громкость — кнопками устройства'); return; }
    if (wasAxis === 'x' || moved) return;   // горизонтальный свайп/жест — не тап
    if (Date.now() - gesture.t0 > 600) return;
    // это тап
    const r = shell.getBoundingClientRect();
    const x = (gesture.x0 - r.left) / r.width;
    const side = x < 0.35 ? 'l' : x > 0.65 ? 'r' : 'c';
    const now = Date.now();
    if (side !== 'c' && now - lastTap.t < TAP_TIME && side === lastTap.side) {
      seekBy(side === 'l' ? -10 : 10);
      ripple(side);
      lastTap = { t: 0, side: '' };
      wake();
      return;
    }
    if (side === 'c') { if (!shell.classList.contains('idle')) toggle(); lastTap = { t: 0, side: '' }; wake(); return; }
    lastTap = { t: now, side };
    // Касание по краю без пары на двойное: не прячем контролы, а показываем их сразу.
    wake();
  };
  function endPointer(e, cancelled) {
    const point = pointers.get(e.pointerId);
    if (!point) return;
    suppressClickUntil = Date.now() + 400;
    if (pinchStart !== null) {
      const change = pinchDistance() - pinchStart;
      pinchStart = null;
      if (!cancelled && Math.abs(change) >= PINCH_THRESHOLD) applyPinch(change > 0);
    }
    pointers.delete(e.pointerId);
    endGesture(e, cancelled);
  }
  hit.addEventListener('pointerup', (e) => endPointer(e, false));
  hit.addEventListener('pointercancel', (e) => endPointer(e, true));
  hit.addEventListener('lostpointercapture', (e) => endPointer(e, true));

  // Мышь: клик — пауза/продолжить, двойной клик — полный экран. Клики, порождённые касанием, игнорируем.
  hit.addEventListener('click', (e) => {
    if (Date.now() < suppressClickUntil || e.pointerType === 'touch' || isTouch) return;
    if (menuKind) { closeMenu(); return; }
    toggle();
  });
  hit.addEventListener('dblclick', () => { if (!isTouch) fullscreen(); });
  q('.vp-big').onclick = () => { toggle(); shell.focus({ preventScroll: true }); };

  /* --- Полный экран и PiP ---
   * Owner-элемент — постоянный #vp. При смене серии внутри него заменяется .vp. Панель серий в полноэкранном режиме принадлежит плееру и живёт внутри .vp.
   * Реальный (нативный) элементарный fullscreen используем, если браузер его реально поддерживает и не отказал.
   * Иначе — «полноэкранный» оверлей .vp-fs-fallback: #vp растягивается на viewport, контролы, субтитры и панель серий остаются DOM. */
  let epPanel = null, epPanelOpen = false, fsWasOn = false, fsVisual = false, fsPending = false;
  let fsFallback = root.dataset.vpFsFallback === '1';  // переживает замену .vp при смене серии того же тайтла
  let fsWatchdog = 0;
  let fsPendingEl = null;                 // root, на котором висит незавершённый requestFullscreen
  let fsRequestedAt = 0;                  // защита от повторных нажатий и гонки request → destroy/rebuild
  let fsReq = 0;                          // id текущего запроса: старые then/catch/watchdog им инвалидируются
  let fsUserExited = false;               // пользователь явно закрыл экран: поздний нативный вход надо погасить
  const supportsElementFs = !!(root.requestFullscreen || root.webkitRequestFullscreen);
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
  const fsNative = () => fsEl() === root;
  const fsIn = () => fsFallback || fsNative();
  // Заполнение кадра: 'contain' (целиком, по умолчанию) или 'cover' (весь экран с обрезкой).
  // Состояние живёт на владельце #vp, чтобы переживать смену серии; gesture не трогает fullscreen-сессию.
  let fillMode = root.dataset.vpFit === 'cover' ? 'cover' : 'contain';
  function applyFill() {
    shell.classList.toggle('vp-fill', fillMode === 'cover');
    root.dataset.vpFit = fillMode;
  }
  // Pinch-out: инлайн — войти в штатный fullscreen (или fallback) и заполнить кадром; в полноэкранном
  // только переключаем object-fit. Pinch-in возвращает contain, не выходя из полноэкранного режима.
  function applyPinch(fill) {
    if (dead) return;
    if (fillMode === (fill ? 'cover' : 'contain')) return;
    fillMode = fill ? 'cover' : 'contain';
    applyFill();
    if (fill && !fsIn()) fullscreen();
    wake();
    flash(fill ? 'Кадр заполняет экран' : 'Кадр целиком');
  }
  applyFill();
  // Блокируем прокрутку страницы под оверлеем, но НЕ трогаем touch-action: иначе панель серий и меню
  // перестают прокручиваться пальцем. Прокрутка гасится overflow:hidden на html/body.
  function lockPage() { [document.documentElement, document.body].forEach((n) => { if (n) n.classList.add('vp-fs-lock'); }); }
  function unlockPage() { [document.documentElement, document.body].forEach((n) => { if (n) n.classList.remove('vp-fs-lock'); }); }
  // Ключевая ловушка WebKit/Chromium: любой transform / translate / filter / perspective / contain / backdrop-filter
  // у предка position:fixed элемента делает его containing block — fixed-оверлей «прилипает» к этому предку,
  // а не к окну, и не покрывает viewport (частая причина «полный экран не работает» внутри анимированных страниц).
  // На входе в fallback гасим такие свойства у всех предков #vp, на выходе возвращаем как было.
  const neutralized = [];
  const CONTAINING = ['transform', 'translate', 'filter', 'perspective', 'contain', 'backdropFilter', 'willChange'];
  function neutralizeAncestors() {
    neutralizeRestore();
    let el = root.parentElement;
    while (el && el !== document.body && el !== document.documentElement) {
      const cs = getComputedStyle(el);
      const hit = CONTAINING.some((p) => {
        const val = cs[p];
        return val && val !== 'none' && val !== 'auto' && !(p === 'contain' && val === 'normal');
      });
      if (hit || cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
        neutralized.push([el, el.getAttribute('style')]);
        el.style.setProperty('transform', 'none', 'important');
        el.style.setProperty('translate', 'none', 'important');
        el.style.setProperty('filter', 'none', 'important');
        el.style.setProperty('perspective', 'none', 'important');
        el.style.setProperty('contain', 'none', 'important');
        el.style.setProperty('backdrop-filter', 'none', 'important');
        el.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
        el.style.setProperty('will-change', 'auto', 'important');
        el.style.setProperty('overflow', 'visible', 'important');
      }
      el = el.parentElement;
    }
  }
  function neutralizeRestore() {
    while (neutralized.length) {
      const [el, prev] = neutralized.pop();
      if (!el.isConnected) continue;
      if (prev == null) el.removeAttribute('style'); else el.setAttribute('style', prev);
    }
  }
  // iOS Safari меняет визуальный viewport при появлении/скрытии адресной строки и повороте. Нативный
  // fullscreen закрывается системно; CSS-оверлей пересчитываем (dvh/vv) и удерживаем фокус на плеере.
  function onViewportChange() {
    if (!fsFallback) return;
    try { shell.focus({ preventScroll: true }); } catch { /* ignore */ }
  }
  // Синхронный «полноэкранный» режим: не требует API, работает там, где нативный fullscreen отсутствует или отказал.
  // Класс режима вешаем на стабильный #vp (owner), а не на заменяемый .vp: он переживает смену серии.
  function enterFallback() {
    fsPending = false;
    clearTimeout(fsWatchdog);
    if (dead) return;
    fsFallback = true;
    fsVisual = true;
    root.dataset.vpFsFallback = '1';
    root.classList.add('vp-fs-mode', 'vp-fs-fallback');
    shell.classList.add('fs');
    neutralizeAncestors();
    lockPage();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);
    if (h.layout) { try { h.layout.closeEpisodes?.(); } catch { /* нет доки */ } }
    h.layout?.onPlayerFsChange?.(true);
    applyFsUi();
    syncEpisodesBtn();
    try { shell.focus({ preventScroll: true }); } catch { /* ignore */ }
  }
  // Снимает визуальный режим (fallback-классы + блокировку страницы) — общий для выхода и для «позднего» нативного входа.
  function clearFallbackVisual({ keepFit = false } = {}) {
    root.classList.remove('vp-fs-mode', 'vp-fs-fallback');
    shell.classList.remove('fs');
    neutralizeRestore();
    closeFsEpisodes(false);
    unlockPage();
    window.removeEventListener('resize', onViewportChange);
    window.removeEventListener('orientationchange', onViewportChange);
    if (window.visualViewport) window.visualViewport.removeEventListener('resize', onViewportChange);
    // Выход из полноэкранного режима возвращает кадр целиком, чтобы инлайн-плеер не оставался обрезанным.
    if (!keepFit && fillMode === 'cover') { fillMode = 'contain'; applyFill(); }
  }
  function exitFallback() {
    clearTimeout(fsWatchdog);
    // Пользователь явно закрыл полноэкранный режим — инвалидируем висящий запрос, чтобы поздний
    // отказ/разрешение не открыли его снова.
    fsReq++;
    fsPending = false; fsPendingEl = null;
    fsUserExited = true;
    if (!fsFallback) return;
    fsFallback = false;
    fsVisual = false;
    delete root.dataset.vpFsFallback;
    clearFallbackVisual();
    h.layout?.onPlayerFsChange?.(false);
    applyFsUi();
    syncEpisodesBtn();
  }
  function fullscreen() {
    if (fsFallback) { exitFallback(); return; }
    if (fsNative()) {
      // Явный выход из нативного режима тоже инвалидирует висящий запрос.
      fsReq++; fsPending = false; fsPendingEl = null; fsUserExited = true;
      Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {});
      return;
    }
    if (!supportsElementFs) { enterFallback(); flash('Полный экран — на всё окно'); return; }
    if (fsPending && fsPendingEl === root && Date.now() - fsRequestedAt < 1500) { flash('Открываем полный экран…'); return; }
    fsUserExited = false;
    fsPending = true;
    fsPendingEl = root;
    fsRequestedAt = Date.now();
    const reqId = ++fsReq;
    const req = root.requestFullscreen || root.webkitRequestFullscreen;
    let res;
    try { res = req.call(root); } catch { if (reqId === fsReq) { enterFallback(); flash('Полный экран — на всё окно'); } return; }
    // Страховка на случай, когда requestFullscreen молчит: промис не приходит, старый WebKit вернул void,
    // отказ проглочен. Через таймаут без нативного входа включаем fallback (даже если промис ещё «висит»).
    clearTimeout(fsWatchdog);
    fsWatchdog = setTimeout(() => {
      if (dead || reqId !== fsReq || fsPendingEl !== root) return;
      if (!fsNative()) { fsPending = false; enterFallback(); flash('Полный экран — на всё окно'); }
    }, 900);
    Promise.resolve(res).then(() => {
      if (reqId !== fsReq || fsPendingEl !== root || dead) return;
      fsPending = false;
      // Старый WebKit может вернуть void без события — тогда watchdog войдёт в fallback. Нативный вход
      // подтверждается событием fullscreenchange (он снимет watchdog в onFs).
      if (fsNative()) {
        clearTimeout(fsWatchdog);
        try { screen.orientation.lock('landscape').catch(() => {}); } catch { /* нет */ }
      }
    }).catch(() => {
      // Отказ (жест не принят, запрет политики и т.п.). Игнорируем, если пользователь уже вышел/запрос устарел.
      if (reqId !== fsReq || fsPendingEl !== root || dead) return;
      clearTimeout(fsWatchdog);
      if (fsNative()) { fsPending = false; return; }
      enterFallback();
      flash('Полный экран — на всё окно');
    });
  }
  function buildEpPanel() {
    const panel = document.createElement('div');
    panel.className = 'vp-ep-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', `${shell.dataset.fsId}-eptitle`);
    panel.innerHTML = `
      <div class="vp-ep-head"><h2 id="${shell.dataset.fsId}-eptitle">Серии</h2><p class="vp-ep-count"></p>
        <button class="vp-ep-close" type="button" aria-label="Закрыть список серий"><svg class="yl" viewBox="0 0 24 24" aria-hidden="true"><use href="/yoru-icons.svg#x"/></svg></button></div>
      <div class="vp-ep-list" role="list"></div>`;
    const backdrop = document.createElement('div');
    backdrop.className = 'vp-ep-backdrop';
    backdrop.onclick = (event) => {
      event.stopPropagation();
      closeFsEpisodes(true);
    };
    shell.append(backdrop, panel);
    panel.querySelector('.vp-ep-close').onclick = () => closeFsEpisodes(true);
    panel.addEventListener('click', (e) => {
      const row = e.target.closest('[data-eid]');
      if (!row) return;
      e.preventDefault();
      closeFsEpisodes(true);
      h.layout?.onEpisodePick(+row.dataset.eid);
    });
    panel.addEventListener('keydown', (e) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      const rows = [...panel.querySelectorAll('[data-eid]')];
      if (!rows.length) return;
      const i = rows.indexOf(document.activeElement);
      let n = i;
      if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = rows.length - 1;
      else n = Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
      e.preventDefault();
      focusEpisodeRow(rows[n]);
    });
    return panel;
  }
  // During the slide-in, scrollIntoView would also pan the player horizontally.
  function focusEpisodeRow(row, center = false) {
    const list = row.parentElement;
    const bounds = row.getBoundingClientRect();
    const viewport = list.getBoundingClientRect();
    if (center) list.scrollTop += bounds.top - viewport.top + (bounds.height - list.clientHeight) / 2;
    else if (bounds.top < viewport.top) list.scrollTop += bounds.top - viewport.top;
    else if (bounds.bottom > viewport.bottom) list.scrollTop += bounds.bottom - viewport.bottom;
    row.focus({ preventScroll: true });
  }
  function fillEpPanel() {
    if (!epPanel) return;
    const data = h.layout && h.layout.episodesData && h.layout.episodesData();
    const list = epPanel.querySelector('.vp-ep-list');
    const count = epPanel.querySelector('.vp-ep-count');
    if (!data) { list.innerHTML = ''; count.textContent = ''; return; }
    count.textContent = data.countLabel || '';
    list.innerHTML = data.items.map(({ id, label, title, current, seen, percent, film }) => `
      <a class="vp-ep-row${film ? ' film-row' : ''}${current ? ' is-current' : ''}${seen ? ' seen' : ''}" role="listitem" href="#watch-${data.aid}-${id}"
        data-eid="${id}" aria-current="${current ? 'true' : 'false'}" title="${esc(title || '')}">
        <b>${esc(label)}</b>
        <span>${film ? '' : `<span class="vp-ep-name${title?.length > 32 ? ' long-name' : ''}">${esc(title || '')}</span>`}${film && seen ? '<small>Просмотрено</small>' : percent ? `<small>Просмотрено ${percent}%</small>` : ''}</span>
      </a>`).join('');
  }
  function openFsEpisodes(focus) {
    if (!fsIn()) return false;
    closeMenu();
    if (!epPanel) epPanel = buildEpPanel();
    epPanelOpen = true;
    shell.classList.add('has-ep-panel');
    syncEpisodesBtn();
    fillEpPanel();
    if (focus) {
      const cur = epPanel.querySelector('[data-eid][aria-current="true"]') || epPanel.querySelector('[data-eid]');
      if (cur) focusEpisodeRow(cur, true);
      else epPanel.querySelector('.vp-ep-close')?.focus({ preventScroll: true });
    }
    return true;
  }
  function closeFsEpisodes(focusBack) {
    if (!epPanel) return;
    epPanelOpen = false;
    shell.classList.remove('has-ep-panel');
    syncEpisodesBtn();
    if (focusBack) btn('episodes')?.focus({ preventScroll: true });
  }
  function toggleFsEpisodes() {
    if (epPanelOpen) closeFsEpisodes(true); else openFsEpisodes(true);
  }
  function syncEpisodesBtn() {
    const b = btn('episodes');
    if (!b) return;
    if (fsIn()) {
      b.hidden = false;
      b.disabled = false;
      b.setAttribute('aria-label', epPanelOpen ? 'Скрыть список серий' : 'Список серий');
    } else if (h.layout) {
      // Встроенно на телефоне кнопка списка серий всегда доступна и открывает обычный док,
      // на широком экране — как раньше, только когда док развёрнут.
      b.hidden = !isTouch && !h.layout.isWide();
      b.disabled = false;
      b.setAttribute('aria-label', 'Список серий');
    }
    b.setAttribute('aria-expanded', String(fsIn() ? epPanelOpen : !!(h.layout && h.layout.episodesOpen())));
  }
  // Обновляет иконку/состояние кнопки полного экрана с учётом обоих режимов.
  function applyFsUi() {
    const on = fsIn();
    btn('fs').innerHTML = on ? IC.fsExit : IC.fs;
    btn('fs').setAttribute('aria-pressed', String(on));
  }
  function onFs() {
    if (dead) return;
    const nativeOn = fsNative();
    if (nativeOn && fsUserExited) {
      // Поздний нативный вход от отменённого запроса после явного выхода пользователя — гасим, не открывая заново.
      fsUserExited = false;
      Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {});
      return;
    }
    if (nativeOn) {
      fsUserExited = false;
      fsPending = false;
      clearTimeout(fsWatchdog);
      // «Поздний» нативный вход после fallback (watchdog успел сработать): снимаем CSS-режим и блокировку,
      // дальше работает штатный .vp:fullscreen. Логически полноэкранный режим не прерывается.
      if (fsFallback) { fsFallback = false; delete root.dataset.vpFsFallback; clearFallbackVisual({ keepFit: true }); }
      shell.classList.add('fs');
      try { h.layout?.closeEpisodes(); } catch { /* нет доки */ }
      h.layout?.onPlayerFsChange(true);
    } else if (!fsFallback) {
      // Нативный fullscreen закрыт (Escape/жест) — убираем всё, если были в нём.
      shell.classList.remove('fs');
      if (fsWasOn) {
        closeFsEpisodes(false);
        // Кадр-заполнение относится к полноэкранному режиму: после выхода снова показываем видео целиком.
        if (fillMode === 'cover') { fillMode = 'contain'; applyFill(); }
        h.layout?.onPlayerFsChange(false);
      }
    }
    fsVisual = nativeOn || fsFallback;
    fsWasOn = fsVisual;
    applyFsUi();
    syncEpisodesBtn();
  }
  document.addEventListener('fullscreenchange', onFs);
  document.addEventListener('webkitfullscreenchange', onFs);
  syncLayout();
  if (fsNative()) onFs();
  // Новая серия того же тайтла пересоздаёт плеер внутри того же #vp: возвращаем полноэкранный fallback.
  if (fsFallback && !fsNative()) {
    root.classList.add('vp-fs-mode', 'vp-fs-fallback');
    shell.classList.add('fs');
    neutralizeAncestors();
    lockPage();
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('orientationchange', onViewportChange);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onViewportChange);
    applyFsUi();
    syncEpisodesBtn();
  }

  /* --- субтитры: рисуем сами, чтобы управлять стилем и размером --- */
  const drawCues = () => {
    const tt = v.textTracks[0];
    if (!tt || !P().subs) { subsEl.innerHTML = ''; return; }
    const cues = tt.activeCues ? [...tt.activeCues] : [];
    subsEl.innerHTML = cues.map((c) => `<span>${esc(c.text.replace(/<[^>]+>/g, ''))}</span>`).join('<br>');
  };
  const drawCC = () => {
    const b = btn('cc');
    b.disabled = !hasSubs && !h.findSubtitles;
    b.setAttribute('aria-pressed', hasSubs && P().subs);
    b.title = 'Настройки субтитров (C)';
    if (menuKind === 'sub') menu.innerHTML = menuHTML('sub');
  };
  let subtitleMode = 'native', search;
  const tracks = new Map();
  function setSubs(vtt) {
    tracks.set('native', vtt);
    if (subtitleMode === 'native') applyTrack(vtt);
  }
  async function chooseTrack(mode) {
    search?.abort();
    const request = search = new AbortController();
    try {
      if (!tracks.has(mode) && mode !== 'native') {
        flash('Ищем субтитры…');
        const text = await h.findSubtitles(mode, request.signal);
        if (request.signal.aborted) return;
        if (text) tracks.set(mode, text);
      }
      const track = tracks.get(mode);
      if (!track && mode !== 'native') return flash('Дорожка не найдена');
      subtitleMode = mode;
      if (track) setP({ subs: true });
      applyTrack(track);
      flash(!track ? 'Нет дорожки у выбранной озвучки' : mode === 'forced' ? 'Только надписи' : 'Субтитры включены');
    } catch (e) {
      if (!request.signal.aborted) flash(e.code === 429 ? 'Лимит поиска субтитров' :
        e.code === 404 ? 'Дорожка не найдена' : 'Не удалось загрузить субтитры');
    }
  }
  function applyTrack(vtt) {
    [...v.querySelectorAll('track')].forEach((t) => t.remove());
    if (subBlob) { URL.revokeObjectURL(subBlob); subBlob = null; }
    subsEl.innerHTML = '';
    hasSubs = !!vtt;
    drawCC();
    if (!vtt) return;
    subBlob = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
    const tr = document.createElement('track');
    Object.assign(tr, { kind: 'subtitles', label: 'Субтитры', srclang: 'ru', src: subBlob, default: true });
    v.append(tr);
    const arm = () => { if (!tr.isConnected) return; const t = tr.track; if (!t) return; t.mode = 'hidden'; t.oncuechange = drawCues; };
    tr.addEventListener('load', arm); arm();
  }
  const toggleSubs = () => {
    if (!hasSubs) return openMenu('sub');
    setP({ subs: !P().subs }); drawCC(); drawCues();
    flash(P().subs ? 'Субтитры включены' : 'Субтитры выключены');
  };

  /* --- меню: перевод, качество, настройки --- */
  function menuHTML(kind) {
    if (kind === 'tr') {
      const g = h.groups(), cur = h.cur();
      return Object.keys(g).filter((k) => g[k].length).map((k) => `<h4>${KIND[k]}</h4>` + g[k].map((t) =>
        `<button class="vp-mi" type="button" role="menuitemradio" aria-checked="${cur && cur.id === t.id}" data-tr="${t.id}">
          ${cur && cur.id === t.id ? IC.check : '<i></i>'}<span>${esc(translationLabel(t.authorsSummary))}</span><em>${esc(trMeta(t))}</em></button>`).join('')).join('')
        || '<p class="vp-empty">У этой серии нет переводов.</p>';
    }
    if (kind === 'q') {
      const chans = channels();
      const curHost = cand[candIdx] && !cand[candIdx].mp4 ? hostOf(cand[candIdx].url) : '';
      return `<h4>Качество</h4>` + (streams.length ? streams.map((s) =>
        `<button class="vp-mi" type="button" role="menuitemradio" aria-checked="${s === stream}" data-q="${s.height}">
          ${s === stream ? IC.check : '<i></i>'}<span>${s.height}p</span><em>${s.height >= 1080 ? 'Full HD' : s.height >= 720 ? 'HD' : ''}</em></button>`).join('')
        : '<p class="vp-empty">Качество выбирается после загрузки видео.</p>')
        + (chans.length ? `<h4>Канал</h4>` + chans.map((host, i) => {
          const sp = speeds[host];
          const res = sp === 'run' ? 'проверяем…' : sp ? (sp.error ? sp.error : `${sp.mbps.toFixed(1)} Мбит/с`) : cdnLabel(host) !== host ? cdnLabel(host) : '';
          return `<button class="vp-mi" type="button" role="menuitemradio" aria-checked="${host === curHost}" data-host="${esc(host)}">
            ${host === curHost ? IC.check : '<i></i>'}<span>Канал ${i + 1}<small>${esc(host)}</small></span><em>${esc(res)}</em></button>`;
        }).join('') + `<div class="vp-menu-a">${!h.allowProxy || h.allowProxy() ? `<button class="btn ghost small" type="button" data-speed>${chans.length > 1 ? 'Проверить скорость' : 'Проверить канал'}</button>` : ''}
          ${h.profileUrl ? `<a class="vp-link" href="${esc(h.profileUrl)}" target="_blank" rel="noopener">Канал аккаунта</a>` : ''}</div>
          <p class="vp-keys">${chans.length > 1 ? 'Если видео грузится медленно, выберите другой канал.' : 'Anime365 отдал один канал. Другие каналы включаются в профиле Anime365, ссылка выше.'}</p>` : '');
    }
    const p = P();
    const seg = (name, items, val) => `<div class="vp-seg">${items.map(([x, label]) =>
      `<button type="button" data-${name}="${x}" aria-pressed="${x === val}">${label}</button>`).join('')}</div>`;
    if (kind === 'sub') {
      return `<h4>Субтитры</h4>
        ${hasSubs ? '<label class="vp-mi vp-switch"><i></i><span>Показывать субтитры</span><input type="checkbox" class="toggle" data-vp="subs" ' + (p.subs ? 'checked' : '') + '></label>' : '<p class="vp-keys">Выберите дорожку для загрузки субтитров.</p>'}
      <h4>Дорожка</h4>
      ${seg('track', [['native', 'Из видео'], ['full', 'Русские'], ['forced', 'Только надписи']], subtitleMode)}
      <h4>Размер субтитров</h4>${seg('ss', [[0.8, 'Мелкий'], [1, 'Обычный'], [1.25, 'Крупный']], p.subSize)}`;
    }
    const muted = v.muted || v.volume === 0;
    const compact = isTouch || shell.clientWidth <= 640;
    return `${compact ? `<h4>Звук</h4>
        <button class="vp-mi vp-switch" type="button" data-vp="mute"><i></i><span>Звук${muted ? ' выключен' : ' включён'}${volumeWritable ? '' : ' (кнопки устройства)'}</span>
          <span class="vp-mini-toggle" aria-hidden="true">${muted ? IC.mute : IC.vol}</span></button>` : ''}
      ${compact ? `<h4>Воспроизведение</h4>
        <button class="vp-mi" type="button" data-vp="quality"${streams.length ? '' : ' disabled'}><i></i><span>Качество и канал</span>
          <em>${stream ? `${stream.height}p` : 'Авто'}</em></button>
        ${btn('next').disabled ? '' : `<button class="vp-mi" type="button" data-vp="next"><i></i><span>Следующая серия</span>${IC.next}</button>`}` : ''}
      <h4>Скорость</h4>${seg('rate', [[0.75, '0.75×'], [1, '1×'], [1.25, '1.25×'], [1.5, '1.5×'], [2, '2×']], p.rate)}

      <label class="vp-mi vp-switch"><i></i><span>Следующая серия автоматически</span><input class="toggle" type="checkbox" data-vp="auto" ${store.get('autoNext', true) ? 'checked' : ''}></label>
      ${isTouch ? `<p class="vp-keys">Касание — показать управление, при открытом управлении по центру — пауза, двойное касание слева или справа — ±10 с, свайп вверх или вниз${volumeWritable ? ' — громкость' : ' — регулировка громкости кнопками устройства'}.</p>`
        : '<p class="vp-keys"><kbd>Пробел</kbd> пауза, <kbd>←</kbd> <kbd>→</kbd> 5 с, <kbd>J</kbd> <kbd>L</kbd> 10 с, <kbd>S</kbd> +85 с, <kbd>C</kbd> субтитры, <kbd>M</kbd> звук, <kbd>F</kbd> полный экран, <kbd>Shift</kbd>+<kbd>N</kbd> следующая серия</p>'}
      ${!volumeWritable ? '<p class="vp-keys">Громкость в этом браузере (iOS) меняют только аппаратные кнопки устройства. Кнопка звука в плеере по-прежнему выключает и включает его.</p>' : ''}`;
  }
  let dismissSheet = null;
  function openMenu(kind) {
    if (menuKind === kind) return closeMenu();
    menuKind = kind;
    menu.innerHTML = menuHTML(kind);
    menu.dataset.kind = kind;
    menu.hidden = false;
    menu.inert = false;
    const opener = shell.querySelector('[data-menu="' + kind + '"]');
    const heading = { q: 'Качество', set: 'Настройки плеера', tr: 'Озвучка', sub: 'Субтитры' }[kind] || opener?.title;
    if (dismissSheet) dismissSheet(() => {}, true);
    dismissSheet = bottomSheet(menu, opener, heading, closeMenu);
    if (!dismissSheet) surfaceMotion(menu, true, { offset: 7 });
    shell.classList.remove('idle');
    $$('[data-menu]', root).forEach((b) => b.setAttribute('aria-expanded', b.dataset.menu === kind));
    const sel = menu.querySelector('[aria-checked="true"]');
    if (sel) sel.scrollIntoView({ block: 'nearest' });
  }
  function closeMenu() {
    if (menuKind) {
      const trigger = shell.querySelector(`[data-menu="${menuKind}"]`);
      if (menu.contains(document.activeElement)) trigger?.focus({ preventScroll: true });
      menuKind = null;
      menu.inert = true;
      if (dismissSheet) {
        dismissSheet(() => { menu.hidden = true; }, true);
        dismissSheet = null;
      } else surfaceMotion(menu, false, { done: () => { menu.hidden = true; } });
    }
    $$('[data-menu]', root).forEach((b) => b.setAttribute('aria-expanded', 'false'));
    wake();
  }
  menu.addEventListener('click', (e) => {
    if (e.target.closest('[data-speed]')) { runSpeedTest(); return; }
    if (e.target.closest('[data-vp="quality"]')) { openMenu('q'); return; }
    if (e.target.closest('[data-vp="next"]')) { closeMenu(); h.next?.(); return; }
    const track = e.target.closest('[data-track]');
    if (track) { closeMenu(); chooseTrack(track.dataset.track); return; }
    const vpAction = e.target.closest('[data-vp="mute"]');
    if (vpAction) {
      if (v.muted || v.volume === 0) { v.muted = false; setP({ muted: false }); if (volumeWritable && v.volume === 0) v.volume = P().vol || 1; } else { v.muted = true; setP({ muted: true }); } drawVol(); flash(v.muted ? 'Без звука' : 'Звук включён');
      menu.innerHTML = menuHTML('set');
      return;
    }
    const t = e.target.closest('[data-tr],[data-q],[data-rate],[data-ss],[data-host]');
    if (!t) return;
    if (t.dataset.host) { closeMenu(); pickHost(t.dataset.host); return; }
    if (t.dataset.tr) {
      closeMenu();
      const tr = Object.values(h.groups()).flat().find((item) => Number(item.id) === Number(t.dataset.tr));
      if (tr) h.pickTr(tr);
    }
    else if (t.dataset.q) { closeMenu(); pickQuality(+t.dataset.q); }
    else if (t.dataset.rate) { v.playbackRate = +t.dataset.rate; setP({ rate: +t.dataset.rate }); menu.innerHTML = menuHTML('set'); flash(`Скорость ${t.dataset.rate}×`); }
    else if (t.dataset.ss) { setP({ subSize: +t.dataset.ss }); shell.style.setProperty('--sub-scale', +t.dataset.ss); menu.innerHTML = menuHTML('sub'); }
  });
  menu.addEventListener('change', (e) => {
    if (e.target.matches('[data-vp=subs]')) toggleSubs();
    if (e.target.closest('[data-vp="auto"]')) store.set('autoNext', e.target.checked);
  });
  const outside = (e) => { if (menuKind && !dismissSheet && !e.target.closest('.vp-menu,[data-menu]')) closeMenu(); };
  document.addEventListener('pointerdown', outside, true);

  /* --- кнопки панели --- */
  shell.querySelector('.vp-ctrl').addEventListener('click', (e) => {
    const m = e.target.closest('[data-menu]');
    if (m) return openMenu(m.dataset.menu);
    const a = e.target.closest('[data-a]');
    if (!a) return;
    const act = a.dataset.a;
    if (act === 'play') toggle();
    else if (act === 'back' || act === 'fwd') { seekBy(act === 'back' ? -10 : 10); wake(); }
    else if (act === 'next') h.next && h.next();
    else if (act === 'mute') { if (v.muted || v.volume === 0) setVol(P().vol || 1); else { v.muted = true; setP({ muted: true }); } }
    else if (act === 'fs') fullscreen();
    else if (act === 'wide') { h.layout.toggleWide(); syncLayout(); }
    else if (act === 'episodes') {
      if (fsIn()) { toggleFsEpisodes(); }
      else if (h.layout) {
        // Док не широкий (обычно телефон): раскрываем и прокручиваем к списку серий под плеером.
        h.layout.toggleEpisodes();
        syncLayout();
        if (!h.layout.isWide()) document.getElementById('watchEpisodes')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    }
    else if (act === 'pip') (document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture()).catch(() => {});
  });
  q('.vp-volr').addEventListener('input', (e) => setVol(+e.target.value));

  /* --- источник видео --- */
  function pickQuality(height) {
    const s = streams.find((x) => x.height === height);
    if (!s || s === stream) return;
    store.set('quality', height);
    const t = v.currentTime, play = !v.paused;
    useStream(s, t, play);
    flash(`${height}p`);
  }
  function useStream(s, startAt, autoplay) {
    stream = s;
    previewReset();
    const pref = preferredHost();
    const urls = s.urls.slice().sort((a, b) => (hostOf(b) === pref) - (hostOf(a) === pref));
    // напрямую с CDN (не тратит трафик сервера), при ошибке — тот же адрес через сервер
    const proxyOk = !h.allowProxy || h.allowProxy();
    const direct = (h.direct && h.direct()) || !proxyOk;
    cand = [
      // сначала все каналы напрямую, и только потом — через сервер
      ...(direct ? urls.map((u) => ({ url: u, direct: true })) : []),
      ...(proxyOk ? urls.map((u) => ({ url: u })) : []),
      ...(h.fallbackMp4 && proxyOk ? [{ url: h.fallbackMp4(s.height), mp4: true }] : []),
    ];
    candIdx = 0;
    q('.vp-q span').textContent = s.height + 'p';
    attach(startAt, autoplay);
  }
  function attach(startAt, autoplay) {
    const my = ++loadSeq;
    if (hls) { try { hls.destroy(); } catch { /* ignore */ } hls = null; }
    const c = cand[candIdx];
    if (!c) return;
    const src = c.mp4 ? c.url : c.direct ? absUrl(c.url) : '/fwd?u=' + encodeURIComponent(absUrl(c.url));
    const isHls = !c.mp4 && /\.m3u8(\?|$)/i.test(c.url);
    q('.vp-spin').hidden = false;
    const go = () => {
      if (my !== loadSeq) return;
      if (startAt) { try { v.currentTime = startAt; } catch { /* ignore */ } }
      if (autoplay) v.play().catch(() => drawPlay());
    };
    v.addEventListener('loadedmetadata', go, { once: true });
    if (isHls && !v.canPlayType('application/vnd.apple.mpegurl')) {
      loadHls().then((Hls) => {
        if (dead || my !== loadSeq) return;
        if (!Hls || !Hls.isSupported()) { v.src = src; return; }
        hls = new Hls({ maxBufferLength: 45, startPosition: startAt || -1 });
        hls.on(Hls.Events.ERROR, (_, d) => {
          if (!d.fatal || my !== loadSeq) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR) { hls.recoverMediaError(); return; }
          failover('Поток не загрузился.');
        });
        hls.loadSource(src);
        hls.attachMedia(v);
      });
    } else {
      v.src = src;
    }
  }
  function channels() {
    const out = [];
    for (const s of streams) for (const u of s.urls || []) { const host = hostOf(u); if (host && !out.includes(host)) out.push(host); }
    return out;
  }
  function pickHost(host) {
    store.set('cdnHost', host);
    if (!stream) return;
    const t = v.currentTime, play = !v.paused;
    useStream(stream, t, play);
    flash(`Канал: ${cdnLabel(host)}`);
  }
  async function runSpeedTest() {
    const chans = channels();
    for (const host of chans) speeds[host] = 'run';
    if (menuKind === 'q') menu.innerHTML = menuHTML('q');
    for (const host of chans) {
      const s = streams.find((x) => x.urls.some((u) => hostOf(u) === host));
      const url = s.urls.find((u) => hostOf(u) === host);
      speeds[host] = await measure(url);
      if (menuKind === 'q') menu.innerHTML = menuHTML('q');
    }
    const best = chans.filter((x) => speeds[x] && speeds[x].mbps).sort((a, b) => speeds[b].mbps - speeds[a].mbps)[0];
    if (best && chans.length > 1) {
      const curHost = cand[candIdx] && hostOf(cand[candIdx].url);
      if (best !== curHost) { flash(`Самый быстрый: канал ${chans.indexOf(best) + 1}`); pickHost(best); }
      else flash('Вы уже на самом быстром канале');
    } else if (best) flash(`${speeds[best].mbps.toFixed(1)} Мбит/с`);
    else flash('Канал не ответил');
  }
  function failover(reason) {
    if (dead) return;
    const t = v.currentTime, play = !v.paused || !v.currentTime;
    if (candIdx + 1 < cand.length) { candIdx++; attach(t, play); return; }
    const other = streams.find((s) => s !== stream && !s._failed);
    if (stream) stream._failed = true;
    if (other) { flash(`Переключаемся на ${other.height}p`); useStream(other, t, play); return; }
    h.onFatal && h.onFatal(reason);
  }

  function showMsg(html) { msgEl.innerHTML = html; msgEl.hidden = false; q('.vp-spin').hidden = true; shell.classList.add('has-msg'); }
  function hideMsg() { msgEl.hidden = true; msgEl.innerHTML = ''; shell.classList.remove('has-msg'); }

  /* --- следующая серия --- */
  function upNext(label, auto) {
    const box = q('.vp-up');
    box.hidden = false;
    box.innerHTML = `<p class="vp-up-l">Дальше</p><p class="vp-up-t">${esc(label)}</p>
      ${auto ? '<div class="vp-count"><i></i></div>' : ''}
      <div class="vp-up-a"><button class="btn primary small" type="button" data-up="go">${IC.play}Смотреть</button>
      <button class="btn ghost small" type="button" data-up="no">${auto ? 'Отмена' : 'Закрыть'}</button></div>`;
    box.onclick = (e) => {
      const b = e.target.closest('[data-up]'); if (!b) return;
      clearTimeout(upT); box.hidden = true;
      if (b.dataset.up === 'go') h.next();
    };
    if (auto) {
      const bar2 = box.querySelector('.vp-count i');
      requestAnimationFrame(() => requestAnimationFrame(() => { bar2.style.transition = 'width 8s linear'; bar2.style.width = '0%'; }));
      clearTimeout(upT); upT = setTimeout(() => { box.hidden = true; h.next(); }, 8000);
    }
  }
  v.addEventListener('play', () => { clearTimeout(upT); q('.vp-up').hidden = true; });

  /* --- клавиатура (вызывается со страницы) --- */
  function key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const inPlayer = shell.contains(document.activeElement);
    switch (e.code) {
      case 'Space': case 'KeyK': toggle(); flash(v.paused ? 'Пауза' : 'Воспроизведение'); return true;
      case 'ArrowLeft': return keySeek(-5);
      case 'ArrowRight': return keySeek(5);
      case 'KeyJ': return keySeek(-10);
      case 'KeyL': return keySeek(10);
      case 'ArrowUp': if (!inPlayer && !fsEl()) return false; setVol((v.muted ? 0 : v.volume) + 0.05); flash(`Громкость ${Math.round(v.volume * 100)}%`); return true;
      case 'ArrowDown': if (!inPlayer && !fsEl()) return false; setVol((v.muted ? 0 : v.volume) - 0.05); flash(`Громкость ${Math.round(v.volume * 100)}%`); return true;
      case 'KeyM': btn('mute').click(); flash(v.muted ? 'Без звука' : 'Звук включён'); return true;
      case 'KeyF': fullscreen(); return true;
      case 'KeyC': toggleSubs(); return true;
      case 'KeyS': return !e.shiftKey && keySeek(85);
      case 'Period': if (e.shiftKey) { v.playbackRate = Math.min(2, v.playbackRate + 0.25); flash(`Скорость ${v.playbackRate}×`); return true; } return false;
      case 'Comma': if (e.shiftKey) { v.playbackRate = Math.max(0.5, v.playbackRate - 0.25); flash(`Скорость ${v.playbackRate}×`); return true; } return false;
      case 'Escape':
        if (menuKind) { closeMenu(); return true; }
        if (epPanelOpen) { closeFsEpisodes(true); return true; }
        if (fsFallback) { exitFallback(); return true; }   // нативный fullscreen Escape гасит сам браузер
        return false;
      default:
        if (/^Digit\d$/.test(e.code) && isFinite(v.duration)) return keySeek(0, +e.code.slice(5) / 10);
        return false;
    }
  }

  drawVol(); drawPlay(); drawCC();
  return {
    video: v, key, setTitle, setLogo, showMsg, hideMsg, setSubs, upNext, flash,
    el: shell,
    setTrName(name) { q('.vp-tr-name').textContent = name; },
    setNext(has) { btn('next').disabled = !has; },
    load(list, startAt, autoplay) {
      hideMsg();
      streams = list.slice().sort((a, b) => b.height - a.height);
      const seen = store.get('cdnHosts', []);
      for (const st of streams) for (const u of st.urls || []) { const hh = hostOf(u); if (hh && !seen.includes(hh)) seen.unshift(hh); }
      store.set('cdnHosts', seen.slice(0, 12));
      const want = store.get('quality', 0);
      const s = (want && streams.find((x) => x.height === want)) || streams.find((x) => x.height <= 1080) || streams[0];
      q('.vp-q').disabled = streams.length < 2;
      useStream(s, startAt, autoplay);
    },
    stop() {
      loadSeq++;
      if (hls) { try { hls.destroy(); } catch { /* ignore */ } hls = null; }
      v.pause(); v.removeAttribute('src'); v.load();
      streams = []; stream = null; q('.vp-q span').textContent = 'Авто'; q('.vp-q').disabled = true;
      search?.abort();
      subtitleMode = 'native';
      tracks.clear();
      applyTrack(null);
    },
    loading() { hideMsg(); q('.vp-spin').hidden = false; },
    destroy(keepFullscreen = false) {
      search?.abort();
      // Отменяем «повисший» запрос: его then/catch увидит чужой fsPendingEl / устаревший fsReq и не тронет новый плеер.
      fsReq++; fsPending = false; fsPendingEl = null; clearTimeout(fsWatchdog); fsUserExited = false;
      if (fsFallback) {
        if (keepFullscreen) {
          // Смена серии того же тайтла: сохраняем режим/блокировку/data у владельца #vp, чтобы новый плеер
          // вернул fallback без «мигания» прокрутки. onPlayerFsChange НЕ сигналим — страница остаётся в FS.
          // Снимаем нейтрализацию предков и слушатели viewport, чтобы их заново выставил новый плеер.
          fsFallback = false; fsVisual = false;
          neutralizeRestore();
          closeFsEpisodes(false);
          shell.classList.remove('fs');
          window.removeEventListener('resize', onViewportChange);
          window.removeEventListener('orientationchange', onViewportChange);
          if (window.visualViewport) window.visualViewport.removeEventListener('resize', onViewportChange);
        } else {
          // Настоящий выход/навигация: убираем всё у владельца и разблокируем страницу.
          fsFallback = false; fsVisual = false;
          delete root.dataset.vpFsFallback;
          clearFallbackVisual();
          h.layout?.onPlayerFsChange?.(false);
        }
      }
      dead = true; this.stop();
      if (!keepFullscreen && fsNative()) {
        Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {});
      }
      dismissSheet?.(() => {}, true);
      dismissSheet = null;
      cancelSurfaceMotion(menu);
      endKeySeek();
      clearTimeout(idleT); clearTimeout(upT); clearTimeout(flashT);
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
      document.removeEventListener('pointerdown', outside, true);
    },
  };
}


let hlsPromise = null;
export function loadHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (hlsPromise) return hlsPromise;
  const tryLoad = (src) => new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = () => res(window.Hls); s.onerror = rej;
    document.head.append(s);
  });
  hlsPromise = tryLoad('https://cdn.jsdelivr.net/npm/hls.js@1/dist/hls.min.js')
    .catch(() => tryLoad('https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js'))
    .catch(() => null);
  return hlsPromise;
}


export { assToVtt } from './subtitle-format.mjs';
