# Yoru Account — HTTP-контракт для клиентов (Web, Desktop, TV, Mobile)

Режим: Web (Vue/Vite) + сервер Node HTTP (`server.js` + `server/account.js`).
Все ответы — JSON (`application/json; charset=utf-8`), если не указано иное.
Все ошибки имеют форму `{ "error": "<текст>" }` (или `{ "status": "<state>" }` для ТВ).

## Общие правила

- **Cookie-сессия Yoru**: `yoru_v3_s` (HttpOnly, SameSite=Lax, Secure при HTTPS), срок 90 дней.
  Нативные и OAuth-входы используют одну и ту же cookie.
- **Записи с cookie** требуют `X-Yoru: 1` и обязательный полный `Origin` (scheme, host, port),
  совпадающий с `PUBLIC_URL` либо явно перечисленный в `YORU_TRUSTED_ORIGINS`.
  Без `PUBLIC_URL` локальная разработка использует origin сервера. Отказ — `403 {error:"forbidden"}`.
  При наличии `Authorization` пользовательская cookie не используется как запасной вход.
- **Нативные клиенты без cookie**: заголовок `Authorization: YoruDevice <deviceToken>`
  (сессия ТВ/устройства, непрозрачный токен, хранится сервером как SHA-256).
- **Legacy bearer Shikimori** (`Authorization: Bearer <shikimori-token>`) по-прежнему принимается
  для `/me/*` и `/api/sync`, но **не может** привязывать/переносить данные.
- Провайдерские секреты (Anime365) в ответах клиентам не появляются; только флаги.

---

## 1. Вход, сессия, профиль

### `GET /api/yoru/registration` (публично)
```json
{ "mode": "invite" | "open" }
```
Политика регистрации, которую применяет сервер при создании аккаунта. Гость и уже выданные
сессии от неё не зависят.

### `POST /api/yoru/register` (публично; X-Yoru + Origin)
Тело: `{ "login": "alice", "password": "…", "invite": "<код>" }`
- `login`: 3–40 символов, `[a-zA-Z0-9_.-]`, хранится в нижнем регистре.
- `password`: от 10 символов, OWASP-scrypt с уникальной солью.
- `invite`: обязателен при `mode=invite`, одноразовый.

Ответ `201`:
```json
{ "ok": true, "account": { "id": "a…", "login": "alice", "nickname": "alice", "role": "user",
  "created": 1700000000000, "blocked": false, "providers": { "shikimori": false, "anime365": false } } }
```
Ставит cookie-сессию (автовход). Ошибки:
`400` (невалидный логин/пароль), `403` (нужен/неверный/использованный код), `409` (логин занят),
`429` (лимит регистрации по IP).

### `POST /api/yoru/login` (публично; X-Yoru + Origin)
Тело: `{ "login": "alice", "password": "…" }`
`200 {ok:true, account:{…}}` + cookie-сессия.
Ошибки: `401 {error:"Неверный логин или пароль."}` (одинаково для неизвестного логина и неверного
пароля), `403` (заблокирован), `429` (лимит входа).

### `POST /logout` (X-Yoru + Origin)
Удаляет серверную сессию и cookie после сохранения. Ответ — `303 → /login`.
Legacy `GET /logout` только перенаправляет на `/login`, сессию сохраняет.
Админ использует отдельный защищённый `POST /admin_panel/logout`; его GET также не меняет состояние.

### `GET /config.json` (нужен вход Yoru)
Персональный bootstrap: `{ site, shiki, proxy, version, guest:false,
  registration, auth:{configured,loggedIn,expired,user,scope,origin},
  me:{ id, nickname, avatar, anime365, sharedAnime365, video, dailyCapMB, trafficToday, tmdb,
       account:{ id, login, role, shikimori, anime365 } } }`.
Гостю — `401`.

### `GET /public.json` (публично)
Публичный bootstrap без аккаунта: `{ site, shiki, proxy, version, guest:true, registration,
  auth:{configured, loggedIn:false, expired:true, user:null, scope:"", origin} }`.

### `GET /me/account` (вход)
```json
{ "account": { "id":"a…", "login":"alice", "role":"user",
    "providers": { "shikimori": true, "anime365": false } },
  "me": { …как в meObject… },
  "shikimori": { "id":"4242", "nickname":"…", "avatar":"…", "at":1700000000000 } | { "linked": true } | null,
  "claim": null | { "done": true, "claimed": true, "legacyKey":"4242", "at":… } }
```

### `POST /me/password` (нативный аккаунт; X-Yoru + Origin)
Тело: `{ "current": "…", "password": "новый (>=10)" }` → `200 {ok:true}`.
Отзывает другие сессии этого аккаунта. `400` при неверном текущем/коротком пароле.

### Восстановление доступа (без почты)
- Админ: `POST /admin/user/reset` `{ accountId }` → `200 { …, reset:{ login, url, token } }`.
- Клиент открывает `GET /reset?token=…` (HTML-форма) и шлёт `POST /api/yoru/reset`
  (публично; X-Yoru): `{ "token": "…", "password": "…>=10" }` → `200 {ok:true, login}`.
  Токен одноразовый, срок 24 ч, все сессии аккаунта отзываются. `400` при недействительном токене.

---

## 2. Гостевой Web

Гость (без сессии) получает `200` только на:
- `/`, `/index.html` — оболочка SPA (без личных данных);
- `/public.json`, `/api/yoru/registration`, `/auth/shikimori/status` (показывает `loggedIn:false`);
- `/art`, `/img` (публичные картинки/баннеры);
- `GET /shiki/calendar|genres|studios|animes` и `/shiki/animes/{id}` с необязательным
  `/similar|related|franchise|roles|screenshots|videos`, без произвольных вложенных путей;
- `GET /api/series|episodes|translations` и соответствующий `/{id}`, без остальных вложенных путей.

Параметры Anime365: числовые `limit, offset, seriesId, episodeId, myAnimeListId` (1–8 цифр),
`feed=recent`, `fields=id,myAnimeListId,title,numberOfEpisodes`. Shikimori: `limit,page,search,order,kind,status,season,genre,score`,
значения до 160 символов. Прочие параметры/пути анонимно получают `401`.
Гостевой обработчик не передаёт токены и не использует авторизованный кеш/общий прокси.
Ответы рекурсивно проецируются по allowlist публичных полей, неизвестные поля исключаются.
Allowlist: `data,id,name,russian,english,japanese,title,titles,kind,status,score,episodes,episodes_aired,
aired_on,released_on,duration,rating,description,descriptionHtml,description_html,synopsis,episodeInt,
episodeFull,episodeTitle,episodeType,isActive,numberOfEpisodes,myAnimeListId,seriesId,episodeId,type,
typeKind,language,authors,author,studio,season,year,next_episode_at,anime,series,episode`.
Массивы ограничены 100 элементами; изображения/остальные неизвестные поля могут отсутствовать у гостя.
Если upstream не отдаёт публичные данные, ответ `200 {data:null}` для Anime365, `200 null` для Shikimori;
клиент показывает пустое состояние. Закрытые ссылки/stream/download/access_token не возвращаются.

Всё личное/провайдерское/видео для гостя — `401`/`403`:
`/config.json`, `/me/*`, `/api/sync`, `/shiki-gql`, `/fwd`, `/api/translations/embed/*`.
Права проверяются на сервере на каждом запросе.

---

## 3. Провайдеры

### Shikimori: привязка из активной сессии
1. `POST /me/shikimori/link/start` (вход; X-Yoru) → `200 { "url": "https://shikimori.io/oauth/authorize?…", "state": "…" }`.
   State одноразовый, привязан к сессии/аккаунту, живёт 15 мин.
   Callback проверяет nonce-cookie, исходный живой SID и owner до обмена и повторно перед сохранением;
   callback URI фиксируется при старте. ID whoami принимается только как положительное безопасное целое.
   Legacy OAuth также требует исходный nonce-cookie, TTL и тот же callback URI.
2. `GET /oauth/shikimori?code=…&state=…` (callback):
   обмен кода, `whoami` даёт стабильный ID. При успехе — `303 → /settings?link=ok`
   (или `…?link=ok&claim=1`, если под этим Shikimori ID есть legacy-данные).
   Коды ошибок через редирект: `link=stale|token|noaccount|conflict`.
3. `POST /me/shikimori/unlink` (вход; X-Yoru) → `200 {ok:true}`. Аккаунт Yoru и данные сохраняются;
   снимаются привязка и токен Shikimori. Отвязка не снимает отметку о переносе.

### Shikimori: перенос legacy-данных (явное подтверждение)
`POST /me/shikimori/claim` (вход; X-Yoru) `{ "confirm": true }`
→ `200 { ok:true, claimed:true }` | `{ ok:true, claimed:false, reason:"empty"|"already"|"same" }`
| `{ ok:false, claimed:false, conflict:true, error }`.
Перенос фиксирует присвоение одним синхронным atomic-rename файла `claims.json`:
`byAccount[accountId]={legacyKey,at}`, `byLegacy[legacyKey]=accountId`. До публикации реестра
сервер сохраняет progress/prefs. Старые файлы и ключи не удаляются: аккаунт читает и пишет по стабильному
legacyKey, как и старые писатели; вторая история не создаётся. Все поля prefs, включая tombstones,
сохраняются. Присвоение переживает перезапуск процесса и unlink→relink, один аккаунт получает один
legacyKey, один legacyKey — одного владельца. Повтор возвращает `claimed:false,reason:"already"`.
`confirm` должен быть JSON boolean `true`; после чтения тела повторно проверяются сессия и неизменная привязка.
При наличии любых данных у обеих сторон —
конфликт, данные остаются у прежнего владельца. Новых аккаунтов/слияний автоматически нет.
Legacy bearer не может инициировать перенос.

### Anime365: шифрованное серверное хранилище
`POST /me/anime365` (вход; X-Yoru) `{ "token": "…" }` — токен шифруется AES-256-GCM
(ключ из `YORU_VAULT_KEY` или `data/vault.key` 0600) и в ответах/логах не появляется.
Ответ — `meObject` с `anime365: true`. Пустой токен удаляет секрет.
`POST /me/check365` `{ token? }` — проверка (`{ok, error?, code?}`), без сохранения.

Синхронизация между устройствами (сохранены прежние контракты):
`GET /me`, `GET/POST /me/progress`, `POST /me/progress/forget`, `GET /me/overview`,
`GET/POST /me/prefs`, `GET /me/check365`, `GET/POST /api/sync` (формат Yoru TV),
`GET /shiki/*`, `POST /shiki-gql`, `GET /api/*`, `GET /fwd?u=`, `GET /img?u=`, `GET /art?ids=`.

`/fwd?u=` требует действующий вход, разрешённый videoLevel и краткоживущее разрешение именно этому
аккаунту на полный URL ресурса. Разрешение на 15 минут появляется только из успешного серверного
embed-ответа; манифест выдаёт такие же разрешения на вложенные плейлисты/ключи/сегменты.
Чужой или невыданный URL — `403 {error:"resource_not_authorized"}`. После перезапуска разрешения
теряются: клиент заново запрашивает embed. Параметр `access_token` клиента в API игнорируется,
сервер использует настроенный провайдерский токен.

---

## 4. ТВ-привязка (RFC 8628-подобная)

Состояния заявки: `pending → approved → consumed` (или `denied`, `expired`). TTL 600 с,
`interval` 5 с, лимит попыток 20, лимит стартов 10/мин на IP.

### `POST /api/tv/pair/start` (публично; X-Yoru)
Тело: `{ "name": "Sony TV" }` →
```json
{ "deviceSecret":"…", "deviceCode":"…", "userCode":"ABCD2345",
  "verificationUri":"https://…/tv/pair",
  "verificationUriComplete":"https://…/tv/pair?code=ABCD2345",
  "expiresIn":600, "interval":5 }
```
`deviceSecret` — секрет этого ТВ (в QR/на странице его нет); `deviceCode` — алиас для старых клиентов.
`userCode` — публичный короткий код.
Оба verification URI строятся только из явно настроенного HTTPS `PUBLIC_URL`; иначе оба `null`.
Подмена Host не меняет QR origin. Заявки/коды активации хранятся в памяти и теряются при перезапуске.

### `GET /api/tv/pair/peek?code=…` (публично)
Только чтение: `200 {pair:{status,expiresIn}}`, `410 {status:"expired"}` если нет.
Имя, код и владелец публично не выдаются. `/tv/pair?code=…` требует cookie Yoru и показывает
имя/код для сверки; для пред-привязанной заявки чужой аккаунт получает `403`.

### Подтверждение (нужна cookie нативного аккаунта Yoru; X-Yoru + Origin)
- `POST /api/tv/pair/confirm` `{ "code": "ABCD2345" }` → `200 { ok:true, pair:{…status:"approved"} }`.
- `POST /api/tv/pair/deny` `{ "code": "…" }` → `200 { ok:true, pair:{…status:"denied"} }`.
- `POST /api/tv/pair/revoke` `{ "code": "…" }` → `200 {ok:true}`.
Ошибки: `401` (нет входа), `403`, `410` (нет/истёк/consumed), `429` (превышен лимит попыток).
YoruDevice и legacy bearer не дают полномочий confirm/deny/revoke другой заявки.
Пред-привязка, подтверждение и отказ фиксируют владельца; другой аккаунт получает `403`.

### Опрос ТВ
`POST /api/tv/pair/status`
- `{ "deviceSecret": "…" }` (алиас `deviceCode`). Любой GET получает `405 {error:"use_post"}`;
  нативным клиентам нужно перенести секрет из URL в JSON. Новые секреты в URL не поддерживаются.
- `200 { status:"pending", interval, expiresIn }` — ждать `interval`.
- `200 { status:"approved", deviceToken, deviceCode, user:{id,nickname,avatar}, capabilities:{tmdb} }`
  — **однократно**. Заявка атомарно гасится (`consumed`); второй параллельный опрос получает
  `410 {status:"consumed"}` или `{status:"consumed"}`.
- `200 { status:"denied" }`, `410 { status:"expired"|"consumed" }`.

### Отзыв сессии устройства
`POST /api/tv/device/revoke` с `Authorization: YoruDevice <deviceToken>` → `200 {ok:true}`.
После отзыва любой следующий запрос с этим токеном — `401`.
Срок device-сессии — 90 дней от создания (и явный `expires`, если есть), проверяется на каждом
запросе. Смена/сброс пароля, блокировка и kick синхронно сохраняют отзыв связанных device-сессий
до успешного ответа, включая ожидающие подтверждённые заявки. Админская сессия отдельная.

### Два направления ручного ввода
1. Код с ТВ вводится на `/tv/pair` в аккаунте: защищённая страница сверки → confirm → POST poll.
   QR ведёт на ту же страницу и использует то же подтверждение.
2. Код аккаунта вводится пультом: `POST /api/tv/activation/start {}` (cookie + X-Yoru + Origin)
   → `200 {code,expiresIn:120}`. ТВ делает публичный `POST /api/tv/pair/activate {code,deviceSecret}`
   → `200 {ok:true,pair:{userCode,status,deviceName,expiresIn}}`; код одноразовый, ошибка `410`.
   Заявка остаётся pending, poll не выдаёт токен. `GET /api/tv/activation/status` (только cookie Yoru)
   → `{pairs:[{userCode,status,deviceName,expiresIn}]}` показывает этому аккаунту ожидающие устройства.
   Тот же аккаунт открывает страницу сверки и явно подтверждает конкретное ТВ; чужому `403`.
   Одно знание короткого кода не выдаёт сессию. `/tv/pair` содержит оба Web-сценария.

---

## 5. Администрирование (отдельная аутентификация)

Вход админа — свой (`yoru_v3_adm`, `/admin_panel`, `YORU_ADMIN_LOGIN/PASSWORD` или `data/admin.json`),
не связан с аккаунтами Yoru.

`GET /admin/state` → `{ settings:{access, registration, allow, defaultVideo, dailyCapMB},
  requests, invites:[{hash,note,createdBy,created,expires,used,expired}],
  accounts:[{id,login,nickname,role,created,blocked,shikimori,anime365,claim}],
  users, totals, app, redirectUri, shikiOrigin, tmdb, admin }`.

- `POST /admin/settings { registration:"invite"|"open", access, defaultVideo, dailyCapMB, tmdbKey }`.
- `POST /admin/invites { note? }` → `{ …, created:{ code, note } }` (код показывается один раз).
- `POST /admin/invites/revoke { code|hash }`.
- `POST /admin/user/reset { accountId }` → `{ …, reset:{ login, url, token } }`.
- `POST /admin/user { id, blocked|kick|resetTraffic|forget|video }`, `POST /admin/allow`, `/admin/app`,
  `/admin/password`, `/admin/logout-all` — как прежде.

---

## Переходный контракт и совместимость

- Идентичность сессии (`sessions.json`, `devices.json`) остаётся `accountId` для Yoru и Shikimori ID для legacy.
  Ключ истории/prefs после claim берётся из `claims.json`; до claim равен идентичности сессии.
- Старые клиенты Desktop/TV/Mobile продолжают работать: `/me/*`, `/api/sync`, `Bearer` Shikimori,
  `YoruDevice`-токены и формат `deviceCode/deviceToken` сохранены.
  Обязательные изменения клиентов: POST polling с JSON вместо GET; POST logout с Origin для Web;
  `/fwd` только после получения embed этим аккаунтом, повтор embed после истечения 15 минут/перезапуска.
  Bearer Shikimori остаётся только для прежних `/me/*` и `/api/sync`; новый вход/привязка ТВ требует cookie Yoru.
- Обратимый запуск: новые файлы данных (`accounts.json`, `invites.json`, `resets.json`, `vault.key`)
  создаются отдельно; старые (`users.json`, `progress.json`, `prefs.json`, …) не переписываются,
  пока не выполнен явный перенос. Если `YORU_VAULT_KEY` не задан — ключ создаётся в `data/vault.key`
  (0600); сделайте его резервную копию, иначе сохранённые секреты не расшифруются.

## Проверки пяти замечаний ревью

Проверки выполняются `npm test` на синтетическом HTTP upstream и изолированных каталогах данных;
боевые секреты и пользовательские данные не используются. Статус каждого из пяти блокеров —
исправлен и проверен в указанной ниже границе.

| Блокер | Исправление и регрессии в tests/revision.test.js |
| --- | --- |
| Гостевой прокси и видео | Точные пути/параметры, проекция, отсутствие общего токена; guest metadata, shared provider token, media grant + manifest segments |
| OAuth, формы и cookie | Живой исходный SID/owner/nonce/TTL/URI, безопасная сериализация, POST logout; другой браузер, logout, синтетическое истечение state без cleanup, Origin и script termination |
| Claim | Один стабильный ключ и атомарный реестр; prefs-only, strict confirm, параллельный повтор, оба писателя, restart, два аккаунта, unlink→relink и tombstones |
| ТВ | POST poll, минимальный peek, cookie-only полномочия, оба направления, доверенный HTTPS QR; manual activation/Web page, отказ, истечение, чужой владелец, consumed/repeat |
| Device-сессии | Срок на каждом запросе, синхронный отзыв; password change/reset/kick/block, expired token и revoke→restart |

Границы проверки: это один серверный процесс, реестр не предназначен для нескольких одновременных
процессов с общим DATA_DIR; atomic rename проверяет восстановление после перезапуска процесса,
не моделирует отказ диска/питания. Нативные клиенты не изменены; живые OAuth/провайдеры не проверялись.

Проверено 2026-12-01: `npm test` — 39/39 (22 прежних и 17 новых), `npm run build` — exit 0,
`node --check server.js` и `node --check server/account.js` — exit 0. В Orca browser проверены
вход/регистрация на синтетике и страница обоих направлений ТВ; кнопка активации работает,
мобильный экран 390×844 без переполнения, console без ошибок. Docker CLI в среде отсутствует,
контейнерный запуск не проверялся. По правилам репозитория обновлён локальный граф graphify-out.
