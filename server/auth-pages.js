'use strict';
module.exports = function authPages({ esc, HEAD_META, shikiRoute, getApp }) {
  function page(title, body) {
    return `<!DOCTYPE html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>${HEAD_META}
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;background:radial-gradient(ellipse at top,#231e17,transparent 65%),#0e0d0e;color:#faf3e6;font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px}
main{width:min(440px,100%);display:flex;flex-direction:column;gap:16px}
main:has(form){padding:clamp(18px,5vw,30px);border:1px solid #42372b;border-radius:16px;background:#191718}
.logo{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;font-weight:800;font-size:24px}.logo b{color:#e3ba76;font-weight:inherit;margin-left:.08em}.mark{width:36px;height:auto;filter:drop-shadow(0 0 2px rgba(255,214,140,.85)) drop-shadow(0 0 8px rgba(242,181,68,.6)) drop-shadow(0 0 20px rgba(242,181,68,.3))}
.logo small{font-size:13px;font-weight:600;color:#bcafa0;border:1px solid #42372b;border-radius:999px;padding:2px 10px;margin-left:4px}
h1{font-size:clamp(1.25rem,5vw,1.6rem);line-height:1.25;margin:6px 0 0}p{margin:0;color:#bcafa0;font-size:15px}
form{display:flex;flex-direction:column;gap:12px}
.btn{display:flex;align-items:center;justify-content:center;gap:10px;min-height:50px;padding:8px 14px;border:0;border-radius:999px;background:linear-gradient(112deg,#cfa05f,#f2d69b 35%,#dbb06b 65%,#ebca8b);color:#241708;font-weight:700;font-size:16px;text-decoration:none;cursor:pointer}
.btn:hover{background:#f2d69b}
label{display:flex;flex-direction:column;gap:6px;font-size:14px;color:#bcafa0}
input{min-width:0;height:46px;border-radius:10px;border:1px solid #675239;background:#0e0d0e;color:#faf3e6;padding:0 14px;font-size:16px}
:focus-visible{outline:2px solid #e3ba76;outline-offset:3px}
.err{color:#ec7f9d;font-size:14px;border:1px solid rgba(236,127,157,.4);border-radius:12px;padding:10px 14px}
.note{font-size:13px;color:#bcafa0}code{background:#0e0d0e;border:1px solid #42372b;border-radius:6px;padding:2px 6px;font-size:13px;overflow-wrap:anywhere;color:#faf3e6}
a{color:#e3ba76}
</style><body><main>${body}</main></body></html>`;
  }
  const MESSAGES = {
    denied:
      'Этого аккаунта Shikimori нет в списке доступа. Попросите администратора Yoru добавить ваш ник, затем войдите снова.',
    blocked: 'Доступ для этого аккаунта закрыт администратором.',
    cancel: 'Вход отменён.',
    stale: 'Ссылка входа устарела, попробуйте ещё раз.',
    token: 'Shikimori не выдал доступ. Администратору стоит проверить Client Secret и адрес возврата приложения.',
  };
  function loginPage(url) {
    const app = getApp();
    const error = url.searchParams.get('e');
    const message = Object.hasOwn(MESSAGES, error) ? MESSAGES[error] : '';
    return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex">
  <title>Yoru — вход</title>
  ${HEAD_META}
  <style>
:root{
  color-scheme:dark;--gold:#e5bc7b;
  --foil:linear-gradient(112deg,#bb8642,#eac482 19%,#ffedb9 33%,#d1a05b 53%,#f5d894 74%,#c18e4e);
}
*{box-sizing:border-box}
body{margin:0;background:#0e0d0e;color:#faf3e6;font:16px/1.58 "Segoe UI",system-ui,sans-serif}
.login-scene{display:grid;grid-template-columns:55fr 45fr;min-height:100svh;position:relative;isolation:isolate}
.login-hero,.login-access{display:grid;place-items:center;position:relative;overflow:hidden}
.login-hero{background:radial-gradient(ellipse at 50% 44%,#231c15,#100f10 52%,#09090a)}
.login-card{position:absolute;width:94%;height:94%;overflow:visible}
.login-access{background:#121112;border-left:1px solid #473822;padding:64px clamp(36px,6vw,120px)}
.login-access-inner{width:min(100%,390px);min-width:0}
.login-rule{display:flex;align-items:center;gap:14px;color:var(--gold);font-size:20px}
.login-rule::before,.login-rule::after{content:"";height:1px;flex:1;background:linear-gradient(90deg,transparent,#ae8349)}
.login-rule::after{transform:rotate(180deg)}
.login-access h1{font-size:clamp(34px,3.35vw,58px);letter-spacing:-.045em;line-height:1.12;margin:26px 0 16px}
.login-access p{margin:0;color:#b9afa2}
.login-access a{color:var(--gold)}
.login-access .login-error{margin-top:14px;color:#ff9fad}
.login-access .login-button{
  margin:32px 0 20px;display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:15px 24px;border-radius:16px;background:var(--foil) 20% 50% / 140% 100%;
  color:#241708;text-decoration:none;font-weight:650;box-shadow:inset 0 1px #fff4c9,0 6px 26px #ce98361c;
  transition:background-position .45s,transform .2s
}
.login-button span:last-child{font-size:23px;line-height:1}
.login-button:is(:hover,:focus-visible){background-position:95% center;transform:scale(1.025)}
.login-button:active{transform:scale(.99)}
.login-access .login-services{font-size:13px;text-align:center;color:#a89c8a;margin:22px 0}
.login-services span{color:var(--gold);margin:0 6px}
#reflection{opacity:0;transition:opacity .32s;mix-blend-mode:screen}
.shine #reflection{opacity:1}
@media(max-width:800px){
  .login-scene{grid-template-columns:1fr;grid-template-rows:minmax(265px,44svh) auto}
  .login-access{padding:24px clamp(24px,7vw,72px);border-left:none;border-top:1px solid #48351c}
  .login-access h1{margin-top:12px}
  .login-access .login-button{margin-top:22px}
  .login-access .login-services{margin-bottom:0}
}
@media(prefers-reduced-motion:reduce){.login-access .login-button{transition:none;transform:none}}
</style>
</head>
<body>
  <main class="login-scene">
    <section class="login-hero" aria-label="Yoru">
      <svg class="login-card" aria-hidden="true" viewBox="0 0 600 760" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="foil" x2=".92" y2=".38">
            <stop stop-color="#b07c3b"/><stop offset=".2" stop-color="#ffdf94"/>
            <stop offset=".38" stop-color="#bc8d50"/><stop offset=".58" stop-color="#ffe4a3"/>
            <stop offset=".78" stop-color="#c39353"/><stop offset="1" stop-color="#f8d48d"/>
          </linearGradient>
          <radialGradient id="glint" gradientUnits="userSpaceOnUse" r="115">
            <stop stop-color="#fffae7"/><stop offset=".38" stop-color="#efbd67" stop-opacity=".85"/>
            <stop offset="1" stop-color="#ffc564" stop-opacity="0"/>
          </radialGradient>
          <path id="star" d="M0 -15Q2 -2 12 0Q2 2 0 15Q-2 2 -12 0Q-2 -2 0 -15" stroke="none"/>
          <path id="moon" d="M-12 -6A12 12 0 0 0 12 -6Q0 9 -12 -6" stroke="none"/>
          <g id="quarter" stroke-width="1.25">
            <path fill="none" d="M300 10H40Q10 10 10 40V380M292 22H54A32 32 0 0 1 22 54V380M275 31H118A87 87 0 0 1 31 118V350M210 42H129A102 102 0 0 1 42 129V248"/>
            <path fill="none" d="M31 105A74 74 0 0 0 105 31M31 99A68 68 0 0 0 99 31M61 140V222L71 232V250M73 135V187"/>
            <use href="#star" x="31" y="31"/><use href="#star" x="61" y="264"/>
            <use href="#star" transform="translate(73 200) scale(.5)"/>
            <use href="#star" transform="translate(115 164) scale(.8)"/>
            <use href="#star" transform="translate(165 208) scale(.45)"/>
            <use href="#star" transform="translate(92 239) scale(.35)"/>
            <use href="#star" transform="translate(154 76) scale(.55)"/>
            <path d="M60 284l5 8-5 8-5-8zM31 358l4 6-4 6-4-6z" stroke="none"/>
            <g transform="translate(31 31)">
              ${Array.from({ length: 10 }, (_, i) => '<path transform="rotate(' + (i * 8 + 9) + ')" d="M27 0L' + (i % 2 ? 63 : 55) + ' 0"/>').join('')}
            </g>
            <path fill="none" d="M300 87A65 65 0 0 1 235 22M300 94A72 72 0 0 1 228 22M300 100A78 78 0 0 1 222 22M135 54H214M172 64H219"/>
            <use href="#moon" x="60" y="325"/><use href="#moon" transform="translate(60 354) scale(1 1.65)"/>
            <path fill="none" stroke-opacity=".62" d="M95 303Q87 162 226 119M111 279Q110 172 214 139M83 325L83 380"/>
          </g>
          <g id="crest">
            <use href="#star" x="300" y="22"/><use href="#star" transform="translate(300 61) scale(1.35)"/>
            <use href="#star" transform="translate(300 169) scale(.85)"/>
            <g transform="translate(300 22)">
              ${Array.from({ length: 23 }, (_, i) => '<path transform="rotate(' + (i * 6 - 66) + ')" d="M0 85V' + (i % 2 ? 125 : 102) + '"/>').join('')}
            </g>
          </g>
          <g id="engraving">
            <use href="#quarter"/><use href="#quarter" transform="translate(600 0) scale(-1 1)"/>
            <use href="#quarter" transform="translate(0 760) scale(1 -1)"/><use href="#quarter" transform="translate(600 760) scale(-1 -1)"/>
            <use href="#crest"/><use href="#crest" transform="translate(0 760) scale(1 -1)"/>
            <circle cx="60" cy="380" r="11"/><circle cx="540" cy="380" r="11"/>
            <g transform="translate(300 342)" fill="none">
              <circle r="120"/><circle r="126" stroke-width=".6"/><circle r="169" stroke-opacity=".45"/>
              ${Array.from({ length: 96 }, (_, i) => '<path transform="rotate(' + i * 3.75 + ')" d="M0 132V' + (i % 8 === 0 ? 163 : i % 2 ? 140 : 150) + '" stroke-width="' + (i % 8 ? 0.8 : 2) + '"/>').join('')}
            </g>
            <use href="#star" x="131" y="342"/><use href="#star" x="469" y="342"/>
            <path d="M126 542H182M418 542H474M151 550H182M418 550H449" fill="none"/>
            <text x="309" y="560" text-anchor="middle" font-family="Georgia,serif" font-size="54" letter-spacing="18" stroke="none">YORU</text>
          </g>
          <mask id="etched" style="mask-type:alpha"><image href="/logo.svg" x="206" y="252" width="188" height="188"/><use href="#engraving" fill="white" stroke="white"/></mask>
        </defs>
        <rect width="600" height="760" fill="url(#foil)" mask="url(#etched)"/>
        <image href="/logo.svg" x="206" y="252" width="188" height="188"/>
        <rect id="reflection" width="600" height="760" fill="url(#glint)" mask="url(#etched)"/>
      </svg>
    </section>
    <section class="login-access" aria-labelledby="login-title">
      <div class="login-access-inner">
        <div class="login-rule" aria-hidden="true">✦</div>
        <h1 id="login-title">Вход в Yoru</h1>
        <p>Войдите через Shikimori, чтобы смотреть видео и пользоваться списками. Пароль вводится только на сайте Shikimori.</p>
        ${message ? `<p class="login-error" role="alert">${esc(message)}</p>` : ''}
        ${
          app
            ? `
        <a class="login-button" href="/auth/shikimori/login${url.searchParams.get('next') ? '?next=' + encodeURIComponent(url.searchParams.get('next')) : ''}">
          <span>Войти через Shikimori</span>
          <span aria-hidden="true">→</span>
        </a>
        ${shikiRoute.mirror ? `<p class="yoru-note"><a href="/auth/shikimori/login?mirror=1${url.searchParams.get('next') ? '&amp;next=' + encodeURIComponent(url.searchParams.get('next')) : ''}">Войти через зеркало shiki-mori.com</a></p>` : ''}`
            : `<p class="yoru-note">Вход через Shikimori появится, когда администратор подключит приложение. <a href="/admin_panel">Панель администратора</a></p>`
        }
        <p class="login-services">Shikimori <span>·</span> Anime365 <span>·</span> Yoru Sync</p>
      </div>
    </section>
  </main>
  <script>
  (() => {
    const scene = document.querySelector('.login-scene');
    const art = scene.querySelector('.login-card');
    const light = art.querySelector('#glint');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    scene.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || reduce.matches) {
        scene.classList.remove('shine');
        return;
      }
      const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(art.getScreenCTM().inverse());
      light.setAttribute('cx', position.x);
      light.setAttribute('cy', position.y);
      scene.classList.add('shine');
    });
    scene.addEventListener('pointerleave', () => scene.classList.remove('shine'));
  })();
  </script>
</body>
</html>`;
  }

  // Единственный вход пользователя — Shikimori OAuth. Ключ пользователя —
  // стабильный нормализованный Shikimori ID из whoami; собственных паролей,
  // регистрации, привязки и переноса через отдельный аккаунт Yoru нет.
  function tvManualPage() {
    return page(
      'Подключение Yoru TV',
      `<h1>Подключить телевизор</h1>
    <p>Введите код с экрана ТВ, затем сверьте устройство и подтвердите вход.</p>
    <form action="/tv/pair" method="get"><label>Код ТВ <input name="code" required maxlength="12" autocomplete="off"></label><button class="btn" type="submit">Сверить устройство</button></form>

`,
    );
  }

  function tvPairPage(pair, { error = '', code = '', user = null } = {}) {
    if (error || !pair)
      return page(
        'Подключение Yoru TV',
        `<div class="logo"><img class="mark" src="/logo.svg" alt="">Yoru <small>TV</small></div><h1>Не удалось</h1><p class="err">${esc(error || 'Код не найден.')}</p>`,
      );
    const c = esc(pair.userCode);
    if (!user) {
      return page(
        'Подключение Yoru TV',
        `<div class="logo"><img class="mark" src="/logo.svg" alt="">Yoru <small>TV</small></div>
      <h1>Войдите, чтобы подключить телевизор</h1>
      <p>Код на экране ТВ: <code>${c}</code>. Сначала войдите в Yoru, затем подтвердите подключение.</p>
      <p><a class="btn" href="/login?next=${encodeURIComponent('/tv/pair?code=' + encodeURIComponent(pair.userCode))}">Войти</a></p>`,
      );
    }
    const deviceMark = `<div class="logo"><img class="mark" src="/logo.svg" alt="">Yoru</div>`;
    if (pair.status === 'expired')
      return page(
        'Подключение устройства к Yoru',
        `${deviceMark}<h1>Код устарел</h1><p>Начните подключение в приложении заново.</p>`,
      );
    if (pair.status === 'denied')
      return page(
        'Подключение устройства к Yoru',
        `${deviceMark}<h1>Отклонено</h1><p>Это подключение было отклонено.</p>`,
      );
    if (pair.status === 'approved' || pair.status === 'consumed')
      return page(
        'Подключение устройства к Yoru',
        `${deviceMark}<h1>Ваше устройство подключено</h1><p>Можно вернуться в приложение.</p>`,
      );
    // pending: просим сверить код и устройство, затем явное подтверждение
    return page(
      'Подключение устройства к Yoru',
      `${deviceMark}
    <h1>Подтвердите подключение</h1>
    <p>Сверьте код в приложении, если он там показан:</p>
    <p style="font:700 2rem/1 ui-monospace,monospace;letter-spacing:.18em;color:#f2b544">${c}</p>
    <p>Устройство: <b>${esc(pair.deviceName)}</b></p>
    <form method="post" action="/api/tv/pair/confirm" data-code="${c}">
      <button class="btn" type="button" id="tvOk">Войти из аккаунта ${esc(user.nickname || '')}</button>
      <button class="btn" type="button" id="tvDeny">Отказать</button><button class="btn" type="button" id="tvRevoke">Отозвать заявку</button>
    </form>
    <p class="note">Ввод кода сам по себе сессию не выдаёт. Подтвердите, только если код совпал.</p>
    <script>
    (function(){
      var code=${JSON.stringify(pair.userCode)};
      var b=document.getElementById('tvOk');
      ['Deny','Revoke'].forEach(function(action){document.getElementById('tv'+action).onclick=async function(){var r=await fetch('/api/tv/pair/'+action.toLowerCase(),{method:'POST',headers:{'Content-Type':'application/json','X-Yoru':'1'},body:JSON.stringify({code:code})});if(r.ok)location.href='/tv/pair';};});
      b.addEventListener('click',async function(){
        b.disabled=true;
        try{var r=await fetch('/api/tv/pair/confirm',{method:'POST',headers:{'Content-Type':'application/json','X-Yoru':'1'},body:JSON.stringify({code:code})});
          var j=await r.json(); if(r.ok){location.reload();}else{b.disabled=false;alert((j&&j.status)||'Ошибка');}
        }catch(e){b.disabled=false;alert('Нет связи с сервером');}
      });
    })();
    </script>`,
    );
  }

  return { page, loginPage, tvManualPage, tvPairPage };
};
