import{D as e,G as t,I as n,M as r,N as i,O as a,Ot as o,Pt as s,R as c,Rt as l,Tt as u,U as d,Z as f,_t as p,at as m,et as h,g,gt as _,h as v,ht as y,j as b,jt as x,k as S,l as C,mt as w,nt as T,pt as E,rt as D,s as O,u as k,v as A,w as j,y as M,z as N}from"./motion-nfOq14MK.js";var P={class:`set-nav admin-nav`,"aria-label":`Разделы администрирования`},F=[`aria-current`,`onClick`],I=[`innerHTML`],L=`yoru.admSection`,R=d({__name:`AdminNav`,props:{sections:{type:Array,required:!0}},setup(e){let t=e,n=x(`users`),r;try{let e=localStorage.getItem(L);t.sections.some(t=>t.id===e)&&(n.value=e)}catch{}u(n,(e,n)=>{r?.cancel();let i=t.sections.findIndex(t=>t.id===e)>t.sections.findIndex(e=>e.id===n)?1:-1;for(let{id:a,element:o}of t.sections)o.hidden=a!==e,!o.hidden&&n&&(r=N(o,[{opacity:.48,translate:`${i*9}px 0`},{opacity:1,translate:`0 0`}],220));try{localStorage.setItem(L,e)}catch{}},{immediate:!0}),E(()=>r?.cancel());let i={users:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 2.8-7 6.5-7s6.5 3 6.5 7M16 5.5a3.5 3.5 0 0 1 0 7M17 14c2.7.5 4.5 2.8 4.5 6"/></svg>`,access:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>`,video:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="m10 9.5 4.5 2.5-4.5 2.5z"/></svg>`,app:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>`,tmdb:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>`,admin:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>`};return(t,r)=>o((_(),D(`nav`,P,[(_(!0),D(f,null,p(e.sections,e=>(_(),D(`button`,{key:e.id,class:`set-nav-a`,type:`button`,"aria-current":e.id===n.value?`page`:void 0,onClick:t=>n.value=e.id},[h(`span`,{class:`section-icon`,innerHTML:i[e.id],"aria-hidden":`true`},null,8,I),h(`span`,null,[h(`b`,null,l(e.title),1),h(`small`,null,l(e.hint),1)])],8,F))),128))])),[[s(C)]])}},[[`__scopeId`,`data-v-aea17ec5`]]),z=[`direct`,`fallback`,`proxy`],B={direct:`Напрямую`,fallback:`Запасной через сервер`,proxy:`Через сервер`},V=`<svg class="dd-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,H=`<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>`,U=e=>e?r(new Date(e).toISOString()):`ещё не заходил`,W=null;async function G(){W||(c().innerHTML=a());let e=await fetch(`/admin/state`,{cache:`no-store`});if(e.status===401){location.reload();return}if(!e.ok)throw Error(`Не удалось загрузить данные администратора`);let t=await e.json();W&&JSON.stringify(W)===JSON.stringify(t)||(W=t,i.shikiOrigin=W.shikiOrigin||i.shikiOrigin,q())}async function K(e,t,r){try{return W=await b(e,t),r&&n(r),q(),!0}catch(e){return e.code===401?location.reload():n(e.message),!1}}function q(){J?.unmount(),J=null;let{settings:t,users:n,totals:r,requests:a,app:o,tmdb:s,admin:l}=W,u=n.filter(e=>e.effective!==`direct`&&!e.blocked).length;c().innerHTML=`
    <div class="page-head adm-heading"><h1 class="page-title">Администрирование</h1>
      <p class="page-sub">Управление доступом, подключениями и трафиком сервера.</p></div>
    ${o?``:`<div class="adm-alert"><b>Сначала укажите приложение Shikimori</b><span>Без него никто не сможет войти в Yoru. Откройте раздел «Приложение Shikimori».</span></div>`}

    <dl class="adm-stats" aria-label="Сводка сервера">
      <div><dt>Пользователи</dt><dd>${n.length}</dd></div>
      <div><dt>С видео через сервер</dt><dd>${u}</dd></div>
      <div><dt>Трафик сегодня</dt><dd>${S(r.today)}</dd></div>
      <div><dt>Трафик за месяц</dt><dd>${S(r.month)}</dd></div>
    </dl>

    <div class="settings">
      <section class="set-card">
        <h2>Пользователи</h2>
        <p class="set-lead">Видео «напрямую» вообще не нагружает сервер. «Запасной через сервер» включается, только когда CDN не отдал видео. «Через сервер» — каждая серия 1080p проходит через VPS целиком, примерно 0,5–0,7 ГБ.</p>
        <div class="adm-users">${n.map(X).join(``)||`<p class="set-note">Пользователи появятся здесь после первого входа.</p>`}</div>
      </section>

      <section class="set-card">
        <h2>Доступ</h2>
        <div class="choice" role="radiogroup" aria-label="Кто может войти">
          ${[[`invite`,`По списку`,`Войти могут только ники из списка ниже`],[`open`,`Любой аккаунт Shikimori`,`Кто знает адрес, тот и войдёт. Видео через сервер новичкам — по правилу ниже`]].map(([e,n,r])=>`<label class="choice-item"><input type="radio" name="admAccess" value="${e}" ${t.access===e?`checked`:``}><span><b>${n}</b><small>${r}</small></span></label>`).join(``)}
        </div>
        ${a.length?`<h3>Пытались войти</h3><ul class="adm-req">${a.map(t=>`<li>
            ${t.avatar?`<img src="${j(e(t.avatar,i.shikiOrigin))}" alt="">`:`<span class="acct-ph"></span>`}
            <span><b>${j(t.nickname)}</b><small>${j(U(t.at))}</small></span>
            <button class="btn primary small" type="button" data-allow="${j(t.nickname)}">Пустить</button></li>`).join(``)}</ul>`:``}
        <h3>Список доступа</h3>
        <form class="inline-form" id="admAllowForm"><input class="input" id="admNick" aria-label="Ник на Shikimori" placeholder="Ник на Shikimori" autocomplete="off" spellcheck="false">
          <button class="btn primary small" type="submit">Добавить</button></form>
        <div class="adm-chips">${t.allow.length?t.allow.map(e=>`<span class="adm-chip">${j(e)}<button type="button" data-unallow="${j(e)}" aria-label="Убрать ${j(e)}">×</button></span>`).join(``):`<p class="set-note">Список пуст.</p>`}</div>
        <p class="set-note">Пришлите другу адрес Yoru. Если его нет в списке, он увидит «нет доступа», а здесь появится кнопка «Пустить».</p>
      </section>

      <section class="set-card">
        <h2>Видео через сервер</h2>
        <h3>Для новых пользователей</h3>
        <div class="choice" role="radiogroup" aria-label="Видео для новых пользователей">
          ${z.map(e=>`<label class="choice-item"><input type="radio" name="admDefault" value="${e}" ${t.defaultVideo===e?`checked`:``}><span><b>${M[e][0]}</b><small>${M[e][1]}</small></span></label>`).join(``)}
        </div>
        <h3>Дневной лимит на человека</h3>
        <form class="inline-form" id="admCapForm"><input class="input" id="admCap" aria-label="Дневной лимит, ГБ" type="number" min="0" step="0.5" inputmode="decimal" value="${+(t.dailyCapMB/1024).toFixed(2)}"><span class="adm-unit">ГБ в день</span>
          <button class="btn primary small" type="submit">Сохранить</button></form>
        <p class="set-note">Сколько видео один человек может прогнать через сервер за сутки (по UTC). 0 — без лимита. Когда лимит кончился, видео через сервер перестаёт грузиться до следующего дня, а напрямую — продолжает. Субтитры в лимит не входят.</p>
      </section>

      <section class="set-card">
        <h2>Приложение Shikimori</h2>
        <p class="set-lead">Через него все входят в Yoru. Зарегистрируйте его на Shikimori с правом <b>user_rates</b>. Адрес возврата в настройках приложения на Shikimori должен быть ровно таким:</p>
        <span class="copy-line"><code id="admRu">${j(W.redirectUri)}</code><button class="btn ghost small" type="button" data-copy="admRu">Копировать</button>
          <a class="btn ghost small" href="${j(i.shikiOrigin)}/oauth/applications" target="_blank" rel="noopener">Мои приложения ${A.ext}</a></span>
        ${o?`<p class="set-note">Сейчас: <b>${j(o.name)}</b>, Client ID <code>${j(o.client_id)}</code>, права ${j(o.scopes.join(`, `))}.</p>`:``}
        ${o&&o.fromEnv?`<p class="set-note">Задано переменными окружения SHIKIMORI_CLIENT_ID и SHIKIMORI_CLIENT_SECRET — меняйте их там.</p>`:`
        <details class="set-more" ${o?``:`open`}><summary>${o?`Заменить приложение`:`Указать приложение`}</summary>
          <form class="app-form" id="admAppForm">
            <label class="field"><span>Название приложения</span><input class="input" name="app_name" value="${j(o&&o.name||`Yoru`)}" autocomplete="off"><small>Как на Shikimori: оно передаётся как User-Agent.</small></label>
            <label class="field"><span>Client ID</span><input class="input" name="client_id" value="${j(o&&o.client_id||``)}" autocomplete="off" spellcheck="false" required></label>
            <label class="field"><span>Client Secret</span><input class="input" name="client_secret" type="password" autocomplete="off" spellcheck="false" placeholder="${o?`Оставьте пустым, если Client ID тот же`:``}"></label>
            <fieldset class="scopes"><legend>Права приложения</legend>
              <label><input type="checkbox" checked disabled> Список аниме <code>user_rates</code></label>
              <label><input type="checkbox" name="messages" ${o&&o.scopes.includes(`messages`)?`checked`:``}> Уведомления Shikimori <code>messages</code> — только если Shikimori дал отметить это право</label>
            </fieldset>
            <div class="set-actions"><button class="btn primary small" type="submit">Сохранить</button></div>
            <p class="set-note">После замены всем, возможно, придётся войти заново.</p>
          </form></details>`}
      </section>

      <section class="set-card">
        <h2>TMDB: баннеры и логотипы</h2>
        <p class="set-lead">С ключом TMDB пользователи смогут выбрать баннеры «как на AniScroll» (чистые кадры без надписей), а плеер покажет логотип названия тайтла.</p>
        ${s.fromEnv?`<p class="set-note">Ключ задан переменной TMDB_API_KEY.</p>`:`
        <form class="inline-form" id="admTmdbForm"><input class="input" id="admTmdb" aria-label="Ключ TMDB" type="password" autocomplete="off" spellcheck="false" placeholder="${s.configured?`Сохранён (${j(s.hint)}). Введите новый, чтобы заменить`:`API Key или API Read Access Token`}">
          <button class="btn primary small" type="submit">Проверить и сохранить</button>${s.configured?`<button class="btn ghost small" type="button" id="admTmdbDel">Убрать</button>`:``}</form>
        <p class="set-note">Ключ бесплатный: зарегистрируйтесь на <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org ${A.ext}</a> и откройте <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">Настройки → API ${A.ext}</a>. Подойдёт и короткий «API Key», и длинный «Read Access Token». Ключ хранится только на сервере.</p>`}
      </section>

      <section class="set-card">
        <h2>Вход администратора</h2>
        <p class="set-lead">Логин <b>${j(l.login||``)}</b>. Активных входов в панель: ${l.sessions}.</p>
        ${l.fromEnv?`<p class="set-note">Логин и пароль заданы переменными YORU_ADMIN_LOGIN и YORU_ADMIN_PASSWORD — меняйте их там и перезапустите сервер.</p>`:`
        <form class="app-form" id="admPwForm">
          <label class="field"><span>Текущий пароль</span><input class="input" name="current" type="password" autocomplete="current-password" required></label>
          <label class="field"><span>Новый логин</span><input class="input" name="login" value="${j(l.login||``)}" autocomplete="username" minlength="3"></label>
          <label class="field"><span>Новый пароль</span><input class="input" name="password" type="password" autocomplete="new-password" minlength="10" required><small>От 10 символов. Остальные входы в панель закроются.</small></label>
          <div class="set-actions"><button class="btn primary small" type="submit">Сменить</button></div>
        </form>`}
        ${l.sessions>1?`<div class="set-actions"><button class="btn ghost small" type="button" id="admOthers">Выйти на других устройствах</button></div>`:``}
      </section>
    </div>`,Y([[`users`,`${n.length} ${n.length===1?`пользователь`:`пользователей`}${a.length?` · ${a.length} ждут доступа`:``}`],[`access`,`${t.access===`open`?`Любой аккаунт Shikimori`:`По списку`} · в списке ${t.allow.length}${a.length?` · заявок ${a.length}`:``}`],[`video`,`Новым — ${B[t.defaultVideo].toLowerCase()} · лимит ${t.dailyCapMB?S(t.dailyCapMB*1048576)+` в день`:`не задан`}`],[`app`,o?`${o.name}, права ${o.scopes.join(`, `)}`:`Не задано — войти никто не сможет`],[`tmdb`,s.configured?`Ключ задан${s.fromEnv?` в переменных окружения`:``}`:`Ключ не задан`],[`admin`,`Логин ${l.login||``}`]]),Z()}var J=null;function Y(e){let n=v(`.settings`),r=[...n.children].map((t,n)=>({element:t,id:e[n][0],hint:e[n][1],title:t.querySelector(`h2`).textContent})),i=document.createElement(`div`);i.className=`set-layout adm-layout`;let a=document.createElement(`div`);a.className=`adm-nav-mount`,n.before(i),i.append(a,n),J=t(R,{sections:r}),J.mount(a)}function X(t){let n=[t.blocked?`<span class="adm-tag rose">заблокирован</span>`:``,!t.blocked&&!t.allowed?`<span class="adm-tag rose">нет в списке доступа</span>`:``,t.anime365?``:`<span class="adm-tag">нет токена Anime365</span>`,t.shiki?``:`<span class="adm-tag">Shikimori отключён</span>`].join(``),r=t.video==="default"?`По умолчанию: ${B[t.effective]}`:B[t.video];return`<div class="adm-user${t.blocked?` is-blocked`:``}">
    ${t.avatar?`<img src="${j(e(t.avatar,i.shikiOrigin))}" alt="">`:`<span class="acct-ph"></span>`}
    <div class="adm-who"><b><a href="${j(i.shikiOrigin)}/${encodeURIComponent(t.nickname)}" target="_blank" rel="noopener">${j(t.nickname)}</a></b>
      <small>${j(U(t.lastSeen))}${t.sessions?` · устройств: ${t.sessions}`:``}</small><span class="adm-tags">${n}</span></div>
    <div class="adm-traffic"><b>${S(t.today)}</b><small>сегодня</small><b>${S(t.month)}</b><small>за месяц</small></div>
    <button class="dd adm-lvl lvl-${t.effective}" type="button" data-lvl="${j(t.id)}" aria-label="Видео через сервер для ${j(t.nickname)}"><span>${j(r)}</span>${V}</button>
    <button class="icon-btn adm-more" type="button" data-more="${j(t.id)}" aria-label="Действия с ${j(t.nickname)}">${H}</button>
  </div>`}function Z(){let e=e=>W.users.find(t=>t.id===e);g(`[data-lvl]`).forEach(t=>t.onclick=()=>{let n=e(t.dataset.lvl);O(t,{width:300,html:[[`default`,`По умолчанию (${B[W.settings.defaultVideo]})`,`Как выбрано для новых пользователей`],...z.map(e=>[e,M[e][0],M[e][1]])].map(([e,t,r])=>`<button class="pop-item pop-2l" type="button" role="option" data-v="${e}" aria-selected="${n.video===e}"><b>${j(t)}</b><small>${j(r)}</small></button>`).join(``),onPick:e=>K(`/admin/user`,{id:n.id,video:e},`${n.nickname}: ${e==="default"?`по умолчанию`:B[e].toLowerCase()}`)})}),g(`[data-more]`).forEach(t=>t.onclick=()=>{let n=e(t.dataset.more),r=[[`kick`,`Выйти на всех устройствах`],[`reset`,`Обнулить счётчик трафика`],[`block`,n.blocked?`Разблокировать`:`Заблокировать`],[`forget`,`Удалить из Yoru`,`danger`]];O(t,{width:260,className:`pop-menu`,html:r.map(([e,t,n])=>`<button class="pop-item${n?` `+n:``}" type="button" role="option" data-v="${e}" aria-selected="false">${j(t)}</button>`).join(``),onPick:e=>{e===`kick`&&K(`/admin/user`,{id:n.id,kick:!0},`Сессии завершены`),e===`reset`&&K(`/admin/user`,{id:n.id,resetTraffic:!0},`Счётчик обнулён`),e===`block`&&K(`/admin/user`,{id:n.id,blocked:!n.blocked},n.blocked?`Разблокирован`:`${n.nickname} заблокирован`),e===`forget`&&Q(n)}})}),g(`input[name="admAccess"]`).forEach(e=>e.onchange=()=>K(`/admin/settings`,{access:e.value},e.value===`open`?`Вход открыт для любого аккаунта Shikimori`:`Вход только по списку`)),g(`input[name="admDefault"]`).forEach(e=>e.onchange=()=>K(`/admin/settings`,{defaultVideo:e.value},`Правило для новых пользователей сохранено`)),v(`#admCapForm`).onsubmit=e=>{e.preventDefault(),K(`/admin/settings`,{dailyCapMB:Math.round((+v(`#admCap`).value||0)*1024)},`Лимит сохранён`)},v(`#admAllowForm`).onsubmit=e=>{e.preventDefault();let t=v(`#admNick`).value.trim();t&&K(`/admin/allow`,{nickname:t},`${t} добавлен в список`)},g(`[data-allow]`).forEach(e=>e.onclick=()=>K(`/admin/allow`,{nickname:e.dataset.allow},`${e.dataset.allow} может войти`)),g(`[data-unallow]`).forEach(e=>e.onclick=()=>K(`/admin/allow`,{nickname:e.dataset.unallow,remove:!0},`Убран из списка`)),g(`[data-copy]`).forEach(e=>e.onclick=()=>navigator.clipboard.writeText(v(`#`+e.dataset.copy).textContent).then(()=>n(`Скопировано`),()=>n(`Скопируйте адрес вручную`)));let t=v(`#admTmdbForm`);t&&(t.onsubmit=async e=>{e.preventDefault();let n=v(`#admTmdb`).value.trim();if(!n)return;let r=t.querySelector(`button`);r.disabled=!0,r.textContent=`Проверяем…`,await K(`/admin/settings`,{tmdbKey:n},`Ключ TMDB сохранён`)||(r.disabled=!1,r.textContent=`Проверить и сохранить`)});let r=v(`#admTmdbDel`);r&&(r.onclick=()=>K(`/admin/settings`,{tmdbKey:``},`Ключ TMDB убран`));let i=v(`#admPwForm`);i&&(i.onsubmit=e=>{e.preventDefault();let t=new FormData(i);K(`/admin/password`,{current:t.get(`current`),login:t.get(`login`),password:t.get(`password`)},`Логин и пароль изменены`)});let a=v(`#admOthers`);a&&(a.onclick=()=>K(`/admin/logout-all`,{},`Другие входы в панель закрыты`));let o=v(`#admAppForm`);o&&(o.onsubmit=e=>{e.preventDefault();let t=new FormData(o);K(`/admin/app`,{app_name:t.get(`app_name`),client_id:t.get(`client_id`),client_secret:t.get(`client_secret`),messages:!!t.get(`messages`)},`Приложение сохранено`)})}function Q(e){n(`Удалить ${e.nickname}? Его токены и счётчики сотрутся`,{label:`Удалить`,run:()=>K(`/admin/user`,{id:e.id,forget:!0},`${e.nickname} удалён`)})}var $={key:0,class:`adm-error`,role:`alert`},ee={id:`view`,tabindex:`-1`};t({__name:`AdminApp`,setup(e){let t=x(``),n=!1;async function r(){if(!n){n=!0,t.value=``;try{await G()}catch(e){t.value=e.message||`Не удалось загрузить панель`}finally{n=!1}}}function i(){document.visibilityState===`visible`&&!document.querySelector(`.pop:not([inert])`)&&!document.activeElement?.matches(`input, textarea, select`)&&r()}return w(()=>{r(),document.addEventListener(`visibilitychange`,i)}),y(()=>document.removeEventListener(`visibilitychange`,i)),(e,n)=>(_(),D(f,null,[n[0]||=m(`<header class="adm-bar"><span class="logo"><img class="logo-mark" src="/logo.svg" alt="" width="34" height="37"><span class="logo-t">Yoru</span></span><div class="adm-bar-actions"><a class="btn ghost small" href="/" target="_blank" rel="noopener">Открыть Yoru</a><a class="btn ghost small" href="/admin_panel/logout">Выйти</a></div></header>`,1),t.value?(_(),D(`div`,$,[h(`p`,null,l(t.value),1),h(`button`,{class:`btn ghost small`,type:`button`,onClick:r},`Повторить`)])):T(``,!0),o(h(`main`,ee,null,512),[[s(k)]]),n[1]||=h(`div`,{id:`toasts`,class:`toasts`,"aria-live":`polite`},null,-1)],64))}}).mount(`#app`);