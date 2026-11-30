import{_ as j,w as P,a as q,o as U,b as A,u as E,v as Y,c as $,d as k,F as T,r as H,e as B,f as b,t as S,g as O,l as K,s as v,I as C,m as y,h as o,i as N,V as x,j as J,$ as p,k as F,n as f,p as M,q as w,x as z,y as G,z as W,A as Q,B as X,C as Z}from"./hscroll-C9KphtI9.js";const ee={class:"set-nav admin-nav","aria-label":"Разделы администрирования"},ae=["aria-current","onClick"],te=["innerHTML"],D="yoru.admSection",se={__name:"AdminNav",props:{sections:{type:Array,required:!0}},setup(e){const i=e,r=B("users");let l;try{const c=localStorage.getItem(D);i.sections.some(a=>a.id===c)&&(r.value=c)}catch{}P(r,(c,a)=>{l==null||l.cancel();const t=i.sections.findIndex(d=>d.id===c)>i.sections.findIndex(d=>d.id===a)?1:-1;for(const{id:d,element:h}of i.sections)h.hidden=d!==c,!h.hidden&&a&&(l=q(h,[{opacity:.48,translate:`${t*9}px 0`},{opacity:1,translate:"0 0"}],220));try{localStorage.setItem(D,c)}catch{}},{immediate:!0}),U(()=>l==null?void 0:l.cancel());const n={users:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 2.8-7 6.5-7s6.5 3 6.5 7M16 5.5a3.5 3.5 0 0 1 0 7M17 14c2.7.5 4.5 2.8 4.5 6"/></svg>',access:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>',video:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="m10 9.5 4.5 2.5-4.5 2.5z"/></svg>',app:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>',tmdb:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>',admin:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>'};return(c,a)=>A(($(),k("nav",ee,[($(!0),k(T,null,H(e.sections,s=>($(),k("button",{key:s.id,class:"set-nav-a",type:"button","aria-current":s.id===r.value?"page":void 0,onClick:t=>r.value=s.id},[b("span",{class:"section-icon",innerHTML:n[s.id],"aria-hidden":"true"},null,8,te),b("span",null,[b("b",null,S(s.title),1),b("small",null,S(s.hint),1)])],8,ae))),128))])),[[E(Y)]])}},ne=j(se,[["__scopeId","data-v-aea17ec5"]]),L=["direct","fallback","proxy"],_={direct:"Напрямую",fallback:"Запасной через сервер",proxy:"Через сервер"},ie='<svg class="dd-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',le='<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',R=e=>e?J(new Date(e).toISOString()):"ещё не заходил";let u=null;async function oe(){u||(O().innerHTML=K());const e=await fetch("/admin/state",{cache:"no-store"});if(e.status===401){location.reload();return}if(!e.ok)throw new Error("Не удалось загрузить данные администратора");const i=await e.json();u&&JSON.stringify(u)===JSON.stringify(i)||(u=i,v.shikiOrigin=u.shikiOrigin||v.shikiOrigin,V())}async function m(e,i,r){try{return u=await z(e,i),r&&w(r),V(),!0}catch(l){return l.code===401?location.reload():w(l.message),!1}}function V(){g==null||g.unmount(),g=null;const{settings:e,users:i,totals:r,requests:l,app:n,tmdb:c,admin:a}=u,s=i.filter(t=>t.effective!=="direct"&&!t.blocked).length;O().innerHTML=`
    <div class="page-head adm-heading"><h1 class="page-title">Администрирование</h1>
      <p class="page-sub">Управление доступом, подключениями и трафиком сервера.</p></div>
    ${n?"":'<div class="adm-alert"><b>Сначала укажите приложение Shikimori</b><span>Без него никто не сможет войти в Yoru. Откройте раздел «Приложение Shikimori».</span></div>'}

    <dl class="adm-stats" aria-label="Сводка сервера">
      <div><dt>Пользователи</dt><dd>${i.length}</dd></div>
      <div><dt>С видео через сервер</dt><dd>${s}</dd></div>
      <div><dt>Трафик сегодня</dt><dd>${y(r.today)}</dd></div>
      <div><dt>Трафик за месяц</dt><dd>${y(r.month)}</dd></div>
    </dl>

    <div class="settings">
      <section class="set-card">
        <h2>Пользователи</h2>
        <p class="set-lead">Видео «напрямую» вообще не нагружает сервер. «Запасной через сервер» включается, только когда CDN не отдал видео. «Через сервер» — каждая серия 1080p проходит через VPS целиком, примерно 0,5–0,7 ГБ.</p>
        <div class="adm-users">${i.map(re).join("")||'<p class="set-note">Пользователи появятся здесь после первого входа.</p>'}</div>
      </section>

      <section class="set-card">
        <h2>Доступ</h2>
        <div class="choice" role="radiogroup" aria-label="Кто может войти">
          ${[["invite","По списку","Войти могут только ники из списка ниже"],["open","Любой аккаунт Shikimori","Кто знает адрес, тот и войдёт. Видео через сервер новичкам — по правилу ниже"]].map(([t,d,h])=>`<label class="choice-item"><input type="radio" name="admAccess" value="${t}" ${e.access===t?"checked":""}><span><b>${d}</b><small>${h}</small></span></label>`).join("")}
        </div>
        ${l.length?`<h3>Пытались войти</h3><ul class="adm-req">${l.map(t=>`<li>
            ${t.avatar?`<img src="${o(N(t.avatar,v.shikiOrigin))}" alt="">`:'<span class="acct-ph"></span>'}
            <span><b>${o(t.nickname)}</b><small>${o(R(t.at))}</small></span>
            <button class="btn primary small" type="button" data-allow="${o(t.nickname)}">Пустить</button></li>`).join("")}</ul>`:""}
        <h3>Список доступа</h3>
        <form class="inline-form" id="admAllowForm"><input class="input" id="admNick" aria-label="Ник на Shikimori" placeholder="Ник на Shikimori" autocomplete="off" spellcheck="false">
          <button class="btn primary small" type="submit">Добавить</button></form>
        <div class="adm-chips">${e.allow.length?e.allow.map(t=>`<span class="adm-chip">${o(t)}<button type="button" data-unallow="${o(t)}" aria-label="Убрать ${o(t)}">×</button></span>`).join(""):'<p class="set-note">Список пуст.</p>'}</div>
        <p class="set-note">Пришлите другу адрес Yoru. Если его нет в списке, он увидит «нет доступа», а здесь появится кнопка «Пустить».</p>
      </section>

      <section class="set-card">
        <h2>Видео через сервер</h2>
        <h3>Для новых пользователей</h3>
        <div class="choice" role="radiogroup" aria-label="Видео для новых пользователей">
          ${L.map(t=>`<label class="choice-item"><input type="radio" name="admDefault" value="${t}" ${e.defaultVideo===t?"checked":""}><span><b>${x[t][0]}</b><small>${x[t][1]}</small></span></label>`).join("")}
        </div>
        <h3>Дневной лимит на человека</h3>
        <form class="inline-form" id="admCapForm"><input class="input" id="admCap" aria-label="Дневной лимит, ГБ" type="number" min="0" step="0.5" inputmode="decimal" value="${+(e.dailyCapMB/1024).toFixed(2)}"><span class="adm-unit">ГБ в день</span>
          <button class="btn primary small" type="submit">Сохранить</button></form>
        <p class="set-note">Сколько видео один человек может прогнать через сервер за сутки (по UTC). 0 — без лимита. Когда лимит кончился, видео через сервер перестаёт грузиться до следующего дня, а напрямую — продолжает. Субтитры в лимит не входят.</p>
      </section>

      <section class="set-card">
        <h2>Приложение Shikimori</h2>
        <p class="set-lead">Через него все входят в Yoru. Зарегистрируйте его на Shikimori с правом <b>user_rates</b>. Адрес возврата в настройках приложения на Shikimori должен быть ровно таким:</p>
        <span class="copy-line"><code id="admRu">${o(u.redirectUri)}</code><button class="btn ghost small" type="button" data-copy="admRu">Копировать</button>
          <a class="btn ghost small" href="${o(v.shikiOrigin)}/oauth/applications" target="_blank" rel="noopener">Мои приложения ${C.ext}</a></span>
        ${n?`<p class="set-note">Сейчас: <b>${o(n.name)}</b>, Client ID <code>${o(n.client_id)}</code>, права ${o(n.scopes.join(", "))}.</p>`:""}
        ${n&&n.fromEnv?'<p class="set-note">Задано переменными окружения SHIKIMORI_CLIENT_ID и SHIKIMORI_CLIENT_SECRET — меняйте их там.</p>':`
        <details class="set-more" ${n?"":"open"}><summary>${n?"Заменить приложение":"Указать приложение"}</summary>
          <form class="app-form" id="admAppForm">
            <label class="field"><span>Название приложения</span><input class="input" name="app_name" value="${o(n&&n.name||"Yoru")}" autocomplete="off"><small>Как на Shikimori: оно передаётся как User-Agent.</small></label>
            <label class="field"><span>Client ID</span><input class="input" name="client_id" value="${o(n&&n.client_id||"")}" autocomplete="off" spellcheck="false" required></label>
            <label class="field"><span>Client Secret</span><input class="input" name="client_secret" type="password" autocomplete="off" spellcheck="false" placeholder="${n?"Оставьте пустым, если Client ID тот же":""}"></label>
            <fieldset class="scopes"><legend>Права приложения</legend>
              <label><input type="checkbox" checked disabled> Список аниме <code>user_rates</code></label>
              <label><input type="checkbox" name="messages" ${n&&n.scopes.includes("messages")?"checked":""}> Уведомления Shikimori <code>messages</code> — только если Shikimori дал отметить это право</label>
            </fieldset>
            <div class="set-actions"><button class="btn primary small" type="submit">Сохранить</button></div>
            <p class="set-note">После замены всем, возможно, придётся войти заново.</p>
          </form></details>`}
      </section>

      <section class="set-card">
        <h2>TMDB: баннеры и логотипы</h2>
        <p class="set-lead">С ключом TMDB пользователи смогут выбрать баннеры «как на AniScroll» (чистые кадры без надписей), а плеер покажет логотип названия тайтла.</p>
        ${c.fromEnv?'<p class="set-note">Ключ задан переменной TMDB_API_KEY.</p>':`
        <form class="inline-form" id="admTmdbForm"><input class="input" id="admTmdb" aria-label="Ключ TMDB" type="password" autocomplete="off" spellcheck="false" placeholder="${c.configured?`Сохранён (${o(c.hint)}). Введите новый, чтобы заменить`:"API Key или API Read Access Token"}">
          <button class="btn primary small" type="submit">Проверить и сохранить</button>${c.configured?'<button class="btn ghost small" type="button" id="admTmdbDel">Убрать</button>':""}</form>
        <p class="set-note">Ключ бесплатный: зарегистрируйтесь на <a href="https://www.themoviedb.org/signup" target="_blank" rel="noopener">themoviedb.org ${C.ext}</a> и откройте <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener">Настройки → API ${C.ext}</a>. Подойдёт и короткий «API Key», и длинный «Read Access Token». Ключ хранится только на сервере.</p>`}
      </section>

      <section class="set-card">
        <h2>Вход администратора</h2>
        <p class="set-lead">Логин <b>${o(a.login||"")}</b>. Активных входов в панель: ${a.sessions}.</p>
        ${a.fromEnv?'<p class="set-note">Логин и пароль заданы переменными YORU_ADMIN_LOGIN и YORU_ADMIN_PASSWORD — меняйте их там и перезапустите сервер.</p>':`
        <form class="app-form" id="admPwForm">
          <label class="field"><span>Текущий пароль</span><input class="input" name="current" type="password" autocomplete="current-password" required></label>
          <label class="field"><span>Новый логин</span><input class="input" name="login" value="${o(a.login||"")}" autocomplete="username" minlength="3"></label>
          <label class="field"><span>Новый пароль</span><input class="input" name="password" type="password" autocomplete="new-password" minlength="10" required><small>От 10 символов. Остальные входы в панель закроются.</small></label>
          <div class="set-actions"><button class="btn primary small" type="submit">Сменить</button></div>
        </form>`}
        ${a.sessions>1?'<div class="set-actions"><button class="btn ghost small" type="button" id="admOthers">Выйти на других устройствах</button></div>':""}
      </section>
    </div>`,ce([["users",`${i.length} ${i.length===1?"пользователь":"пользователей"}${l.length?` · ${l.length} ждут доступа`:""}`],["access",`${e.access==="open"?"Любой аккаунт Shikimori":"По списку"} · в списке ${e.allow.length}${l.length?` · заявок ${l.length}`:""}`],["video",`Новым — ${_[e.defaultVideo].toLowerCase()} · лимит ${e.dailyCapMB?y(e.dailyCapMB*1048576)+" в день":"не задан"}`],["app",n?`${n.name}, права ${n.scopes.join(", ")}`:"Не задано — войти никто не сможет"],["tmdb",c.configured?`Ключ задан${c.fromEnv?" в переменных окружения":""}`:"Ключ не задан"],["admin",`Логин ${a.login||""}`]]),de()}let g=null;function ce(e){const i=p(".settings"),r=[...i.children].map((c,a)=>({element:c,id:e[a][0],hint:e[a][1],title:c.querySelector("h2").textContent})),l=document.createElement("div");l.className="set-layout adm-layout";const n=document.createElement("div");n.className="adm-nav-mount",i.before(l),l.append(n,i),g=F(ne,{sections:r}),g.mount(n)}function re(e){const i=[e.blocked?'<span class="adm-tag rose">заблокирован</span>':"",!e.blocked&&!e.allowed?'<span class="adm-tag rose">нет в списке доступа</span>':"",e.anime365?"":'<span class="adm-tag">нет токена Anime365</span>',e.shiki?"":'<span class="adm-tag">Shikimori отключён</span>'].join(""),r=e.video==="default"?`По умолчанию: ${_[e.effective]}`:_[e.video];return`<div class="adm-user${e.blocked?" is-blocked":""}">
    ${e.avatar?`<img src="${o(N(e.avatar,v.shikiOrigin))}" alt="">`:'<span class="acct-ph"></span>'}
    <div class="adm-who"><b><a href="${o(v.shikiOrigin)}/${encodeURIComponent(e.nickname)}" target="_blank" rel="noopener">${o(e.nickname)}</a></b>
      <small>${o(R(e.lastSeen))}${e.sessions?` · устройств: ${e.sessions}`:""}</small><span class="adm-tags">${i}</span></div>
    <div class="adm-traffic"><b>${y(e.today)}</b><small>сегодня</small><b>${y(e.month)}</b><small>за месяц</small></div>
    <button class="dd adm-lvl lvl-${e.effective}" type="button" data-lvl="${o(e.id)}" aria-label="Видео через сервер для ${o(e.nickname)}"><span>${o(r)}</span>${ie}</button>
    <button class="icon-btn adm-more" type="button" data-more="${o(e.id)}" aria-label="Действия с ${o(e.nickname)}">${le}</button>
  </div>`}function de(){const e=a=>u.users.find(s=>s.id===a);f("[data-lvl]").forEach(a=>a.onclick=()=>{const s=e(a.dataset.lvl);M(a,{width:300,html:[["default",`По умолчанию (${_[u.settings.defaultVideo]})`,"Как выбрано для новых пользователей"],...L.map(t=>[t,x[t][0],x[t][1]])].map(([t,d,h])=>`<button class="pop-item pop-2l" type="button" role="option" data-v="${t}" aria-selected="${s.video===t}"><b>${o(d)}</b><small>${o(h)}</small></button>`).join(""),onPick:t=>m("/admin/user",{id:s.id,video:t},`${s.nickname}: ${t==="default"?"по умолчанию":_[t].toLowerCase()}`)})}),f("[data-more]").forEach(a=>a.onclick=()=>{const s=e(a.dataset.more),t=[["kick","Выйти на всех устройствах"],["reset","Обнулить счётчик трафика"],["block",s.blocked?"Разблокировать":"Заблокировать"],["forget","Удалить из Yoru","danger"]];M(a,{width:260,className:"pop-menu",html:t.map(([d,h,I])=>`<button class="pop-item${I?" "+I:""}" type="button" role="option" data-v="${d}" aria-selected="false">${o(h)}</button>`).join(""),onPick:d=>{d==="kick"&&m("/admin/user",{id:s.id,kick:!0},"Сессии завершены"),d==="reset"&&m("/admin/user",{id:s.id,resetTraffic:!0},"Счётчик обнулён"),d==="block"&&m("/admin/user",{id:s.id,blocked:!s.blocked},s.blocked?"Разблокирован":`${s.nickname} заблокирован`),d==="forget"&&me(s)}})}),f('input[name="admAccess"]').forEach(a=>a.onchange=()=>m("/admin/settings",{access:a.value},a.value==="open"?"Вход открыт для любого аккаунта Shikimori":"Вход только по списку")),f('input[name="admDefault"]').forEach(a=>a.onchange=()=>m("/admin/settings",{defaultVideo:a.value},"Правило для новых пользователей сохранено")),p("#admCapForm").onsubmit=a=>{a.preventDefault(),m("/admin/settings",{dailyCapMB:Math.round((+p("#admCap").value||0)*1024)},"Лимит сохранён")},p("#admAllowForm").onsubmit=a=>{a.preventDefault();const s=p("#admNick").value.trim();s&&m("/admin/allow",{nickname:s},`${s} добавлен в список`)},f("[data-allow]").forEach(a=>a.onclick=()=>m("/admin/allow",{nickname:a.dataset.allow},`${a.dataset.allow} может войти`)),f("[data-unallow]").forEach(a=>a.onclick=()=>m("/admin/allow",{nickname:a.dataset.unallow,remove:!0},"Убран из списка")),f("[data-copy]").forEach(a=>a.onclick=()=>navigator.clipboard.writeText(p("#"+a.dataset.copy).textContent).then(()=>w("Скопировано"),()=>w("Скопируйте адрес вручную")));const i=p("#admTmdbForm");i&&(i.onsubmit=async a=>{a.preventDefault();const s=p("#admTmdb").value.trim();if(!s)return;const t=i.querySelector("button");t.disabled=!0,t.textContent="Проверяем…",await m("/admin/settings",{tmdbKey:s},"Ключ TMDB сохранён")||(t.disabled=!1,t.textContent="Проверить и сохранить")});const r=p("#admTmdbDel");r&&(r.onclick=()=>m("/admin/settings",{tmdbKey:""},"Ключ TMDB убран"));const l=p("#admPwForm");l&&(l.onsubmit=a=>{a.preventDefault();const s=new FormData(l);m("/admin/password",{current:s.get("current"),login:s.get("login"),password:s.get("password")},"Логин и пароль изменены")});const n=p("#admOthers");n&&(n.onclick=()=>m("/admin/logout-all",{},"Другие входы в панель закрыты"));const c=p("#admAppForm");c&&(c.onsubmit=a=>{a.preventDefault();const s=new FormData(c);m("/admin/app",{app_name:s.get("app_name"),client_id:s.get("client_id"),client_secret:s.get("client_secret"),messages:!!s.get("messages")},"Приложение сохранено")})}function me(e){w(`Удалить ${e.nickname}? Его токены и счётчики сотрутся`,{label:"Удалить",run:()=>m("/admin/user",{id:e.id,forget:!0},`${e.nickname} удалён`)})}const pe={key:0,class:"adm-error",role:"alert"},ue={id:"view",tabindex:"-1"},he={__name:"AdminApp",setup(e){const i=B("");let r=!1;async function l(){if(!r){r=!0,i.value="";try{await oe()}catch(c){i.value=c.message||"Не удалось загрузить панель"}finally{r=!1}}}function n(){var c;document.visibilityState==="visible"&&!document.querySelector(".pop:not([inert])")&&!((c=document.activeElement)!=null&&c.matches("input, textarea, select"))&&l()}return G(()=>{l(),document.addEventListener("visibilitychange",n)}),W(()=>document.removeEventListener("visibilitychange",n)),(c,a)=>($(),k(T,null,[a[0]||(a[0]=Q('<header class="adm-bar"><span class="logo"><img class="logo-mark" src="/logo.svg" alt="" width="34" height="37"><span class="logo-t">Yoru</span></span><div class="adm-bar-actions"><a class="btn ghost small" href="/" target="_blank" rel="noopener">Открыть Yoru</a><a class="btn ghost small" href="/admin_panel/logout">Выйти</a></div></header>',1)),i.value?($(),k("div",pe,[b("p",null,S(i.value),1),b("button",{class:"btn ghost small",type:"button",onClick:l},"Повторить")])):X("",!0),A(b("main",ue,null,512),[[E(Z)]]),a[1]||(a[1]=b("div",{id:"toasts",class:"toasts","aria-live":"polite"},null,-1))],64))}};F(he).mount("#app");
