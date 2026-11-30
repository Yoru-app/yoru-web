# TASK

Миграция Vue 3 + Vite на Nuxt 4 с гибридным рендерингом, без Git и деплоя. Согласование канонических путей получено от координатора после baseline.

# STATUS

## Доработка после ревью, карточка № 13

Отказ анонимных metadata воспроизведён до исправления: при действующей синтетической сессии `/anime/700` отвечал HTTP 502 вместо интерфейса. Теперь ошибки публичного upstream и таймаут дают HTTP 200 с локальным fallback и запуском прежнего интерфейса/плеера; подтверждённый 404 остаётся 404, 401/403 серверной проверки доступа не превращаются в fallback. Публичный cache loader по-прежнему не получает credentials. На fake upstream проверены cold 503 (fallback за 32 мс), cold timeout (10020 мс при лимите fetch 10 секунд), последующее восстановление того же ID без закэшированной ошибки. У `useFetch` отключён автоматический повтор: раньше один timeout занимал около 20025 мс из-за retry, теперь около 10020 мс; это одиночные локальные замеры.

У каталога один источник адресного состояния: `applyCatalogLocation()` нормализует query/page и увеличивает revision только при фактическом изменении маршрута. UI меняет фильтр через router с удалением page; изменения, пришедшие из router, обратно его не переписывают. Компонент загружает список по revision и использует локальный cursor для infinite scroll. В Orca проверены page=2, page=1, Back/Forward, смена сортировки с page=2 на page=1, append следующей страницы: 30 + 2 карточки. Пять переходов дали ровно пять browser list-запросов, три уникальных upstream GraphQL-запроса благодаря существующему backend cache; начальная выдача каталога использовала SSR snapshot без повторного list-запроса.

SSR shell остаётся видимым до `data-ready` соответствующего legacy view; готовность карточки/эпизода привязана к ID, каталога — к полному адресу. Клиентский слой до этого момента имеет layout, но скрыт, поэтому ни пустого промежутка, ни одновременного видимого дублирования нет. Безопасный однократный handoff использует только совместимые публичные поля каталога на том же pathname/query/page/фильтрах/limit=30; расширенные данные карточек и персональные запросы продолжают загружаться отдельно. Client navigation не запускает лишний фоновый `useFetch` метаданных.

Измерено через отдельный loopback proxy на 55369, который внедряет DOM-наблюдатель. Контрольный режим эмулирует два прежних дефекта: раннее снятие SSR при монтировании legacy wrapper и отключённый handoff; production-файлы он не меняет. На одной синтетической странице каталога контроль дал 1202.6 мс без видимого SSR/готового legacy контента и два начальных GraphQL-запроса (список + жанры), исправленный режим — 0 мс обнаруженного провала и один запрос жанров, с одной отметкой повторного использования SSR. Это контролируемое воспроизведение прежнего поведения, а не сохранённый бинарник до ревью; одиночный прогон не доказывает ускорение всего приложения и не измеряет реальные LCP/INP.

`/favorites` теперь отдельная CSR-коллекция Yoru, без связи с «Запланировано». Реализованы `/me/favorites` GET/POST/DELETE, идемпотентное добавление/удаление, проверка ID, лимит 1000, atomic штатный `writeJson('favorites.json')`, серверная сессия/права и SameOrigin/X-Yoru для изменений. Ключ хранилища — ID текущего аккаунта из серверной сессии; клиент не выбирает владельца. Страница, кнопка в карточке и ссылки в обеих существующих навигациях работают с этим API. Никаких внешних scopes/мутаций и миграции запланированного списка нет.

Используются Nuxt 4.5.2, Nitro 2.14.0, Vue 3.5.44, Vue Router 5.6.0 (зависимость актуальной ветки Nuxt), npm с package-lock.json. Штатно: `npm ci`, `npm run build`, `npm start`; прежние значения по умолчанию — `127.0.0.1:5366`. Docker адаптирован к серверной `.output`, запускает тот же wrapper. Dev: `npm run dev`.

| Фактический URL | Режим и доказательство |
| --- | --- |
| `/` | SSR публичного списка метаданных, названия и описание присутствуют в raw HTML |
| `/anime/1`, `/anime/2` | SSR соответствующей карточки; отдельные cache keys |
| `/catalog?kind=tv&page=2` | SSR с query фильтра/страницы, запрос upstream при каждом HTML-запросе |
| `/watch/1/101` | SSR названия аниме, номера серии из Anime365 и состояния наличия переводов; video/iframe в raw HTML отсутствуют |
| `/search?q=Fixture` | CSR, прежний клиентский API поиска; `/catalog?q=…` перенаправляется сюда |
| `/library`, `/library/history`, `/library/planned`, `/settings`, `/settings/SECTION`, `/notifications` | CSR, без персональных данных в SSR payload |
| `/history` | адресный алиас библиотеки истории |
| `/favorites` | отдельная CSR-коллекция избранного Yoru, персональные элементы отсутствуют в HTML/payload |
| `/schedule`, `/row-KEY`, `/cont-AID-N` | сохранены прежние клиентские сценарии |
| `/admin_panel`, `/admin_panel/*` | CSR после прежнего серверного admin guard; без сессии выдаётся прежняя форма входа |
| `/login`, `/logout`, `/auth/shikimori/login`, `/oauth/shikimori` | прежние серверные auth handlers; возврат к deep link, query и hash проверен на fake OAuth |
| `/api/*`, `/shiki/*`, `/shiki-gql`, `/me/*`, `/api/sync`, `/fwd`, `/img`, `/art`, `/tv/pair` | прежние обработчики и контракты, проверка прав остаётся серверной |
| Информационные страницы / SSG | Неприменимо: таких публичных страниц не было, страницы не добавлялись |

Старые `/#anime-ID`, `/#watch-AID-EID`, `/#catalog`, `/#cont-AID-N`, `/#row-KEY`, `/#library/TAB`, `/#settings/SECTION` остаются рабочими через адаптер к file-based pages. Hash не передаётся серверу: первая выдача старой ссылки содержит SSR главной, после загрузки браузер открывает каноническую карточку. Для SSR конкретной карточки на первом HTTP-запросе нужен канонический адрес.

Существующий интерфейс, настройки, бизнес-логика и настоящий плеер переиспользуются в `LegacySite.client.vue`. SSR-компонент показывает метаданные до готовности соответствующего клиентского содержимого, затем его заменяет прежний интерактивный интерфейс. Это переходная архитектура: полное дерево старых компонентов ещё не переведено на universal Vue.

HTML всегда `private, no-store`; в routeRules нет общего HTML-кэша. Новый Nitro cache loader получает только анонимные публичные `/api/animes` и `/api/animes/:id` с allowlist полей, без cookies/Authorization/токенов. TTL — 60 секунд, SWR: после истечения возвращаются предыдущие успешные данные и запускается обновление; при ошибке обновления последние успешные данные могут оставаться устаревшими до успешного запроса. Ошибки cold upstream не сохраняются. SHA-256 ключ включает origin, ID и нормализованные значимые query; эпизодные данные берутся отдельно под пользовательской сессией и не кэшируются. Каталог обходит общий data cache. Старые API-прокси не подключены к новому кэшу.

# FILES

- `nuxt.config.ts`, `tsconfig.json`, `package.json`, `package-lock.json`: Nuxt, зависимости, routeRules, сборка, типизация.
- `scripts/start.mjs`, `Dockerfile`, `.dockerignore`, `.gitignore`: штатный запуск и артефакты.
- `server.js`: экспорт существующего handler, передача разрешённых HTML-путей Nitro, сохранение next/query/hash при входе; API и потоковая логика сохранены.
- `server/middleware/00-legacy.ts`: guard и прежний backend перед Nitro renderer/API.
- `server/utils/metadata.ts`, `server/api/metadata/index.get.ts`, `server/api/metadata/[id].get.ts`: SSR-safe публичные поля и Nitro SWR.
- `app/app.vue`, `app/error.vue`, `app/components/PageMetadata.vue`, `app/components/LegacySite.client.vue`, `app/components/LegacyAdmin.client.vue`: SSR и клиентские границы.
- `app/pages/index.vue`, `app/pages/catalog.vue`, `app/pages/anime/[id].vue`, `app/pages/watch/[aid]/[eid].vue`, `app/pages/[...slug].vue`: маршруты.
- `app/plugins/navigation.client.ts`, `src/routes.js`, `src/App.vue`, `src/CatalogPage.vue`: совместимость ссылок, query, поиска и страницы каталога.
- После ревью также изменены `src/catalog.js`, `src/ssr-bridge.js`, `public/js/shiki.js`, `src/TitlePage.vue`, `src/WatchPage.vue`: единое адресное состояние, однократный SSR handoff и признаки готовности.
- `src/favorites.js`, `src/FavoriteButton.vue`, `src/FavoritesPage.vue`, `src/AppNavigation.vue`, `src/NavItem.vue`, `src/studio/StudioNavigation.vue`, `server.js`: отдельное избранное и его API/навигация.
- `tests/review-api.mjs`, `tests/review-browser.mjs`, `tests/handoff-measure.mjs`, обновлённый `tests/hybrid-smoke.mjs`: отказ/восстановление, избранное, каталог, infinite scroll и контролируемое измерение handoff. Fixture runner проверяет, что нужные порты свободны, и отказывается запускаться поверх чужого процесса.
- `tests/hybrid-smoke.mjs`, `tests/browser-smoke.mjs`: синтетический upstream, отдельные сессии, HTTP и Orca regression.
- `docs/superpowers/plans/2026-11-30-nuxt-hybrid.md`, этот отчёт и ссылка в `README.md`.

Исходные затронутые файлы сохранены в `.migration-baseline/original/`; App.vue и CatalogPage.vue восстановлены в backup обратным применением точечных изменений. Старый `dist` сохранён; baseline собран отдельно в `.migration-baseline/build`. Для ручного отката восстановить одноимённые оригиналы (Vue-файлы — в `src/`), удалить добавленные Nuxt-файлы, затем `npm ci`; данные пользователей не переносить и не удалять. `npm run build:legacy` остаётся доступным для сравнения.

# TESTS

После ревью выполнены `npm run build` (production), `npm run typecheck`, `npm test`, `node tests/hybrid-smoke.mjs --serve`, `node tests/browser-smoke.mjs`, `node tests/review-browser.mjs`, `node tests/review-api.mjs`, `node tests/handoff-measure.mjs --control`, `node tests/handoff-measure.mjs` — exit 0. Результаты — `.migration-baseline/review-build.log`, `review-browser.json`, `review-api.json`, `handoff-control.json`, `handoff-fixed.json`. API-проверка избранного покрывает отсутствие/блокировку сессии, CSRF, невалидный ID, add/repeat/delete, два аккаунта, запись файла и отсутствие элементов в CSR HTML. Проверка `node tests/review-api.mjs --verify-restart` после перезапуска исключительно собственного fixture runner также завершилась exit 0: элемент 804 сохранился для первого аккаунта, отсутствовал у второго и был удалён тестом; результат в `review-restart.json`. Все fixture-сервисы после проверок остановлены.

Изначально scripts тестов и типизации отсутствовали. Выполнены:

1. `npm run build -- --outDir .migration-baseline/build` до миграции: exit 0, 294 модуля, Vite 6.4.5.
2. `node tests/hybrid-smoke.mjs --baseline`: старый production bundle и прежний server.js, изолированный DATA_DIR, loopback 55366.
3. `npm run build`: Nuxt server production build, `.output/server/index.mjs`; лог `.migration-baseline/build.log`.
4. `npm run typecheck`: exit 0.
5. `npm test` / `node tests/hybrid-smoke.mjs --serve`: собранный production server через штатный wrapper, loopback 55367, fake upstream 55368. Проверены SSR, CSR, отсутствие плеера и токенов в HTML, private/no-store, отдельные карточки/фильтры, отсутствие кэша ошибок, запрет прямого и прогретого доступа без сессии/заблокированному пользователю, admin login/API, API Anime365, запись/чтение/изоляция прогресса, CSRF, запись/изоляция списка «Запланировано», 404.
6. При работающем `--serve`: `node tests/browser-smoke.mjs` — Orca, hash+query → canonical, настоящий video после загрузки JS, программная смена эпизода, Back/Forward, поиск, библиотека, полный synthetic OAuth с возвратом к сохранённой hash-ссылке. Результат `.migration-baseline/browser.json`.

Все тестовые данные и токены синтетические. Отчёты `.migration-baseline/before.json` и `after.json` содержат raw HTML size, TTFB и счётчики upstream без значений access_token. Cookie/Authorization не выводятся в отчёт.

Исторический замер первого этапа миграции: сопоставимый одиночный loopback-прогон (без искусственного замедления сети): до — главная 1119 байт, cold/warm 6.01/1.52 мс; карточка через hash 1119 байт, 1.19/1.41 мс, в обоих случаях данных аниме в HTML нет. После — главная 2926 байт, cold/warm 154.09/10.44 мс; карточка 2706 байт, 12.12/3.82 мс, данные уже в HTML. После доработки повторный прогон в after.json: главная 3220 байт и 149.43/7.33 мс, карточка 2979 байт и 10.37/4.02 мс. SSR увеличил TTFB относительно пустой оболочки; ускорение пользовательских метрик этим замером не доказано. На два HTML-запроса главной/карточки и второй аккаунт приходится один публичный upstream fetch на ключ; каталог — два fetch на два HTML-запроса. Старый клиент продолжает получать расширенные данные для интерактивного UI, поэтому полной дедупликации SSR/CSR запросов пока нет.

# ISSUES

- Реальные аккаунты и production upstream не использовались. Анонимная доступность API Shikimori в целевой сети не проверена; при отказе public metadata SSR отдаёт локальный fallback под прежней авторизацией, без подстановки пользовательских токенов в общий cache loader и без ослабления auth.
- В fixture нет реального видео/переводов: проверены монтирование настоящего плеера, состояние «переводов нет», навигация и API прогресса; декодирование, HLS/CDN и длительное воспроизведение не проверены. Исходные провайдеры и права не менялись.
- Проверено initial miss/hit; ожидание TTL 60 секунд и авария при фоновой SWR-перезагрузке отдельно не моделировались.
- Dockerfile адаптирован, контейнерная сборка/запуск не выполнялись.
- Сборка сообщает предупреждения Nuxt `css.devSourcemap` и существующего CSS `calc(min(...))`; сборка завершается успешно. Для Vite 8 на Windows добавлено единообразное external-разрешение unctx, устраняющее ошибку абсолютного helper import.
