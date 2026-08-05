# Alchemy — кардинальный UI/UX redesign plan

Дата: 2026-08-05
Целевые устройства: iPhone 15 Pro и iPhone 17 Pro Max; desktop — вторичный режим
Live URL: `https://kyryloalchemy.duckdns.org/`

> Важно: раздел 0 и последующие dated snapshots сохраняют историческое состояние.
> Каноническая текущая live-проверка находится в `AUDIT.md` и в разделе
> `Live release update — 2026-08-05` ниже; visual-polish redesign опубликован как
> `2.0.10`.

## 0. Исторический snapshot после предыдущего deploy

Live runtime отвечает корректно:

- `/health` — `200`;
- `/api/cocktails` — 113 коктейлей;
- `/api/bar` — 42 позиции;
- `/api/bottles` — 142 позиции;
- `main-46ANS6K5.js` на live совпадает с локальным финальным bundle по размеру и SHA-256;
- service worker имеет отдельную `cocktail-images` группу с `installMode: lazy` и
  `updateMode: lazy`; WebP не входят в app prefetch;
- after refresh live использует native menu button, semantic recipe cards и lazy images.

Первый reload в уже использовавшем приложение browser context показывал старый UI,
второй reload после ожидания — новый. Значит, в redesign нужен видимый update flow,
а не только запись сообщения в `console`.

### Live design score

Это не WCAG-сертификация и не лабораторный Lighthouse score, а рабочая оценка для
приоритизации.

| Область | Оценка | Вывод |
|---|---:|---|
| Accessibility | 72/100 | Core cards/menu/images уже исправлены, но есть unnamed dialog close, нет skip/back flow, fixed nav закрывает часть контента |
| Performance | 68/100 | Lazy WebP работает, но bundle около 1.11 MB raw, fonts тяжёлые, routes не split-ятся |
| Theming | 70/100 | Сильный amber/ink характер, но glass/blur/градиенты и surface-слои не сведены в semantic system |
| Responsive/iPhone | 58/100 | 393 px не ломается, но filter wall, горизонтальные chips и bottom-nav overlay ухудшают сценарий |
| Anti-patterns | 65/100 | Есть good semantic foundation, но остаются nested surfaces, dense forms, icon font и screen-level CSS overrides |
| Product UX/IA | 48/100 | Home, Dashboard, Recipes и My Bar конкурируют; главный ответ «что приготовить сейчас» не является стартовым экраном |

Главная проблема сейчас не в отсутствии отдельных функций. Она в том, что хорошие
функции собраны вокруг структуры каталога, а не вокруг вечернего сценария владельца
бара.

## 1. Новая продуктовая идея

### Alchemy должен стать «живым домашним баром», а не каталогом рецептов

Пользователь должен за 5 секунд получить ответ на один из вопросов:

1. Что я могу приготовить прямо сейчас?
2. Что нужно докупить для ближайшего напитка?
3. Как быстро приготовить выбранный коктейль?

Всё остальное — каталог, редактирование, импорт, справочник бутылок — вторичный
слой, который не должен конкурировать с этими действиями.

### Основное решение

Объединить текущие Home и Dashboard в один default route **Сегодня**. Текущий Home
с hero и маркетинговым текстом не нужен как постоянный экран личного приложения; он
может остаться только как короткий first-run welcome state.

Рекомендуемая mobile navigation:

- **Сегодня** — персональная подборка и состояние бара;
- **Рецепты** — поиск и discovery;
- **Мой бар** — наличие и список покупок;
- `+` — глобальное добавление коктейля в header;
- вторичные пункты (`Избранное`, каталог бутылок, тема, диагностика) — в menu/sheet.

Избранное не должно быть отдельным главным разделом: это фильтр и сохранённая
подборка внутри «Сегодня» и «Рецептов». Так bottom bar остаётся компактным и не
прячет важные действия.

### Состояние устройств и семьи

Рекомендация для двух iPhone — shared household state:

| Данные | Хранение | Причина |
|---|---|---|
| Inventory/bar | server `/data` | общий домашний бар |
| Bottle catalog | server `/data` | одинаковый словарь для обоих устройств |
| Cocktails | server `/data` | общее меню |
| Favorites | server `/data` после добавления API | избранное должно совпадать на двух iPhone |
| Search, active tab, theme, dismissed tips | local device | личное временное состояние |
| Pending writes | local outbox + server reconciliation | не терять tap при плохом Wi-Fi |

Если позднее понадобятся личные подборки, добавить profile layer; не смешивать его
с текущим `localStorage` без явного UX-переключателя.

## 2. Информационная архитектура

### Route map

```text
Сегодня
├─ Готово сейчас
├─ Нужно докупить
├─ Сохранённое
└─ Последние действия

Рецепты
├─ Поиск
├─ Быстрые intent-фильтры
├─ Фильтр по базе/категории
└─ Результаты → Recipe detail

Мой бар
├─ В наличии
├─ Докупить
└─ Каталог (advanced management)

Recipe detail
├─ Есть / нужно / замена
├─ Приготовить
├─ Ингредиенты и порции
├─ Инструкция
└─ Поделиться / сохранить

More
├─ Импорт рецепта
├─ Настройки темы
├─ Обновление приложения
└─ Диагностика sync
```

### Правило экранов

Каждый экран должен иметь ровно один primary action:

- Сегодня — `Приготовить` или `Выбрать напиток`;
- Рецепты — `Открыть рецепт`;
- Мой бар — `Добавить в бар` / `Докупить`;
- Recipe detail — `Приготовить`;
- Add flow — `Сохранить коктейль`.

`Редактировать`, `Избранное`, `Каталог`, `Перемешать` и theme toggle — secondary
actions. Они не должны визуально конкурировать с primary action.

## 3. Подробный экранный план

### 3.1 «Сегодня» — новый default screen

Порядок блоков на iPhone 15 Pro:

1. Compact header: `Добрый вечер, Kyrylo` + sync indicator + menu.
2. Hero block **«Можно приготовить сейчас»**:
   - один главный коктейль или horizontal 2-card rail;
   - status pill `Всё есть`;
   - название, base, время, glass;
   - primary CTA `Приготовить`.
3. Quick actions: `Найти рецепт`, `Добавить бутылку`, `Импортировать`.
4. **«Докупить одну вещь»** — если есть рецепты с одним простым missing ingredient.
5. **«Ваши сохранённые»** — максимум 4 карточки.
6. Small offline/stale state, если данные не свежие.

На 393×852 hero и primary CTA должны быть полностью видимы без прокрутки. Длинное
описание текущего `Champagne Cocktail` не может выталкивать кнопку ниже первого
экрана: описание сокращается до 2–3 строк с `Подробнее`.

### 3.2 «Рецепты» — discovery без filter wall

Текущие 25+ spirit chips образуют вертикальную стену и выталкивают карточки вниз.
Новая структура:

1. Search field с clear, voice-friendly input и недавними поисками.
2. Первый ряд intent chips:
   - `Готово сейчас`;
   - `Докупить 1 ингредиент`;
   - `До 10 минут`;
   - `Избранное`;
   - `Для компании`.
3. `Фильтры` открывает bottom sheet с base/category/стаканом/сложностью.
4. Рядом с результатами: `113 рецептов` + сортировка `Подходит бару / По алфавиту`.
5. Карточка результата:
   - image;
   - title;
   - base + glass;
   - status `Всё есть`, `Нужно 1`, `Есть замена`;
   - favorite как secondary icon action.

Все категории не должны одновременно занимать 5–7 строк. На desktop фильтры могут
быть раскрыты inline; на iPhone — sheet или один горизонтальный intent row.

### 3.3 Recipe detail — экран принятия решения

Новый mobile order:

1. Header с явной кнопкой `Назад`, title и favorite.
2. Compact hero image 40–45% viewport height максимум.
3. Title + one-line metadata: base, glass, time.
4. Sticky/anchored primary CTA `Приготовить`.
5. Ingredient status board:
   - `Есть` — green icon + exact amount;
   - `Замена` — amber icon + one-tap accept;
   - `Нужно` — neutral/red state + `Добавить в бар`.
6. Portions stepper рядом с ingredient list, без отдельного тяжёлого dialog.
7. Steps as numbered cards with progress checkboxes.
8. Secondary actions: `Поделиться`, `Скопировать ингредиенты`, `Редактировать`.

Текущая detail page визуально хороша как poster, но first viewport показывает image
и длинное описание, а bottom navigation накрывает текст. Новый экран должен быть
utility-first: user sees status and action before prose.

### 3.4 «Мой бар» — inventory as a useful tool

Сделать один экран с segmented control:

- `В наличии` — быстрый поиск, categories, selected chips;
- `Докупить` — generated shopping list grouped by recipe/ingredient;
- `Каталог` — advanced editor, открываемый full-screen sheet.

На `В наличии`:

- search remains sticky;
- recently changed items at top;
- `+ Добавить` opens a compact picker with autocomplete;
- remove action requires undo toast, not immediate destructive disappearance;
- show count and last sync time.

На `Докупить`:

- group by ingredient family;
- merge duplicates and aliases;
- show `для 3 рецептов`;
- one-tap `Скопировать список` and `Поделиться`;
- allow checking an item after purchase.

Catalog editor is not a drawer full of inputs on iPhone. It becomes a separate
management sheet with search-first table/list and explicit save state.

### 3.5 Add/import flow — not a giant form

Replace the current long dialog with a 3-step mobile flow:

1. **Источник:** photo, URL, pasted text, manual start.
2. **Проверка:** parsed title, base, ingredients and warnings; user confirms each
   uncertain ingredient against canonical catalog.
3. **Сохранение:** image, garnish, steps, source, final preview.

Each step has `Назад`, `Продолжить`, and visible progress. The close button must have
an accessible name. Image upload must not push the form below an opaque internal
scroll area; use a 120–160px preview with `Заменить фото`.

AI import gets a clear state machine: `Parsing → Проверить → Готово → Ошибка`.
Never present an AI guess as a confirmed ingredient silently.

## 4. Visual direction

### Concept: Editorial cocktail notebook

Keep the current dark amber identity, but move it from “glassmorphism landing page”
to a restrained editorial bar notebook:

- ink-black background;
- warm paper/cream text;
- amber as one functional accent;
- photography as the emotional layer;
- solid surfaces instead of many translucent blurred panels;
- typography creates hierarchy, not gradients.

### Semantic token proposal

Use semantic tokens rather than visual PrimeNG values in page templates:

```css
--alchemy-bg: #0d0d0c;
--alchemy-surface: #171715;
--alchemy-surface-raised: #22211e;
--alchemy-border: rgba(246, 242, 233, .14);
--alchemy-ink: #f6f2e9;
--alchemy-muted: #a7a197;
--alchemy-accent: #f4b83f;
--alchemy-accent-strong: #d99118;
--alchemy-success: #86c98d;
--alchemy-warning: #e4a94e;
--alchemy-danger: #e47d70;
```

Rules:

- maximum three surface levels;
- one accent, not a different gradient for every section;
- border and fill must not be the only status signal;
- dark mode is the primary theme, light mode is a deliberate alternate, not an
  inverted afterthought.

### Typography

- Display: current editorial heading treatment, reserved for page title and hero;
- UI: existing sans font for labels, controls and metadata;
- body: minimum 16px, line-height 1.45–1.6;
- recipe title: 28–36px on mobile, not giant hero text;
- labels/chips: 13–14px with strong contrast;
- no gradient text for functional labels.

### Component language

Create a small, reusable visual vocabulary:

- `AppHeader`;
- `BottomNav`;
- `StatusPill`;
- `RecipeCard` variants: ready / missing / saved;
- `SectionHeader`;
- `ActionSheet`;
- `EmptyState`;
- `SyncStatus`;
- `IngredientRow`;
- `QuantityStepper`.

Do not introduce a new component library. Use Angular standalone components, existing
PrimeNG primitives where they are useful, and native HTML for buttons, links, inputs,
dialogs and lists.

## 5. iOS-first requirements

### PWA and installed mode

Add and verify:

- `manifest.webmanifest` with name, short name, `display: standalone`, icons, theme and
  background colors;
- `<meta name="apple-mobile-web-app-capable" content="yes">`;
- `<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">`;
- `<meta name="theme-color">` for both themes;
- `viewport-fit=cover` in viewport metadata;
- 180×180 apple touch icon, not only the current logo asset;
- install/help state reachable from More, with instructions specific to Safari.

### Touch, focus and scrolling

- all primary targets at least 44×44 CSS px;
- focus ring visible in keyboard/assistive mode;
- sticky elements never cover focused or actionable content;
- bottom nav space is part of layout, not an overlay surprise;
- sheets use internal scroll with safe-area padding and a visible close button;
- `touch-action: manipulation` on tappable controls;
- every swipe/drag interaction has a button alternative;
- explicit back button on recipe detail and sheets.

### iPhone-specific acceptance

Test installed PWA and Safari at:

- 393×852 — iPhone 15 Pro portrait;
- 430×932 — iPhone 17 Pro Max portrait;
- 852×393 and 932×430 — landscape smoke check;
- Dynamic Type / browser text zoom at 200%;
- light/dark system theme changes;
- offline open of last visited recipe;
- update available while the app is open.

## 6. Performance plan

1. Lazy-load `Dashboard`, `Browse`, `Details`, `MyBar` route chunks.
2. Replace the 14+ MiB Material Symbols TTF with a small used-icon subset or inline
   SVG icon component; keep only icons actually present in the product.
3. Keep `font-display: swap`; evaluate `optional` for noncritical display font.
4. Keep WebP lazy; add `srcset`/responsive sizes only if the image server can serve
   them without duplicating the catalog.
5. Keep app shell and critical CSS small; do not prefetch every content image.
6. Centralize bootstrap data so route components do not independently repeat catalog
   and inventory loads.
7. Use `content-visibility: auto` or virtualized rendering only if profiling shows
   the 113-card browse list needs it; do not add virtualization speculatively.
8. Add a visible update prompt for `VERSION_READY`: `Обновить сейчас` / `Позже`,
   with a safe reload after the user is not in a form.

Targets:

- first meaningful shell under 1.5s on a warm iPhone connection;
- initial JS transfer under 160 KB estimated where feasible;
- no font larger than the page shell needs to render;
- first browse viewport requests only visible images;
- no visible stale-shell period after a confirmed update.

## 7. Data and functional dependencies

UI redesign must not hide these existing technical prerequisites:

1. Serialize inventory and catalog writes; latest tap must not be overwritten by an
   older PUT response.
2. Make JSON writes atomic with temp file + rename; never risk `/data` truncation.
3. Add shared favorites API if favorites are meant to be household-wide.
4. Repair the 46 blank ingredient names only from traceable sources; no memory-based
   recipe rewriting.
5. Add explicit stale/error/offline states for `/api/cocktails`, `/api/bar` and
   `/api/bottles`.
6. Keep relative `api/...` paths and hash routing while inside HA Ingress unless a
   server fallback is deliberately tested for every deep link.

## 8. Implementation phases

### Phase 0 — product contract and visual foundation

Deliverables:

- route/IA decision: Today, Recipes, My Bar, More;
- semantic token file and typography scale;
- component states inventory;
- PWA metadata specification;
- screenshot baseline at 393, 430, 768 and 1440.

Acceptance:

- every current route maps to one new destination;
- no new feature is added without a primary user job;
- all states have loading/empty/error/offline variants.

### Phase 1 — shell, navigation and iOS PWA

Files likely involved: `app.routes.ts`, `app.config.ts`, `app.html`,
`common/parent/*`, `styles.css`, new manifest/assets.

Deliverables:

- Today as default route;
- mobile 3-tab bottom nav and desktop sidebar from the same route model;
- explicit back and update flows;
- safe-area layout and manifest.

Acceptance:

- no content is hidden by header/nav at 393×852 or 430×932;
- all nav entries are discoverable and named;
- old service worker can present a visible update action.

### Phase 2 — Today and discovery

Files likely involved: `home/*`, `dashboard/*`, `browse/*`, `common/cocktail/*`.

Deliverables:

- merge Home/Dashboard;
- remove filter wall from first viewport;
- status-aware recipe cards;
- quick actions and intent filters.

Acceptance:

- `Готово сейчас` is visible on first mobile viewport when inventory is nonempty;
- recipe search is one interaction and produces visible results;
- `Докупить 1 ингредиент` is understandable without opening a recipe.

### Phase 3 — Recipe detail

Files likely involved: `components/details/*`, ingredient status helpers,
`common/*` action components.

Deliverables:

- back/primary CTA/sticky action;
- status board and one-tap inventory changes;
- compact portions control;
- share/copy actions.

Acceptance:

- user can go from Today to “I can make this” in two taps;
- missing ingredient can be added in one tap;
- bottom nav never covers ingredient or step actions.

### Phase 4 — My Bar and shopping

Files likely involved: `components/my-bar/*`, `cocktail.service.ts`, `rootfs/server.mjs`.

Deliverables:

- inventory / shopping / catalog model;
- undoable changes and sync status;
- merged shopping list with copy/share;
- serialized durable writes.

Acceptance:

- adding/removing an ingredient is reflected on both iPhones;
- a quick shopping list can be copied in one action;
- a failed save is visible and recoverable.

### Phase 5 — import and content quality

Files likely involved: `add-cocktail-dialog/*`, import API, source data validation.

Deliverables:

- 3-step import flow;
- confirmation of uncertain parsed ingredients;
- traceable repair of blank names;
- clear AI/manual distinction.

Acceptance:

- no import state is a silent spinner;
- every saved imported cocktail keeps source and user confirmation state;
- `BlankNames=0` only after source-backed validation.

### Phase 6 — performance and polish

Deliverables:

- lazy routes and reduced icon/font payload;
- measured image requests and update flow;
- contrast/focus/zoom audit;
- motion and theme audit.

Acceptance:

- cold and warm iPhone traces recorded;
- no stale UI after accepted update;
- no P1 findings remain.

### Phase 7 — live release gate

Sequence:

1. `npm test`;
2. `npm run build:addon`;
3. inspect fresh artifact hashes;
4. explicit HA deploy lock and backup rules if persistent behavior changed;
5. `ha store reload` → `ha apps update alchemy_hass_addon`;
6. `ha apps info ... --raw-json` and logs;
7. live browser smoke on both portrait widths;
8. verify update prompt and fresh bundle after service-worker activation.

No deploy is part of this plan until explicitly requested for a concrete phase.

## 9. Definition of Done for the redesign

### Product tasks

- `Сегодня` immediately answers what can be made now;
- `Рецепты` supports intent-first discovery;
- `Мой бар` makes inventory and shopping equally easy;
- recipe detail prioritizes action over long prose;
- import is a reviewable flow, not a form dump;
- shared household state is explicit.

### UI quality

- no fixed bottom layer covers meaningful content;
- no filter wall before results on mobile;
- no unnamed icon-only control;
- no horizontal scrollbar visible in normal mobile flows;
- no unsupported status conveyed only by color;
- 44px touch targets and visible focus are verified.

### Technical quality

- tests/build pass;
- route chunks and asset budgets are measured;
- service-worker update is user-visible and safe;
- API errors and offline states are designed, not generic blank screens;
- `/data` remains untouched except through validated, serialized server writes.

## 10. What we deliberately do not do

- no framework rewrite;
- no new UI library;
- no full recipe corpus rewrite from memory;
- no speculative virtualization before a profile proves it is needed;
- no desktop-first design that is merely shrunk onto iPhone;
- no deploy or persistent-data migration without an explicit phase approval.

The first implementation slice should be Phase 0 + Phase 1: merge the entry surface,
install the iOS shell contract, and make the new navigation/state model real before
polishing individual cards.

## 11. Progress log — 2026-08-04

Первый безопасный срез Phase 0–1 уже начат локально:

- `/` теперь перенаправляет в рабочий экран `/dashboard`, который в UI называется
  `Сегодня`;
- нижняя навигация сокращена до `Сегодня / Рецепты / Мой бар` и получила ширину,
  рассчитанную на узкий iPhone;
- добавлены `manifest.webmanifest`, `viewport-fit=cover`, theme-color и iOS
  standalone metadata;
- manifest включён в prefetch app-группу service worker;
- добавлен user-visible prompt для `VERSION_READY` с безопасными действиями
  `Обновить сейчас / Позже`;
- Dashboard получил action-first hero со статусом наличия, CTA `Приготовить` и
  быстрыми переходами;
- Browse получил progressive disclosure для spirit-фильтров, поэтому mobile/tablet
  больше не начинают с вертикальной filter wall;
- Recipe detail получил явный back CTA, compact image, статус наличия и первичное
  действие `Приготовить`;
- My Bar получил action summary `готово сейчас / с докупкой`, компактный заголовок,
  wrapping категорий и список выбранных бутылок без горизонтального скролла;
- Add/import dialog переведён в три состояния `Источник → Проверка → Сохранение`
  с progress indicator, back/continue controls и preview перед записью;
- Dialog close controls получили явный accessible name, а responsive shell теперь
  оставляет drawer-режим до 900px, чтобы tablet не получал узкую desktop sidebar;
- Dashboard, Browse, Recipe detail и My Bar переведены на native Angular lazy
  route chunks; service worker больше не prefetch-ит все JS chunks;
- inventory/catalog writes теперь проходят через client queue + revision guard,
  а server JSON writes используют per-file lock и temp-file + rename;
- `npm test` — 11/11 passed; дополнительно `node --check rootfs/server.mjs` и
  isolated atomic-write smoke test passed;
- `npm run build:addon` — passed; новый локальный bundle собран (`main-RHXZ3VMV.js`),
  lazy route chunks подтверждены в `dist/browser/ngsw.json`.

Это всё ещё промежуточный срез: полный visual polish, offline/error states,
shopping persistence, icon asset и live acceptance остаются в следующих фазах.
Live deploy этого среза не выполнялся.

Свежая проверка локального runtime на `393x852` подтвердила новую нижнюю навигацию,
progressive disclosure фильтров и Add Cocktail flow `Источник → Проверка →
Сохранение`. В третьем шаге preview присутствует disabled `Сохранить коктейль`,
если рецепт пустой; закрытие диалога имеет accessible name `Закрыть`.

Последний quality gate: `npm test` — 11/11; `node --check rootfs/server.mjs` —
passed; `npm run build:addon` — passed. В свежем `ngsw.json` app prefetch оставляет
один `main-T7SBHIDP.js`, а 12 JS route/common chunks переведены в `lazy/lazy`.
Live deploy этой фазы не выполнялся.

### Progress update — Phase 2/3 local implementation, 2026-08-04

После shell foundation сделан следующий сквозной срез:

- единый `CocktailService.getCocktailAvailability()` теперь питает карточки,
  Dashboard и intent discovery статусами `Всё есть / Есть замена / Нужно N`;
- `Рецепты` стали intent-first: `Готово сейчас`, `Докупить 1`, `Избранное`,
  `Быстро` плюс раскрываемые spirit-фильтры;
- `Сегодня` получил quick actions, блок одной покупки и saved rail;
- `Мой бар` перестроен вокруг `Подбор / Докупить / В наличии`, а shopping list
  агрегирует ингредиенты по рецептам и даёт copy/share/check/add-to-bar;
- detail получил sticky mobile CTA, progress/check steps, copy ingredients/share и
  реактивный `browse/:id` при смене route params;
- в mobile drawer добавлена Safari-инструкция установки приложения;
- semantic tokens и light/dark theme-color добавлены в UI foundation.

На свежем local origin проверен runtime `393x852`: discovery, shopping, detail,
quick import и install help работают. Quality gate: `npm test` — 12/12,
`npx tsc --noEmit -p tsconfig.app.json`, `node --check rootfs/server.mjs` и
`npm run build:addon` — passed. Последняя сборка `main-T7SBHIDP.js`, initial
estimated transfer `177.56 kB`, без Angular warnings. Live deploy не выполнялся.

### Progress update — Phase 6 micro-slice, 2026-08-04

- добавлен честный offline banner для кэшированного чтения и повторной отправки
  изменений после восстановления связи;
- shopping checks сохраняются локально на каждом устройстве;
- Add/import вынесен из eager shell: кнопка Parent маршрутизирует в lazy Dashboard
  через transient `?action=add`, после чего query очищается;
- initial estimated transfer уменьшен до `177.56 kB`; свежий `393x852` origin smoke
  подтвердил header action и 3-step import dialog.

### Progress update — iOS icon follow-up, 2026-08-04

- добавлен `public/icon-180.png` — квадратный производный asset из существующего
  логотипа с сохранением safe-area;
- `manifest.webmanifest` и `apple-touch-icon` теперь ссылаются на `icon-180.png`;
- исходный `public/logo.png` и persistent data не изменялись.

Свежий production build подтвердил `icon-180.png` в `dist/browser`, manifest и
`apple-touch-icon`; live deploy по-прежнему не выполнялся.

### Progress update — accessibility and responsive follow-up, 2026-08-04

- Dashboard action controls переведены с PrimeNG на native HTML и доведены до
  `44px` touch target;
- общий Prime dialog close button получил `44x44` для Add и Calculate flows;
- mobile bottom navigation скрывается от breakpoint `900px`, не дублируя desktop
  sidebar;
- mobile navigation links получили `aria-current="page"`;
- добавлен общий data-error banner с retry для ошибок каталога, инвентаря и bottle
  catalog; offline smoke подтвердил cached shell и восстановление после retry;
- browser smoke на `393x852`, `375x667` и `1280x900` подтвердил отсутствие
  horizontal overflow; последний контент оставляет 38px clearance до fixed nav.

Последняя сборка: `main-H72XC4FN.js`, initial estimated transfer `177.99 kB`,
styles `76.64 kB`, 12 JS chunks с `lazy/lazy`; `icon-180.png` присутствует в
свежем `dist/browser`. Live deploy не выполнялся.

### Progress update — navigation and first-viewport correction, 2026-08-04

Финальная проверка этого локального среза выявила и исправила визуальный дефект:
нижняя навигация больше не является fixed overlay — она расположена после
scrollable main в flex-layout Parent и поэтому не перекрывает его область.

Дополнительно сокращена мобильная высота hero Dashboard (`aspect 2:1`, minimum
`160px`). Это оставляет основную кнопку действия полностью доступной даже на
`375x667`, а на `393x852` показывает заголовок и подпись следующей подборки уже
в первом viewport.

Performance polish завершён без новой зависимости: Material Symbols собраны в
`public/MaterialSymbolsRounded-subset.woff2` размером `56,180` bytes; исходный
14.9 MB TTF остаётся только в source tree и исключён из `dist/browser` через
`angular.json`. Hero image первого viewport переведено с `lazy` на native `eager`
с `fetchpriority="high"`, чтобы не задерживать LCP. Свежая сборка:
`main-TBX7MQBV.js`, styles
`styles-3XVZVVBJ.css`, initial estimated transfer `178.07 kB`; app остаётся
`prefetch`, JavaScript chunks и cocktail images — `lazy`.

Acceptance smoke: `393x852`, `375x667`, `1280x900`; horizontal overflow отсутствует,
mobile nav скрыта на desktop, desktop sidebar сохранён. Live deploy и `/data` не
изменялись.

### Progress update — Today recommendation and inventory entry, 2026-08-04

Закрыт продуктовый gap из Phase 2: Today больше не показывает случайную календарную
идею поверх готового домашнего бара. Рекомендация выбирается в порядке:
`Готово сейчас` → рецепт с одной простой покупкой → календарная идея.

Hero получил явные статусы `Готово сейчас`, `Готово с заменой`, `Докупить 1` и
`Идея на сегодня`. Quick action теперь называется `Добавить в бар`, переводит в
`/my-bar` и заранее выбирает вкладку `В наличии`; добавление нового рецепта
остаётся отдельным action.

Synthetic acceptance с inventory `Джин + Campari + Сухой вермут` подтвердил
`Готово сейчас`, переход в My Bar на `В наличии` и отсутствие horizontal overflow
на `393x852`. Добавлен unit test для ready-first recommendation.

Quality gate: `npm test` — 13 tests passed; strict TypeScript, server syntax и
`npm run build:addon` — passed. Последняя сборка `main-NA25QJ4K.js`, initial
estimated transfer `178.19 kB`. Live deploy и `/data` не изменялись.

### Progress update — system theme follow-up, 2026-08-04

Закрыт P2 theme gap: автоматический выбор `prefers-color-scheme` больше не
сохраняется как ручная настройка. Пока пользователь не переключил тему сам,
`MediaQueryList.change` синхронизирует light/dark режим с системной темой iOS;
ручной toggle фиксирует выбор в localStorage.

Quality gate: `npm test` — 13 tests passed; strict TypeScript, server syntax и
`npm run build:addon` — passed. Последняя сборка `main-VT5D2NKT.js`, initial
estimated transfer `178.31 kB`. Live deploy и `/data` не изменялись.

### Progress update — reversible inventory actions, 2026-08-04

Закрыт критерий Phase 4 для обратимых изменений: удаление ингредиента и очистка
бара показывают `Отменить` в течение 6 секунд. Synthetic browser smoke подтвердил
полный сценарий `добавить → убрать → Отменить`: ингредиент снова присутствует в
server inventory, horizontal overflow отсутствует.

Quality gate: `npm test` — 13 tests passed; strict TypeScript, server syntax и
`npm run build:addon` — passed. Последняя сборка `main-TVJ6ADGO.js`, styles
`styles-QYJ7BUI7.css`, initial estimated transfer `178.21 kB`. Live deploy и
`/data` не изменялись.

### Live recheck — 2026-08-04

Read-only повторная проверка live после локальной сборки показывает baseline, а не
свежий локальный redesign: `/health` — `200`, `/api/cocktails` — `113`, `/api/bar` —
`42`, `/api/bottles` — `143`; live index не содержит manifest, `viewport-fit=cover`
и iOS standalone metadata, а `/api/favorites` ещё не доступен. Это ожидаемо:
deploy новой версии не выполнялся, `/data` не изменялись.

Дополнительный shell smoke подтвердил `430x932`, `852x393` и `932x430`: без
horizontal overflow; mobile shell работает до breakpoint 900px, на широком
landscape появляется desktop sidebar.

### Progress update — shared household favorites, 2026-08-04

Закрыта shared-state зависимость для избранного: добавлен relative-path API
`/api/favorites`, сохраняющий `favorites.json` атомарно и последовательно на
server. Client загружает общий список при bootstrap, один раз объединяет прежний
device-local cache, а последующие optimistic toggles синхронизирует между двумя
iPhone. При ошибке API локальный список остаётся доступен и ошибка показывается
через общий recovery banner.

Unit test и synthetic API smoke подтвердили merge старого cache, deduplication,
sorting и GET/PUT contract. Это новый persistent file, поэтому перед live release
нужен HA backup с проверкой `/data`; локальный `/data` не изменялся.

Последняя сборка `main-6Z3PGU4F.js`, initial estimated transfer `178.71 kB`;
`npm test` — 14 tests passed, TypeScript/server syntax/build — passed. Live deploy
не выполнялся.

### Progress update — content integrity guard, 2026-08-04

Закрыт риск ложной готовности рецепта без изменения самого corpus: server и client
сохраняют `incompleteIngredients`, availability использует отдельный status
`incomplete`, а UI показывает `Состав проверить`. Такие коктейли исключены из
`Готово сейчас` и `Докупить 1`, пока отсутствующие названия не будут подтверждены
по traceable sources.

Local `/api/cocktails` smoke подтвердил 109 bundled records и 32 рецепта с
incomplete marker; исходные пустые ингредиенты не заполнялись по памяти.
Quality gate: `npm test` — 15 tests passed; strict TypeScript, server syntax и
`npm run build:addon` — passed. Последняя сборка `main-NGFGYUHS.js`, initial
estimated transfer `178.56 kB`. Live deploy и `/data` не изменялись.

Details browser smoke на `#/browse/aviation` подтвердил `Состав требует проверки`
и предупреждение о неполном source recipe на `393x852`; ложного ready-статуса,
data-error banner и horizontal overflow нет.

### Progress update — source-backed recipe repair, 2026-08-04

Проверены IBA-источники 32 записей, в которых было 46 пустых названий
ингредиентов. Все 46 названий восстановлены в `public/data/cocktails.json` по
соответствующим `source` URL; локальная проверка теперь подтверждает 109
рецептов, 0 пустых ingredient rows и отсутствие ложного `incomplete` marker.

Оставлен один ручной backlog: в `three-dots-and-a-dash` источник IBA отдаёт
`Allspice Saint Elizabeth15 ml Fresh Lime Juice` одной склеенной строкой. Она не
разделялась без второго проверяемого источника, чтобы не исказить рецепт.

Quality gate: `npm test` — 16 tests passed; strict TypeScript, server syntax,
`git diff --check` и `npm run build:addon` — passed. Последняя сборка
`main-XNRMMCUQ.js`, initial estimated transfer `178.86 kB`. Live deploy и
`/data` не изменялись.

### Progress update — iPhone-first acceptance hardening, 2026-08-05

Закрыты несколько P1/P2 разрывов, найденных при повторном проходе по acceptance
матрице:

1. `Сегодня` получил безопасный keyboard entry point: skip link не конфликтует
   с hash-router и переводит фокус на реальный `main#main-content`.
2. Mobile Details больше не дублирует `Приготовить`: PrimeNG display override
   оставляет desktop inline CTA только на широком layout, sticky CTA — единственной
   мобильной action surface.
3. Mobile Browse исправил скрытый filter bug: динамический `flex` теперь не
   перекрывается статическим `hidden`; панель реально раскрывается и прокручивается.
4. Dialog layer переведён на PrimeNG modal semantics с доступным close label,
   Escape и восстановлением фокуса на opener. Это становится обязательным
   паттерном для всех будущих modal flows.
5. Primary amber actions используют тёмный текст, а не белый; hit areas и
   decorative icon semantics проверены статическим scan и browser smoke.
6. Page titles синхронизированы с текущим маршрутом, чтобы Safari/PWA history и
   VoiceOver context были понятнее.

### Acceptance snapshot после hardening

- `393x852`: Dashboard, Browse, Details и My Bar без horizontal overflow;
- видимые link/button/tab targets меньше 44px не найдены;
- filter panel после открытия имеет `display:flex`, `361x240px`;
- Details имеет одну видимую mobile CTA высотой `56px`;
- на контрольных ширинах `900px`, `1023px` и `1024px` inline/sticky CTA не
  дублируются;
- PrimeNG primary buttons и native primary actions имеют тёмный контрастный
  текст на amber background;
- Add Cocktail и install-help dialogs проходят accessible-name, Escape и focus
  restore smoke;
- все app Material Symbols в шаблонах имеют `aria-hidden="true"` или не являются
  декоративными;
- последняя локальная сборка: `main-PNQ6NVD5.js`, initial estimated transfer
  `187.63 kB`, 16 tests, strict TypeScript, server syntax и `npm run build:addon`
  passed.

### Текущая цель и следующий рабочий порядок

Цель остаётся активной: довести Alchemy до роли iPhone-first `living home bar`,
где главный сценарий — за несколько секунд выбрать напиток, увидеть реальную
готовность по домашнему бару, приготовить его и легко обновить инвентарь. Текущий
локальный этап можно считать готовым к физической Safari-проверке, но не к live
release.

Следующий порядок без расширения scope:

1. На свежем build пройти ручной acceptance на iPhone 15 Pro и 17 Pro Max:
   install/standalone, safe-area, Safari toolbar, keyboard/VoiceOver, share,
   offline shell и service-worker update.
2. После подтверждения UX сделать backup `/data`, затем отдельно запросить и
   выполнить HA staging/deploy с version gate, проверкой `/api/favorites`,
   `/api/bar`, `/api/bottles`, `/health`, логов и rollback path.
3. Только после live smoke переходить к следующему визуальному слою: density,
   typography, image art direction и polish motion; не добавлять новые
   инфраструктурные зависимости.
4. Отдельно закрыть content backlog: 7 non-IBA источников и одну склеенную
   ingredient row с подтверждением второго источника.

Финальный независимый read-only review дал `PASS`: P0/P1 WARN отсутствуют.
Runtime smoke закрывает текущий локальный acceptance, но его interaction-часть
пока не вынесена в отдельные автоматизированные UI-тесты; это осознанный P2,
который добавляется только если ручные сценарии начнут регрессировать или перед
частыми релизами.

## Live release update — 2026-08-05

Visual-polish срез опубликован в Home Assistant как `2.0.10`. Supervisor и внешний
smoke подтверждены; `/data` не изменялся. На `393×852` подтверждены portrait image
geometry, отсутствие startup-shell после cold start и обычная document-flow кнопка
`Приготовить`, которая не перекрывает контент при scroll.
