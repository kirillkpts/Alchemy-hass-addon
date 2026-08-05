# Alchemy — аудит webapp, 2026-08-04

> `Baseline` и первоначальные scores ниже — снимок до локальных исправлений.
> Для текущего состояния используйте раздел `Final local UI/UX audit recheck —
> 2026-08-05` и последующий `Live verification after visual polish deploy —
> 2026-08-05`; redesign-срез опубликован в live как `2.0.10`.

## Итог

**Оценка: 56/100 — Needs Work.**

Пользовательский сценарий уже понятен: выбрать рецепт, увидеть совпадение с баром,
добавить недостающий ингредиент и приготовить. Но сейчас мобильное приложение
перегружено визуально и функционально, а два обычных состояния — несуществующий
рецепт и пустой каталог — приводят к runtime-ошибкам. Первый этап должен закрыть
эти блокеры и одновременно уменьшить стоимость первого открытия на iPhone.

Аудит выполнен для 28 файлов app-исходников, `rootfs/server.mjs`, конфигурации,
локального каталога и живого адреса `https://kyryloalchemy.duckdns.org/`.
Глубокий security-аудит не выполнялся; проблемы безопасности ниже отмечены только
если они влияют на доступность, производительность или сохранность данных.

## Baseline

| Область | Наблюдение |
|---|---|
| Стек | Angular 21.0.7, PrimeNG 21.1.1, Tailwind 4.1, TypeScript strict, Vitest |
| Живой каталог | 113 коктейлей, 42 позиции инвентаря, 142 позиции каталога бутылок |
| Локальный каталог | 109 записей, 437 ингредиентов, 46 ингредиентов с пустым `name`, 0 duplicate id |
| API | `/api/cocktails` 112 KB, `/api/bar` 728 B, `/api/bottles` 28 KB; ответы 20–61 ms в текущем замере |
| Production build | main 1.10 MB raw / 195 KB estimated transfer; styles 64 KB / 8.7 KB |
| Статические изображения | 109 WebP, около 4.22 MiB; live browse наблюдал 116 изображений |
| Шрифты | Material Symbols около 14.2 MiB, Google Sans около 3.8 MiB |
| iPhone viewport | 320, 393, 430 px без document-level overflow; внутренние горизонтальные полосы есть в tabs/chips |
| Touch targets | На browse найдено 141 интерактивный элемент меньше 44 px по одной из сторон; фильтры имеют высоту 34 px |
| Проверки | `npm test`: 36/36 passed; `npm run build:addon`: passed |
| Ограничение checkout | `.git` отсутствует; изменения находятся в текущей папке, Git diff недоступен |

## Category scores

| Категория | Score | Главная причина |
|---|---:|---|
| Accessibility | 43/100 | menu — `span`, карточки — `div (click)`, поля в основном без label, много маленьких targets |
| Performance | 57/100 | все карточки используют CSS background, service worker prefetch-ит WebP, большой TTF |
| Theming | 72/100 | аккуратная PrimeNG palette и dark mode, но много blur/gradient/glass и нет semantic token layer |
| Responsive/iPhone | 60/100 | layout не ломается на 320–430 px, но tabs/chips скроллятся, `100vh`, bottom nav перекрывает viewport |
| Anti-patterns | 68/100 | визуальная перегрузка glassmorphism, eager routes, inline background images, repeated `!important` overrides |

Расчёт: `43×0.35 + 57×0.20 + 72×0.15 + 60×0.20 + 68×0.10 = 56.05`, округлено до 56.

## Findings

### P0 — критические

Нет подтверждённых P0.

### P1 — исправить первыми

1. **Невалидный deep-link роняет экран рецепта.**
   `src/app/services/cocktail.service.ts:1011-1013`,
   `src/app/components/details/details.html:17-23`.
   `getCocktail()` обещает объект, хотя `find()` может вернуть `undefined`.
   Live `/browse/does-not-exist` оставляет пустой экран и выдаёт
   `TypeError: Cannot read properties of undefined (reading 'title')`.
    **Fix:** nullable lookup + отдельный экран «Рецепт не найден» с кнопкой в каталог.
    **Статус 2026-08-04:** закрыто; fresh local route check показывает not-found без
    console errors.

2. **Пустой ответ каталога ломает dashboard.**
   `src/app/services/cocktail.service.ts:174-180`,
   `src/app/components/dashboard/dashboard.ts:49-52`.
   `{ cocktails: [] }` считается валидным, после чего вычисляется индекс в пустом
   массиве и шаблон читает поля `undefined`.
    **Fix:** `empty/loading/error` state и безопасный fallback до обращения к полям.
    **Статус 2026-08-04:** закрыто; Dashboard random теперь computed от текущего
    signal каталога, а Home/Dashboard не показывают bundled-рецепты после `{ cocktails: [] }`.

3. **Мобильное меню недоступно как контрол.**
   `src/app/common/parent/parent.html:92-95`.
   Иконка `menu` — кликабельный `span`, без focus, роли и accessible name; dashboard
   и часть навигации на iPhone фактически скрыты от клавиатуры и screen reader.
    **Fix:** обычная кнопка с `aria-label`, `aria-expanded`, focus-visible и связанной nav.
    **Статус 2026-08-04:** закрыто; menu button и desktop/mobile nav имеют semantics и
    accessible names.

4. **Карточки рецептов не имеют клавиатурного пути.**
   `src/app/common/cocktail/cocktail.html:1-15`.
   Открытие висит на `div (click)`, а изображение — CSS background без text alternative.
    **Fix:** keyboard-accessible article/link и `<img alt="..."></img>`.
    **Статус 2026-08-04:** закрыто; card использует native button и lazy `<img alt>`.

5. **Поля и icon-only controls плохо озвучиваются.**
   `src/app/components/add-cocktail-dialog/add-cocktail-dialog.html:36-41,71-116,161-166`,
   `src/app/components/browse/browse.html:27-34`,
   `src/app/components/my-bar/my-bar.html:209-217`.
   Placeholder используется вместо стабильного label; у части close/remove кнопок
   нет понятного имени; ошибки не связаны с полем через `aria-describedby`.
    **Fix:** labels/`aria-label`, статус ошибок, одинаковые 44 px touch targets.
    **Статус 2026-08-04:** закрыто для foundation scope; поля и основные controls
    получили names и минимум 44 px.

6. **Быстрые изменения инвентаря могут сохранить устаревшее состояние.**
   `src/app/components/my-bar/my-bar.ts:124-146`,
   `src/app/services/cocktail.service.ts:372-399`.
   PUT запускается через `void`, а серверные записи не сериализуются; ответы могут
   прийти в обратном порядке и откатить более новый клик.
   **Fix:** очередь последнего состояния или последовательная запись в сервисе.

7. **Каталог рецептов неполон.**
   `public/data/cocktails.json` содержит 46 пустых имён ингредиентов из 437.
   `CocktailService` затем отбрасывает их при нормализации, поэтому подбор по бару
   может считать рецепт готовым, когда часть состава потеряна.
   **Fix:** восстановить имена по подтверждённым источникам и добавить проверку
   `BlankNames=0`; не исправлять рецепты по памяти.

8. **Пользовательские JSON-файлы пишутся напрямую.**
   `rootfs/server.mjs:169-175,947-948,996-1002`.
   Остановка процесса во время записи или быстрые параллельные PUT могут оставить
   обрезанный JSON или потерять последнее состояние.
   **Fix:** временный файл + `rename` и простая сериализация записи по файлу.

### P2 — оставшийся backlog после foundation

1. **Закрыто:** `dvh`, safe-area padding и touch-target foundation в parent/details/
   browse/my-bar/add-dialog.
2. **Закрыто:** WebP убраны из service-worker `prefetch`, изображения карточек,
   Home и Details переведены на native `<img>` с нужными loading hints.
3. `src/app/app.routes.ts:1-18`: lazy-load вторичных route components; сначала Details и MyBar.
4. **Закрыто частично:** `font-display: swap` добавлен; оценить уменьшенный icon subset
   вместо 14.2 MiB Material Symbols TTF.
5. `src/app/services/theme.service.ts:27-37`: слушать `MediaQueryList.change`, если
   пользователь не зафиксировал ручную тему.
6. `rootfs/server.mjs:55-60,490-502`: ограничить размер JSON/image payload и время
   внешнего импорта; это нужно для стабильности, не как отдельный security-аудит.
7. **Закрыто:** Vitest ограничен тестами `src/**/*.spec.ts`, build-копии больше не
   попадают в запуск.

### P3 — улучшения после стабилизации

- Свести Home и Dashboard в одну понятную стартовую поверхность: «что могу сделать
  сейчас», без двух конкурирующих входов.
- Перенести главную ценность на iPhone в два действия: «Готово сейчас» и «Докупить»;
  вторичные фильтры и редактирование каталога убрать в отдельные sheets.
- Сделать карточку рецепта компактнее: название, бокал, готовность, одна основная
  кнопка; избранное оставить вторичным action.
- Уменьшить glassmorphism/blur/градиенты и ввести 2–3 semantic surface tokens.
- Добавить системный share/copy для ингредиентов и режима вечеринки после расчёта.
- Решить, должны ли избранные рецепты быть общими для двух iPhone или оставаться
  локальными: сейчас `saved_cocktails` хранится только в `localStorage`.

## Что уже работает

- Ingress-compatible относительные API paths работают на внешнем HA URL.
- Инвентарь и каталог бутылок действительно общие для устройств через `/data` API.
- Поиск по названию/ингредиентам, подбор по бару, замены, избранное, импорт и расчёт
  порций присутствуют.
- На 320–430 px нет document-level horizontal overflow.
- Dark mode, `prefers-reduced-motion` и touch-specific animation reduction уже есть.

## Первая цель и acceptance

**Цель:** сделать первый iOS-first foundation package Alchemy устойчивым: невалидные
состояния не роняют UI, основная мобильная навигация и карточки доступны с клавиатуры/
assistive tech, а каталог не тянет все изображения на первом открытии.

Acceptance:

- `/browse/does-not-exist` показывает понятный not-found экран без console error;
- пустой `/api/cocktails` показывает empty state без console error;
- mobile menu — button с focus/keyboard/aria state;
- recipe card открывается клавишами и имеет image alt;
- browse search, add dialog и inventory actions имеют labels/accessible names;
- 320/393/430 px не имеют случайного document overflow, controls не меньше 44 px;
- WebP не входят в service-worker prefetch, карточки используют native lazy loading;
- `npm test` и `npm run build:addon` проходят.

## Статус первой цели — 2026-08-04

Первый локальный foundation package реализован. Изменены runtime guards для
несуществующего рецепта и пустого каталога, реактивная случайная подборка
Dashboard, iOS-навигация и touch targets, доступные имена форм и действий,
native lazy-loading изображений, `dvh`, параллельная загрузка cocktails/catalog
с последующей загрузкой bar и service-worker asset group для WebP.

Проверено на свежем локальном production-артефакте через браузер при viewport
393×852:

- `#/browse/does-not-exist` показывает not-found без console errors;
- карточки используют `<img loading="lazy" decoding="async">`, изображения не
  загружаются все сразу;
- menu — настоящий button с `aria-expanded`/`aria-controls`, каталог имеет
  keyboard-open path;
- document-level horizontal overflow отсутствует; интерактивные controls из
  проверенного foundation-пакета имеют минимум 44 px;
- `npm test`: 2 test files, 9 tests passed;
- `npm run build:addon`: passed, main 1.11 MB raw / 196.53 KB estimated transfer.

Финальный независимый review не нашёл P0; найденный P1 со stale random-подборкой
исправлен через computed, а замечания P2 по targets, safe-area и logo semantics
закрыты. Повторная smoke-проверка текущего build на локальном HTTP server
подтвердила: 109 lazy images, menu `false → true`, logo как link, not-found без
ошибок и открытие карточки клавишей Enter. Empty dashboard теперь зависит от
текущего signal каталога и не может показывать bundled-рецепты после
`{ cocktails: [] }`.

Последние P2 из review закрыты: поля редактирования bottle catalog получили
минимум 44 px, desktop navigation получила accessible name. Финальный build
`main-46ANS6K5.js` проверен на локальном HTTP server `4411`; внешний URL не
обновлялся.

Внешний HA URL намеренно не обновлялся: deploy не входил в запрос. Поэтому live
адрес пока показывает baseline-версию; после отдельного разрешения на deploy
нужно повторить browser acceptance и post-deploy checks. Остались отдельные
пакеты: атомарные записи inventory, лимиты внешнего импорта, исправление 46
пустых названий с подтверждёнными источниками, lazy routes, облегчение шрифтов и
продуктовый redesign.

## Порядок работы

1. Runtime guards: invalid cocktail + empty dashboard.
2. iOS/a11y foundation: menu, cards, labels, target sizes, `dvh`.
3. Image/service-worker loading.
4. Inventory write queue and atomic JSON writes.
5. Data quality: 46 blank ingredient names with source traceability.
6. Product redesign and new features only after the first five gates pass.

## Проверки baseline

```text
npm test                 # passed: 9 files, 36 tests (build copies included)
npm run build:addon      # passed: main 1.10 MB raw, styles 64 KB
Live GET /health         # 200, 135 ms
Live GET /api/cocktails  # 200, 113 records, 112087 bytes
Live GET /api/bar        # 200, 42 ingredients, 728 bytes
Live GET /api/bottles    # 200, 142 bottles, 28733 bytes
```

Deploy, `/data`, backups and persistent state were not changed.

## Live verification after user deploy — 2026-08-04

Пользователь сообщил, что deploy уже выполнен; live-проверка проведена read-only.

- `https://kyryloalchemy.duckdns.org/health` — `200`;
- `/api/cocktails` — `200`, 113 записей;
- `/api/bar` — `200`, 42 позиции;
- `/api/bottles` — `200`, 142 бутылки;
- live `main-46ANS6K5.js` имеет тот же размер и SHA-256, что и локальный финальный
  bundle;
- live `ngsw.json` содержит отдельную lazy-группу `cocktail-images` для WebP;
- после второго reload live показывает новый foundation: native menu button,
  semantic recipe cards и lazy images.

Первый reload в уже использовавшем приложение browser context показал старый bundle,
а второй reload после ожидания — новый. Это подтверждает необходимость видимого
update flow для PWA. Полная parity CSS не утверждается: live index ссылается на
`styles-VLVFY2RH.css`, локальный финальный build — на `styles-CP5E6VI4.css`;
при этом live CSS содержит `dvh`, safe-area и `font-display: swap`.

В live UI остаются продуктовые проблемы высокого приоритета: mobile filter wall
отодвигает результаты, fixed bottom navigation закрывает контент, breakpoint на
768 px слишком резко переключает layout, Dashboard перегружен hero/prose, recipe
detail не даёт явный back CTA above the fold, а Add Cocktail открывает длинную
форму вместо пошагового сценария. Подробный план: `UI-UX-REDESIGN-PLAN.md`.

Deploy, `/data`, backups и persistent state со стороны аудитора не изменялись.

## Redesign implementation started — 2026-08-04

По итогам live-аудита начат безопасный локальный Phase 0–1 без миграции `/data`:

- `/` перенаправляет в `/dashboard`, который в навигации называется `Сегодня`;
- нижняя навигация сокращена до `Сегодня / Рецепты / Мой бар` и адаптирована под
  узкий iPhone;
- добавлены PWA manifest, `viewport-fit=cover`, theme-color и iOS standalone metadata;
- `VERSION_READY` теперь показывает пользователю prompt `Обновить сейчас / Позже`;
- Dashboard стал action-first: короткий hero, статус наличия, CTA `Приготовить` и
  быстрые переходы;
- Browse больше не показывает стену spirit-фильтров на mobile/tablet без запроса;
- Recipe detail получил явный `Назад`, compact hero, статус наличия и первичный CTA.

Проверки после этого среза: `npm test` — 2 test files, 9 tests passed; `npm run
build:addon` — passed, последний локальный bundle `main-LUOTNR5M.js`, initial
estimated transfer `199.48 kB`. Live deploy этого среза не выполнялся.

Дополнительно закрыт write-race debt для сценариев с быстрыми tap на iPhone:

- client `CocktailService` сериализует inventory и bottle-catalog PUT-запросы и не
  откатывает более новый optimistic state из-за старой ошибки;
- server использует per-file write lock и atomic temp-file + rename для JSON;
- `npm test` — 2 test files, 11 tests passed;
- `node --check rootfs/server.mjs` и isolated atomic-write smoke test — passed;
- новый production build подтверждает lazy route chunks и lazy JS-группу в `ngsw.json`.

## Final local verification — 2026-08-04

- свежий локальный runtime на viewport `393x852` подтвердил новую навигацию
  `Сегодня / Рецепты / Мой бар`, progressive disclosure фильтров и три шага Add
  Cocktail `Источник → Проверка → Сохранение`;
- в Add Cocktail проверены доступное имя кнопки закрытия `Закрыть`, переход к
  preview и disabled-состояние `Сохранить коктейль` для пустого рецепта;
- `npm test` — 2 test files, 11 tests passed;
- `node --check rootfs/server.mjs` — passed;
- `npm run build:addon` — passed: initial estimated transfer `195.13 kB`, main
  bundle `main-RHXZ3VMV.js` (`199.68 kB` raw), route chunks lazy;
- свежий `dist/browser/ngsw.json`: app prefetch содержит один main bundle,
  `javascript-chunks` — `lazy/lazy`, 12 JS chunks, `cocktail-images` — `lazy/lazy`;
- собранный `index.html` содержит manifest, `viewport-fit=cover` и iOS standalone
  metadata; manifest запускает `./#/dashboard` в режиме `standalone`.

Этот срез остаётся локальным: live deploy, `/data`, backups и persistent state не
изменялись. Иконка manifest пока использует существующий `public/logo.png`; отдельный
квадратный iOS icon set — следующий визуальный polish, а не причина блокировать
текущую функциональную фазу.

## Phase 2/3 local progress — 2026-08-04

После foundation продолжена продуктовая переработка без изменения `/data`:

- `CocktailService` получил единый availability summary: `Всё есть`, `Есть
  замена`, `Нужно N`; он используется в recipe cards и discovery;
- `Рецепты` получили intent-first row: `Готово сейчас`, `Докупить 1`,
  `Избранное`, `Быстро`, при этом spirit-фильтры остались progressive disclosure;
- `Сегодня` получил quick actions `Найти рецепт / Мой бар / Добавить`, блок
  `Докупить одну вещь` и максимум четыре сохранённых рецепта;
- `Мой бар` получил три понятных состояния `Подбор / Докупить / В наличии`;
  shopping list объединяет ингредиенты по рецептам, поддерживает отметку покупки,
  копирование, Share и `В бар`;
- recipe detail получил mobile sticky CTA, progress по шагам с чекбоксами,
  копирование ингредиентов и Share; переход по `browse/:id` теперь реагирует на
  смену route params;
- меню добавило доступную Safari-инструкцию установки PWA на iPhone;
- добавлены semantic Alchemy tokens и theme-color для light/dark system mode.

Fresh local iPhone smoke на `393x852` подтвердил intent-фильтр, shopping list,
sticky recipe action, step completion, quick import dialog и install help.

Проверки этого среза: `npm test` — 2 test files, 12 tests passed; `npx tsc
--noEmit -p tsconfig.app.json` — passed; `node --check rootfs/server.mjs` —
passed; `npm run build:addon` — passed без Angular warnings. Последний bundle:
`main-T7SBHIDP.js`, initial estimated transfer `177.56 kB`; my-bar/details/browse/
dashboard остаются lazy chunks. Live deploy и persistent data не изменялись.

## Phase 6 micro-slice — 2026-08-04

- добавлен глобальный offline banner с честным описанием cache/read и повторной
  отправки изменений;
- отметки shopping list сохраняются локально на каждом iPhone;
- Add/import убран из eager Parent shell: header action открывает lazy Dashboard
  через transient query action;
- initial estimated transfer после этого уменьшился до `177.56 kB` (`main-
  T7SBHIDP.js`); fresh `393x852` smoke подтвердил header action и import dialog.

Квадратный `180x180` iOS icon asset добавлен как производный PNG из существующего
логотипа без изменения исходного `public/logo.png`; manifest и `apple-touch-icon`
теперь используют `public/icon-180.png`. Свежий production build подтвердил asset
в `dist/browser`, manifest и iOS metadata.

## Phase 6 accessibility and responsive follow-up — 2026-08-04

- Dashboard action controls переведены с PrimeNG на native HTML и доведены до
  `44px` touch target;
- общий Prime dialog close button получил `44x44`, включая Add и Calculate flows;
- mobile bottom navigation скрывается от `900px`, чтобы не дублировать desktop sidebar;
- `aria-current="page"` добавлен к трём mobile navigation links;
- добавлен общий data-error banner с retry для ошибок каталога, инвентаря и bottle
  catalog; offline smoke подтвердил открытие cached shell и recovery после retry;
- свежий browser smoke на `393x852`, `375x667` и `1280x900`: без horizontal overflow,
  нижний контент оставляет 38px clearance до fixed nav, desktop nav скрыт.

Последняя сборка: `main-H72XC4FN.js`, initial estimated transfer `177.99 kB`,
styles `76.64 kB`; `icon-180.png` — 180x180, 11847 bytes; 12 JS chunks остаются
`lazy/lazy`. Live deploy и `/data` не изменялись.

## Phase 6 correction and performance polish — 2026-08-04

- нижняя навигация перенесена из глобального fixed-overlay в flex-layout Parent:
  она занимает собственную область, не накрывает контент и скрыта на desktop;
- мобильный Dashboard hero уменьшен до `2:1` с `160px` minimum, чтобы CTA и начало
  следующей секции оставались читаемыми на коротком viewport `375x667`;
- hero image первого viewport переведено с `lazy` на native `eager` +
  `fetchpriority="high"`, чтобы не задерживать LCP;
- Material Symbols сокращены до `MaterialSymbolsRounded-subset.woff2` размером
  `56,180` bytes; старый `MaterialSymbolsRounded.ttf` исключён из runtime assets;
- свежий production build: `main-TBX7MQBV.js`, styles `styles-3XVZVVBJ.css`,
  initial estimated transfer `178.07 kB`; app prefetch, JS chunks и cocktail images
  подтверждены как `prefetch/lazy/lazy` соответственно;
- browser smoke на `393x852`, `375x667` и `1280x900`: CTA не обрезается на коротком
  viewport, horizontal overflow отсутствует, mobile nav видим только mobile, desktop
  sidebar остаётся видимым.

Live deploy, `/data` и persistent state по-прежнему не изменялись.

## Phase 2 follow-up — recommendation and inventory entry, 2026-08-04

- Dashboard recommendation теперь выбирает сначала коктейль со статусом `Готово
  сейчас`, затем рецепт с одной простой покупкой, и только потом календарную идею;
- статус hero явно различает `Готово сейчас`, `Готово с заменой`, `Докупить 1` и
  `Идея на сегодня`;
- быстрый action переименован в `Добавить в бар` и открывает My Bar сразу на вкладке
  `В наличии`; добавление рецепта осталось отдельным `Добавить рецепт`;
- добавлен unit test для приоритета готового коктейля; synthetic browser smoke с
  `Джин + Campari + Сухой вермут` подтвердил hero `Готово сейчас` и переход в
  `/my-bar` с инвентарём.

Последний quality gate: `npm test` — 13 tests passed; `npx tsc --noEmit -p
tsconfig.app.json`, `node --check rootfs/server.mjs` и `npm run build:addon` —
passed. Последний build: `main-NA25QJ4K.js`, initial estimated transfer `178.19 kB`.
Live deploy и `/data` не изменялись.

## Phase 6 theme follow-up — 2026-08-04

- `ThemeService` больше не записывает автоматический `prefers-color-scheme` выбор в
  localStorage;
- пока пользователь не сделал ручной toggle, изменения системной темы iOS применяются
  сразу через `MediaQueryList.change`; ручной toggle по-прежнему фиксирует выбор.

Quality gate после изменения: `npm test` — 13 tests passed; strict TypeScript,
`node --check rootfs/server.mjs` и `npm run build:addon` — passed. Последняя сборка
`main-VT5D2NKT.js`, initial estimated transfer `178.31 kB`. Live deploy и `/data`
не изменялись.

## Phase 4 follow-up — reversible inventory actions, 2026-08-04

- удаление ингредиента и очистка бара теперь показывают native undo action на 6 секунд;
- synthetic browser smoke подтвердил `добавить → убрать → Отменить`, восстановление
  ингредиента на server API и отсутствие mobile overflow.

Quality gate: `npm test` — 13 tests passed; strict TypeScript, `node --check
rootfs/server.mjs` и `npm run build:addon` — passed. Последняя сборка
`main-TVJ6ADGO.js`, styles `styles-QYJ7BUI7.css`, initial estimated transfer
`178.21 kB`. Live deploy и `/data` не изменялись.

Portrait/landscape follow-up на локальном runtime: `430x932`, `852x393` и
`932x430` не имеют horizontal overflow; mobile shell остаётся mobile до 900px,
desktop sidebar корректно появляется на широком landscape.

## Shared household favorites — local implementation, 2026-08-04

- добавлен relative-path API `/api/favorites` с атомарным JSON write и
  сериализацией по файлу;
- client загружает общий список при bootstrap, один раз объединяет старый
  `localStorage` cache и отправляет optimistic toggles на server;
- при недоступном endpoint локальный список сохраняется, а ошибка становится
  видимой через общий data-error banner;
- service unit test и synthetic API smoke подтвердили merge, deduplication,
  deterministic sorting и GET/PUT contract.

Это добавляет новый persistent `favorites.json`; `/data` локально не изменялся.
Перед live deploy потребуется стандартный HA backup и post-deploy проверка именно
этого файла. Последний build: `main-6Z3PGU4F.js`, initial estimated transfer
`178.71 kB`; `npm test` — 14 tests passed.

## Content integrity guard — local implementation, 2026-08-04

- `CocktailModel` и server API сохраняют число пустых ингредиентов как
  `incompleteIngredients`, не придумывая отсутствующие названия;
- availability получил отдельный status `incomplete`;
- card, Dashboard hero и Details показывают `Состав проверить`, а ready/near
  подборка не считает неполный рецепт готовым;
- local `/api/cocktails` smoke: 109 bundled records, 32 рецепта с incomplete
  marker; исходный corpus не переписывался.

Последний quality gate: `npm test` — 15 tests passed; strict TypeScript, server
syntax и `npm run build:addon` — passed. Последняя сборка `main-NGFGYUHS.js`,
initial estimated transfer `178.56 kB`. Live deploy и `/data` не изменялись.

Details browser smoke на `#/browse/aviation` подтвердил видимый `Состав требует
проверки`, предупреждение с количеством неполных ингредиентов, отсутствие
`Всё есть — можно готовить`, отсутствие data-error banner и horizontal overflow
на `393x852`.

## Source-backed recipe repair — 2026-08-04

- по `source` каждой записи проверены страницы IBA для 32 рецептов с пустыми
  названиями ингредиентов;
- заполнены все 46 потерянных названий в `public/data/cocktails.json`;
- локальная проверка теперь даёт 109 рецептов, 0 рецептов с пустым названием
  ингредиента и 0 пустых ingredient rows;
- отдельным backlog оставлена одна склеенная строка в `three-dots-and-a-dash`:
  `Allspice Saint Elizabeth15 ml Fresh Lime Juice`. Страница IBA сама отдаёт
  её без разделителя, поэтому автоматическое разделение без второго источника
  не выполнялось.

Quality gate после ремонта: `npm test` — 16 tests passed; strict TypeScript,
`node --check rootfs/server.mjs`, `git diff --check` и `npm run build:addon` —
passed. Последняя сборка `dist/browser/main-XNRMMCUQ.js`, initial estimated
transfer `178.86 kB`. Live deploy и `/data` не изменялись.

## Live recheck after local redesign work — 2026-08-04

Повторная read-only проверка live после локальной сборки подтверждает, что свежий
срез ещё не опубликован:

- `/health` — `200`;
- `/api/cocktails` — `113` записей, `/api/bar` — `42` позиции,
  `/api/bottles` — `143` позиции;
- live `/` не содержит `manifest.webmanifest`, `viewport-fit=cover` и iOS
  standalone metadata;
- `/api/favorites` пока не существует на live и возвращает HTML fallback.

Это ожидаемый baseline до отдельного deploy-разрешения. `/data` и live state не
изменялись.

## Final local UI/UX audit recheck — 2026-08-05

Повторная проверка выполнена на свежем локальном build с изолированным
synthetic runtime. Live Home Assistant не изменялся.

### Исправления, подтверждённые браузером

- amber primary CTA, включая PrimeNG `p-button` и native sticky action, теперь
  использует тёмный `surface-950` текст; прежняя комбинация amber + white не
  проходила читаемый контраст;
- на Details мобильная версия показывает одну sticky CTA: desktop inline CTA
  действительно скрыта, несмотря на display-стили PrimeNG;
- skip link больше не меняет Angular hash route: на первом Tab и Enter фокус
  переходит на `main#main-content`, URL остаётся прежним;
- мобильная кнопка `Фильтры` раскрывает `#spirit-filters` с реальным `display:flex`
  и touch-friendly высотой;
- Add Cocktail использует PrimeNG modal semantics, закрывается Escape и после
  закрытия возвращает фокус на `Добавить коктейль`; drawer получил имя close-кнопки;
- document title теперь отражает экран: `Сегодня`, `Рецепты`, `Мой бар` и имя
  рецепта с суффиксом `— Alchemy`;
- decorative Material Symbols скрыты от assistive technology; статический scan
  app templates не нашёл иконок без `aria-hidden="true"`.

### Итоговый browser smoke

- `393x852`: Dashboard, Browse, Details и My Bar без horizontal overflow;
- видимых интерактивных элементов меньше 44px по ширине или высоте не найдено;
- Browse filter panel после открытия: `display:flex`, ширина `361px`, высота
  `240px`;
- Details: inline CTA `display:none`, sticky CTA `56px` высотой и на всю ширину
  контента;
- на ширинах `900px`, `1023px` и `1024px` видна ровно одна Details CTA; breakpoint
  больше не оставляет диапазон с дублированием;
- mobile install/add dialogs имеют доступное имя, Escape path и проверенный
  focus restore;
- локальный build: initial estimated transfer `187.63 kB`, lazy chunks для
  Dashboard/Browse/Details/My Bar сохранены.

### Quality gate

`npm test -- --run` — 16 tests passed; `npx tsc --noEmit -p tsconfig.app.json`,
`node --check rootfs/server.mjs`, `git diff --check` и `npm run build:addon` —
passed. Последний bundle: `main-PNQ6NVD5.js`.

Независимый read-only review: PASS, P0/P1 WARN не осталось. Остались только
P2-ограничения: interaction smoke пока не оформлен отдельными автоматическими
UI-тестами, а физическая Safari/PWA-приёмка на двух iPhone ещё не выполнена.

### Остаточные ограничения

- физическая приёмка на iPhone 15 Pro и 17 Pro Max исключена из текущего scope;
  свежая browser-проверка выполнена на `393×852`;
- live после deploy `2.0.10`: `/api/cocktails` — 113 записей, `/api/bar` — 42,
  `/api/bottles` — 143, `/api/favorites` — 2; `/health`, index и manifest
  отвечают `200`;
- staging, version check, Supervisor update, rollback-ready replacement и
  post-deploy smoke завершены; `/data` не изменялся;
- внешняя рецептурная проверка 7 non-IBA записей и ручная проверка склеенной
  строки `three-dots-and-a-dash` остаются отдельным content backlog;
- real-device Safari performance/RUM и offline/update behavior требуют
  отдельного этапа после публикации.

## Live verification after visual polish deploy — 2026-08-05

Срез `2.0.10` опубликован через HA staging с сохранением `/data`. После обновления
Supervisor подтвердил `started`, `protected: true`, AppArmor `default`, Ingress
на порту `4200`; в 82 строках логов не найдено `error`, `exception`, `fatal`,
`panic` или `unhandled`.

Внешний smoke: `/health`, `/`, `/manifest.webmanifest`, свежие hashed main/style
assets и все четыре API отвечают `200`; payload содержит 113 коктейлей, 42 позиции
бара, 143 бутылки и 2 избранных.

На свежей Playwright-сессии `393×852` проверены Dashboard и Details: startup-shell
не остаётся после загрузки, icon-font загружен, изображения имеют ratio `0.8`,
кнопка `Приготовить` не sticky и перемещается вместе с документом при scroll,
console errors отсутствуют.
