# FRONTEND_STYLE_GUIDE.md

Конспект agreements по вёрстке и стилям фронтенда (Vue 3 + Element Plus).
Наполняется по итогам реальных багов и правок. Перед новым компонентом — раздел «Чек-лист».

---

## 1. Таблицы (el-table)

- Каждой колонке с фиксированным содержимым — явная ширина (`width`), тянущим — `min-width`. Не полагаться на автоширины.
- **Ловушка служебной колонки.** Узкая колонка с кнопкой (`width="50"`) обрезает кнопку: у ячеек паддинги `4px 8px` (16px на ячейку) + small-кнопка ~32px. Минимум для такой колонки — **60px**. Альтернатива: класс `service-cell` с `padding: 0 2px` и вернуть 50px.
- В таблицах с горизонтальной прокруткой ставить `scrollbar-always-on`. Полоса EP — оверлейная, автоскрытие не баг: если переполнение есть, полоса рабочая, просто прячется.
- Проверка на худшем случае: включить ВСЕ опциональные колонки (чекбоксы) + сузить окно; полоса должна стоять постоянно, последняя колонка доскролливается целиком.

## 2. Flex-цепочка (min-width: 0)

Правило: **каждое** звено flex-дерева от контейнера до «широкого» содержимого получает `min-width: 0`:

```css
.page-container > * { min-width: 0; }   /* дети контейнера */
.el-main, .table-wrapper { min-width: 0; }      /* промежуточные звенья */
.table-wrapper > .el-table { min-width: 0; max-width: 100%; }  /* сам flex-item */

width: 100% на flex-элементе, у которого уже есть flex: 1 — лишнее и источник переполнений. Не смешивать.
min-width: auto у flex-item не даёт сжаться ниже ширины содержимого — таблица «раздувается» и обрезается родителем с overflow: hidden.
Scoped-стили живут в своём компоненте. Правило для el-main родителя не сработает из <style scoped> дочернего и наоборот. Класс, стилизованный в двух компонентах (например .material-item на корне ребёнка), получает оба набора — дубли отступов/границ. Родительские и дочерние классы не переиспользовать.

3. Динамический layout таблиц (doLayout)
const tableRef = ref<TableInstance>();
const relayout = () => tableRef.value?.doLayout();

onMounted(async () => {
  /* ... */
  await nextTick();
  relayout();
});

// при изменении набора колонок (v-if, чекбоксы)
watch([col1, col2, col3], () => nextTick(relayout));

// debounced resize с корректным снятием листенера
let resizeTimer: ReturnType<typeof setTimeout>;
const onResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(relayout, 150); };
window.addEventListener('resize', onResize);
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);   // только именованная ссылка!
  clearTimeout(resizeTimer);
});

Итоги колонок считать по column.property, а не по label: сводный список колонок — константой (SUMMARY_PROPS), формат итога — из реестра форматтеров. При нечисловом мусоре в колонке итог не рисовать (NaN-защита), а не выводить NaN. У колонок с итогами всегда задавать prop, у служебной колонки удаления — fixed="right".

4. Borderless-поля в ячейках таблиц (эталон)

Числовые ячейки таблиц — el-input-number с :controls="false", точность и границы через :precision/:min/:max, шаг — :step = 10^(−precision) (дефолтный шаг 1 даёт ложную подсказку «Ближайшие: N и N+1» на дробном вводе). Триады при вводе EP не поддерживает — разделители форматируются только в read-only значениях, итогах и сводках через реестр @/utils/numberFormat. Пары :formatter/:parser на el-input для дробных чисел не использовать — съедают разделитель при наборе. Выравнивание чисел вправо: text-align: right на __inner + компенсация паддинга ячейки — padding: 0 8px; margin: 0 -8px на __wrapper. Паддинг обёртки не обнулять: текст прилипает к рамке при фокусе. Для ячейки «число + единица» компенсация только справа (margin-right: -8px).

Поля выглядят как обычный текст; рамка и фон — только на hover/focus:
:deep(.el-table .el-table__cell) { padding: 4px 8px; }

:deep(.el-table .el-input__inner) { font-size: 18px; font-weight: 500; }
:deep(.el-table .el-input__wrapper) { box-shadow: none; background: transparent; }
:deep(.el-table .el-input:not(.is-disabled) .el-input__wrapper:hover) {
  box-shadow: 0 0 0 1px var(--el-border-color) inset; background: #fff;
}
:deep(.el-table .el-input:not(.is-disabled) .el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1.5px var(--el-color-primary) inset; background: #fff;
}

:deep(.el-table .el-select__wrapper) {
  box-shadow: none; background: transparent;
  min-height: var(--el-input-height, 36px);   /* не хардкодить высоту */
}
:deep(.el-table .el-select__wrapper.is-hovering:not(.is-disabled)) {
  box-shadow: 0 0 0 1px var(--el-border-color) inset; background: #fff;
}
:deep(.el-table .el-select__wrapper.is-focused) {
  box-shadow: 0 0 0 1.5px var(--el-color-primary) inset; background: #fff;
}

:deep(.el-table) { --el-input-height: 36px; }

Высоты полей меняются через переменную, а не отдельными правилами:
@media (max-width: 1024px) { :deep(.el-table) { --el-input-height: 40px; } }
@media (max-width: 480px)  { :deep(.el-table) { --el-input-height: 32px; }
  :deep(.el-table .el-input__inner) { font-size: 16px; } }

5. Сетки выбора (паттерн RawMaterialGrid)
Разделители ячеек — честные границы (border-right/border-bottom у ячейки), НЕ трюк gap: 1px; background: gray на контейнере: он даёт серые пустые треки в неполном последнем ряду.
Колонки: repeat(auto-fill, minmax(72px, 1fr)), не жёсткий repeat(10, 1fr) — на планшете ячейки остаются тапабельными.
Ячейки — <button> (фокус с клавиатуры бесплатно), с ресетом: appearance: none; margin: 0; padding: 0; font: inherit; border: 0;.
Выделение — через тему: var(--el-color-primary-light-8) + font-weight: 600. Не вводить инородные цвета (зелёный/голубой вне терракотовой темы).
Высота ячейки: 36px, на планшете (≤1024px) — 40px, шрифт 14px.
Пустое состояние: v-if + текст «Нет номеров для подбора», не белое полотно.
Проверка выбора через Set в computed, не .includes() в шаблоне (O(n) на ячейку).

6. Цвета и токены
Только переменные Element Plus: var(--el-border-color), var(--el-border-color-lighter), var(--el-fill-color-light), var(--el-text-color-primary/secondary), var(--el-color-primary*её оттенки), var(--el-color-danger).
Хардкод-хексы допустимы только для фирменных фонов (например #faf7f2 — фон карточек подбора) и белого.
Стиль темы: терракотовая primary, светлые бежевые подложки карточек.

7. Адаптив и ширина сайдбара

Сайдбар не жёсткий: width: clamp(380px, 32vw, 600px), без flex-shrink: 0 — на окнах 1200–1400px таблица получает больше места, скролл часто не нужен вовсе.
Ширину не задавать дважды (атрибут width у el-aside + CSS width): при расхождении выигрывает CSS.
Медиазапросы: перечислять только то, что реально меняется; дубликаты значений из базы — удалять.
Точечные мобильные правила: .picker-row .el-button { width: 100% }, а не все .el-button компонента.

8. Отладка layout-проблем: порядок действий
Арифметика: посчитать сумму width/min-width колонок (с учётом 16px паддингов ячейки) против доступной ширины контейнера.
Замеры консолью (вставить в devtools Console):
const m = s => { const e = document.querySelector(s);
  return e ? `${e.offsetWidth}px` : `${s}: не найдено`; };
console.log('окно:', innerWidth, '| scrollWidth:', document.documentElement.scrollWidth);
['.page-container', '.sidebar', '.right-block',
 '.material-item', '.material-item .table-wrapper', '.material-item .el-table']
 .forEach(s => console.log(s.padEnd(32), m(s)));

Чтение: scrollWidth > окно — переполняет кто-то снаружи; .el-table = .table-wrapper при влезании — норм; .el-table > .table-wrapper — таблица раздулась (см. раздел 2). 3. Outline-подсветка для наглядности (временно): .sidebar { outline: 2px solid blue; } .right-block { outline: 2px solid red; } .el-table { outline: 2px solid green; } — помнить, что outline у элемента внутри overflow: hidden обрезается. 4. Проверка худшего случая: все опциональные колонки + узкое окно + resize окна. 5. Если два слепых фикса подряд не помогли — останавливаться и собирать цифры, не гадать.

9. Чистка стилей (после каждой итерации правок)
Мёртвые правила: классы, которых нет в шаблоне (cell-select), правила на классы из другого компонента.
Дубликаты: одинаковые значения в базе и в медиазапросе; стилизация одного класса в двух компонентах.
Рудименты прошлых решений: закомментированные варианты (/* Было: max-height: 50vh */), временные overflow-страховки, absolute-позиционирование, оставшееся от старой схемы.
Неиспользуемые импорты в <script setup> (useRouter, dayjs, watchEffect при переходе на watch, компоненты только в комментариях).
Листенеры: добавлены — сняты; таймеры — очищены.
Каждый комментарий к стилю должен быть правдой: /* 10% от высоты */ при height: auto — врать не должен.
После смены механизма (компонент, CSS-селектор, форматтер) проверять на мёртвые хвосты: неиспользуемые импорты, старые правила :deep(), функции-дубли форматирования. Битый селектор вида .el-input__inner .el-input-number — признак того, что правило писалось под предыдущую схему.


## 10. Высота и скролл страницы (layout-уровень)

Компонент документа строится на `height: 100%` — это **обещание цепочки**: у каждого
предка до вьюпорта должна быть определённая высота (flex-цепочка от корня маршрута).
Отсутствие любого звена откатывает документ к базовой высоте (~300px у splitter).

База App.vue (было: el-header + el-main без обёртки — два блока в потоке, el-main без высоты):

```html
<el-container class="app-shell">
  <el-header v-if="isAuth"><HeaderApp /></el-header>
  <el-main>
    <router-view v-slot="{ Component }"><component :is="Component" /></router-view>
  </el-main>
</el-container>
```

```css
html, body, #app { margin: 0; padding: 0; }   /* дефолтный margin 8px body — вертикальный скролл на ВСЕХ страницах */

.app-shell { height: 100dvh; }                 /* dvh вместо vh — PWA/мобильные */

.el-main {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
```

- `overflow: inherit !important` на `.el-main` не ставить: переполнение выливается в тело.
  Скроллер страницы — **только el-main** (дефолтный `overflow: auto` EP): полоса на краю
  экрана, колесо работает в любой точке. Страницам/карточкам собственный `overflow-y: auto`
  при закреплённой высоте НЕ давать — полоса прилипает к правому краю контейнера, колесо
  работает только над контейнером.
- Страница-вкладка внутри flex-цепочки: `flex: 1 1 auto; min-height: 0; min-width: 0`.
  `height: 100%` с живым `flex: 1` на одном элементе не смешивать.
- Страница с `max-width` + `margin: 0 auto` внутри column-flex: margin auto отменяет
  stretch — нужен явный `width: 100%`, иначе страница сжимается по контенту.
- `getComputedStyle().height` у block-элемента возвращает использованную высоту даже при
  `auto` — «465px» в инспекторе НЕ признак заданной высоты. Признак: разрешается ли
  `height: 100%` у детей в реальную высоту.
- «Выглядит полноценно» ≠ «высота задана»: страница с высоким контентом маскирует
  разрыв цепочки. Проверять цифрами, не глазами.
- Тестовый стенд обязан повторять прод-цепочку: `.test-page { height: 100vh; flex column }`
  → контейнер документа `{ flex: 1; min-height: 0; display: flex; column }`.

Диагностика — подъём по предкам (первый предок с `height: auto` при block — разрыв):

```js
const climb = (sel) => {
  let el = document.querySelector(sel);
  if (!el) { console.log(sel, ': не найдено'); return; }
  while (el && el !== document.documentElement) {
    const cs = getComputedStyle(el);
    console.log(String(el.className || el.tagName).slice(0, 40).padEnd(42),
      'display:', cs.display.padEnd(7), 'height:', cs.height.padEnd(10),
      'overflowY:', cs.overflowY);
    el = el.parentElement;
  }
};
```

Замер переполнения после фиксации высоты:

```js
const probe = (sel) => { const e = document.querySelector(sel); if (!e) return;
  console.log(sel.padEnd(12), 'scrollH:', e.scrollHeight, 'clientH:', e.clientHeight,
    'переполнение:', e.scrollHeight - e.clientHeight); };
probe('html'); probe('body'); probe('.app-shell'); probe('.el-main');
```

## 11. Чек-лист нового компонента

Каждой колонке таблицы заданы width/min-width; служебные колонки с кнопками ≥ 60px
scrollbar-always-on на таблицах с горизонтальным переполнением
min-width: 0 на всех flex-звеньях; нет width: 100% при живом flex: 1
Если таблица в динамическом контейнере — doLayout() по onMounted/watch-колонок/debounced resize
Поля в ячейках — по эталону из раздела 4; высоты только через --el-input-height
Цвета — только var(--el-*) (кроме фирменных фонов)
Сетка выбора — по паттерну раздела 5 (границы, auto-fill, button, Set)
Адаптив: медиазапросы без дублей, мобильные правила точечные
Нет мёртвых классов, неиспользуемых импортов, врущих комментариев
Проверено на худшем случае: все опции включены + узкое окно

- У корня маршрута есть flex-цепочка до вьюпорта: el-container в App.vue, el-main с высотой
- Собственный `overflow-y` на странице/карточке — только если нужен скролл ВНУТРИ контейнера
- Автофокус после вставки строк — только для одиночной строки (см. раздел 12)


## 12. Автофокус при вставке строк

Асимметрия, согласованная для всех документов (приёмка, контракт, отгрузка):
- `add-row` (одна строка) — фокус в ячейку ввода последней строки: механизм «продолжай
  ввод здесь».
- `add-rows(count > 1)` — БЕЗ автофокуса: раскрытый селект/дропдаун на последней строке
  мешает обзору; пользователь заполняет сверху вниз.
- Событие `add-rows` эмитит DocTableToolbar всегда; обработчик заведён в КАЖДОМ
  документе. Известный баг: при переносе шаблона тулбара `@add-rows` забывали —
  «кнопка не работает» без единой ошибки в консоли.
- Фокус-колонка своя у каждого документа: приёмка — `gross` (вес), контракт —
  `nomenclatureId`, график — `shipmentDate`.
