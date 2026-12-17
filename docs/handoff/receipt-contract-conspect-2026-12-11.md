# Конспект: receipt-contract (паспорт контракта поставки)

> Обновлён по итогам итерации 2026-12-11. Заменяет предыдущую версию конспекта по этой фиче.
> Разделы: состояние фичи, архитектура, паттерны и грабли, БД, отложенное.

## 1. Состав фичи (все экраны рабочие, на реальном API)

- **Портфель контрактов** (`ReceiptContractPortfolio.vue`) — KPI (контрактов, сумма портфеля, к отгрузке), реестр с деталями справа. Данные из сводной `fetchReceiptContractBriefs` + мета. Сумма портфеля — из сводной бэкенда; паспорт считает сам по строкам. «К отгрузке» — по наличию `next_shipment_date` (серверное «сегодня»). Автофокус первой строки реестра через `watch(briefs, …, { immediate: true })`.
- **Паспорт контракта** (`ReceiptContractCard.vue`) — шапка, KPI (сумма, позиций, вес), номенклатура (DocGrid), график поставок (DocGrid), мастер заполнения, создание номенклатуры из селекта (вариант Б), **удаление документа** (новое).
- **График поставок** (`ReceiptContractSchedule.vue`) — карточки ближайших поставок (окно 5 дн.) + полный график в el-table с итогами. Порядок строк — на фронте.
- **Родитель с табами** (`ReceiptContracts.vue`) — портфель / паспорт / график, экраны через `v-if` (перемонтируются → свежие списки).

## 2. Слой doc-grid (общая инфраструктура)

### DocGrid.vue
- Единственный владелец массива строк — `shallowRef` (deep-прокси Vue ломают сравнение ссылок ag-grid, дубли id, warning #290).
- Эхо-подавление: собственные структурные изменения (`onRowsChanged → update:rows → props.rows`) не перезагружают rowData; проходят только внешние замены (загрузка документа, revert, мастер). Флаг `suppressRowsWatch`.
- Runtime-объявление событий через `defineEmits([...])` + `(emit as any)`: vue-tsc в generic-SFC схлопывает перегруженные сигнатуры (PrettifyLocal теряет overloads).
- Колонки подаются реактивно после загрузки меты (`watch(wrappedColumns)` → `setGridOption('columnDefs')` + `refreshCells`).
- `getRowId`: `String(p.data?.id ?? 'pinned')` — у pinned-строки служебный id.
- `enterNavigatesVerticallyAfterEdit: true` — Enter уводит вниз, как Excel; `undoRedoCellEditing: true`; сортировка колонок отключена (ломает порядок серийного ввода).
- Прокидывание `onCreateOption` в cellEditorParams всех SelectEditor-колонок (wrappedColumns, ловит и строковый ключ, и прямую ссылку).

### useEditableGrid.ts
- Fill handle (протягивание): якорь по `onCellFocused`/`onCellEditingStopped`, маркер у последней отредактированной ячейки, DOM-поиск ячеек (у GridApi v36 нет getCell). Видимость маркера — пересечение с видимой полосой тела (заголовок сверху, pinned-строка снизу), проверка рендерится в `requestAnimationFrame` (буферные строки за вьюпортом).
- `fillMode` колонки: `'copy'` (по умолчанию) | `'increment'` | функция — точка предметной логики (график: даты сдвигаются на offset, приёмка едет вместе с отгрузкой).
- Enter-автодобавление: флаг `pendingAppend` в `onCellKeyDown` → обработка в `onCellEditingStopped` (когда навигация ag-grid завершена). Гейт `canAppend` — функция над строками.
- `colIdOf`-хелпер: в v36 `event.column` типизирован `Column | string | null`, прямые `.getColId()` не работают.
- Команды через defineExpose: `setCellValue` (RowNode.setDataValue), `appendRows`, `removeSelectedRows`, `clearAll`, `fillDown`, `focusCell`, `getApi`, `selectedCount`.

### Редакторы ячеек — общий паттерн (SelectEditor, MultiSelectEditor, DateEditor)
Паттерн старта правки (проверен на практике):
1. **Обёртка `shellRef`** — для поиска внутреннего инпута компонента EP.
2. **`requestAnimationFrame`-фокус**: ag-grid после монтирования сам ставит фокус на контейнер редактора и перебивает синхронный `focus()` — фокусим инпут кадром позже.
3. **Синтетическое событие открытия панели**: у селектов — `click`, у даты-пикера — **`mousedown`** (в picker.vue EP на инпуте `@mousedown="onMouseDownInput"`, click лишь останавливает всплытие — синтетический click у пикера не работал).
4. **eventKey**: ag-grid глотает первый символ и отдаёт его редактору через `params.eventKey` — вручную пишем в инпут + dispatch `input`. У селектов срабатывает фильтрация; у SelectEditor ручная фильтрация (`filter-method`), у MultiSelect — встроенная.

Общие механизмы редакторов:
- **Esc**: EP слушает глубже, на инпуте, и сам закрывает панель; редактор делает `e.stopPropagation()`, чтобы событие не дошло до ag-grid (иначе грид отменит правку целиком). Второй Esc (панель закрыта) — коммит.
- **Коммит на закрытие панели** через `@visible-change`.
- **getValue при обрыве** возвращает прежнее значение, не null и не токен.

### SelectEditor — особенности
- Ручная фильтрация: заданный `filter-method` отключает встроенную у EP; `query` сбрасывается на открытие панели (`onVisibleChange`).
- **«Создать …»** (вариант Б): токен `__create__` не пересекается с реальными id; опция появляется только на непустой запрос без точного совпадения (нормализация: trim, схлопывание пробелов, lowercase). Union-модель value (number | string): select-v2 может временно держать токен — getValue фильтрует по `typeof`. При выборе токена: правка НЕ коммитится, редактор закрывается ДО диалога, вызывается `onCreate(name, {rowId, colId})`.
- Ширина панели = ширине колонки (`params.column.getActualWidth()`).

### DateEditor — особенности
- `popper-class="ag-custom-component-popup"` + телепорт панели в body: попап подчиняется контракту ag-grid (закрытие при клике вне грида, скролле).
- Открытие панели — синтетический `mousedown` (см. паттерн), не click.
- `automatic-dropdown`, `:clearable="false"`, `value-format="YYYY-MM-DD"` (ISO — граница с бэкендом).
- ⚠️ В приложенной версии остался диагностический `console.log('[DateEditor] popupOpen…')` в nextTick — **убрать** перед финализацией.

### Известное расхождение попапов (задокументировано, унификация отложена)
- Селекты: `:teleported="false"` — панель живёт внутри ячейки.
- Дата: телепорт в body + `ag-custom-component-popup`.
- Оба работают; при унификации переводить селекты на схему даты (`popper-class` + без teleported=false) — правка только редакторов, грид не затрагивается.
- Хвост: `selectRef` в SelectEditor/MultiSelectEditor объявлен, но не используется (фокус идёт через shellRef).

## 3. Карточка контракта

### Состояние и граница данных
- Типы строк/шапки — в `contract.config.ts`; маппинг (docToState / stateToPayload) — в `receipt-contract.mapping.ts`.
- Конвенция «0 = не задано на бэкенде»: на вход `x || null` (в docToState), на выход `x ?? 0` (в stateToPayload). Применимо к supplier_id, manufacturer_id, status_id, id строк справочников.
- id строк: серверные или временные отрицательные (`nextTempId`, --tempId) — только для getRowId, **в payload не уходят**; бэкенд делает полную замену (delete + insert, Вариант А).
- Даты — ISO `YYYY-MM-DD` или null; `""` не пропускаем (`|| null`).
- Dirty-снимок: `JSON.stringify(stateToPayload(...))` — снимок и payload строятся одним кодом, разойтись не могут; пустые строки в снимок не попадают (добавленная пустая строка не делает форму «грязной»).

### Валидация при сохранении
Номер, дата документа, отсутствие неполных строк графика (`hasIncompleteSchedule` — частично заполненная блокирует), строки номенклатуры с реквизитами, но без позиции. После сохранения: `loadedDoc.id` и `header.id` фиксируем в обоих местах — иначе повторный save пойдёт POST-дублем.

### Гейты
- График: строка добавляется (Enter и кнопка) **только если все существующие строки полны** (`canAppendScheduleRow` = все три реквизита). Инвариант домена.
- Инвариант сортировки графика: по дате отгрузки, null-даты всегда в хвосте (`sortScheduleRows`); правка даты отгрузки переставляет строку (в `onScheduleCellChanged` через nextTick).
- Смена показателя в номенклатуре: значение приводится к min/max и точности нового показателя, refreshCells по узлу.
- Смерть итогов: документ считает (`computeItemTotals` / `computeScheduleTotals`), DocGrid только рисует pinned-строку; NaN-защита на рендере.

### Удаление документа (вертикаль целиком)
- Кнопка `danger plain` в head-actions слева от «Сохранить»; видна только у сохранённого документа (`canDelete = Boolean(loadedDoc)`) — у нового удалять нечего.
- Подтверждение различает два случая: с несохранёнными правками — явное предупреждение о потерях; чистый — номер контракта в сообщении.
- API: `deleteReceiptContractDoc({ doc_id })` → POST `${BASE_URL}/receipt/contract/delete`, **body JSON** (НЕ query!), ответ `IReceiptContractDeleteResult { ok: boolean }`. Промис обязательно возвращать (`return await this.request<…>`) — иначе catch на фронте не срабатывает и тост успеха звучит до ответа.
- Хендлер: читает JSON body, валидация doc_id (int > 0), ответ `{"ok": True}` собирается в хендлере (db-функция ничего не возвращает). Ошибки — 500 (не 409; 409 — только про конфликт состояния), наружу — короткое сообщение, traceback в лог.
- db-функция: один `DELETE FROM receipt_contract_doc WHERE id = …` + **`await conn.commit()` обязателен** (пул в autocommit=False; без коммита транзакция откатывается при возврате коннекта — «удалил, а после F5 документ вернулся»). Пустой `except: raise` не оставлять.
- Идемпотентность: повторное удаление несуществующего id — MySQL вернёт affected rows = 0 без ошибки → `{"ok": True}`. Не превращать в 404 без нужды.
- FK-каскад подтверждён в DDL (см. §5) — дети удаляются автоматически, явный DELETE не нужен.

### Родитель: реакция на удаление
- `@deleted="onDeleted"`: сброс `cardDocId` **по совпадению id** (страховка от выкидывания чужого контекста) + `view = 'portfolio'`.
- Тост НЕ дублируется: успех показывает карточка, родитель только навигация.
- Обновление списка портфеля бесплатно: `v-if`-экраны перемонтируются → рефетч сам.
- Таб «Паспорт» после удаления: `switchTo` сбрасывает docId в 0 → пустая форма нового документа.
- Известный риск UI-переходов: docId живёт в ref, не в URL — F5 сбрасывает на портфель; если появится роутинг — заменить push на replace при удалении (чтобы «назад» не возвращало на удалённый документ).

## 4. Тулбар (DocTableToolbar.vue)
- Кнопки: плюс (одна строка), **шеврон с дропдауном (5 / 10 / другое…)** — новое, удалить выбранные (disabled при selectedCount = 0), заполнить вниз, «Заполнить…» (только при наличии слота fill-panel).
- «Другое количество» — ElMessageBox.prompt, паттерн `/^\d{1,3}$/`, потолок 999.
- События: `add-row` (одна) и `add-rows(count)` — в карточке оба заведены на обработчики с `count = 1` по умолчанию. Известная избыточность: пары addItem/addItems и addScheduleItem/addScheduleItems отличаются только дефолтом — при рефакторинге схлопнуть в один обработчик на грид.
- ⚠️ **Грабля: `el-tooltip` внутри default-слота `el-dropdown` ломает дропдаун** — клик-обработчик и ref вешаются на триггер, тултип оборачивает кнопку и ref наружу не отдаёт; меню не открывается. Решение: нативный `title` на кнопке-триггере (или тултип на span-обёртке / внутри dropdown-item).
- Исправленный баг: `v-model` дровера был привязан к computed `hasFillPanel` (пишущий computed — всегда true при наличии слота). Теперь `v-model="fillVisible"`, `hasFillPanel` — только для v-if кнопки.

## 5. БД (DDL подтверждён)

```sql
receipt_contract_doc(id PK AI, doc_number varchar(300) NOT NULL, doc_date date NOT NULL,
  supplier_id int NOT NULL, manufacturer_id int NULL, status_id int NULL,
  UNIQUE KEY (doc_number, doc_date, supplier_id))
receipt_contract_items(id PK AI, doc_id FK→doc ON DELETE CASCADE,
  contract_nomenclature_id NULL, indicator_id NULL, indicator_value decimal(10,2),
  net_weight decimal(12,2), price decimal(10,2))
receipt_contract_schedule(id PK AI, doc_id FK→doc ON DELETE CASCADE,
  shipment_date date NULL, net_weight decimal(12,2), receipt_date date NULL)
```

Замечания:
- **UNIQUE (doc_number, doc_date, supplier_id)**: дубликат контракта невозможен на уровне БД. При сохранении дубликата save на фронте покажет текст из detail хендлера — убедиться, что там человекочитаемое сообщение, а не сырой SQL-ошибкой.
- supplier_id NOT NULL (без DEFAULT) — конвенция «0 = не задано» обязана соблюдаться кодом; кандидат на отложенную миграцию на NULL (см. §7).
- Точность money/weight — 2 знака (decimal 10,2 / 12,2), согласована с formatTwoDecimal.
- shipment_date и receipt_date NULLable — null-даты в графике легальны в схеме (хвост сортировки).

## 6. Мастер заполнения (ScheduleFillPanel)
- Режимы: append (остаток = вес контракта − вес графика) / replace (весь контракт).
- Сценарии веса: both (count × вес, гейт превышения остатка — блокировка), onlyCount (остаток делится поровну, дробный хвост в последней), onlyWeight (count = ceil(остаток/вес), последняя забирает недовес).
- Превью (`preview`) и `onApply` считают одной формулой — не расходятся. Поле «время доставки в днях» = receiptOffset, входит в автоформирование.
- Пределы: count ≤ 120 в UI, `MAX_FILL_ROWS = 500` в билдере `buildScheduleFillRows`.
- Сдвиг графика: `shiftScheduleRows` — с даты fromDate включительно, receiptDate едет вместе с shipmentDate, null остаётся null.
- Даты: арифметика через ISO-парсинг без таймзонных сюрпризов (`parseIsoDate` / addIsoDays по локальным компонентам или Date.UTC — без смешения).

## 7. Хвосты чистки (кандидаты, не срочные)
1. DateEditor: убрать диагностический console.log.
2. DocGrid: неиспользуемый импорт ICellEditorParams.
3. ReceiptContractCard: неиспользуемые formatInteger и onBeforeUnmount.
4. Portfolio: закомментированный импорт из несуществующего `@/apiReceiptContract` (рудимент Mock-эпохи).
5. Schedule: мёртвый CSS `.sc-dates`.
6. Схлопнуть пары addItem/addItems, addScheduleItem/addScheduleItems.
7. selectRef в селект-редакторах — либо использовать, либо убрать.

## 8. Отложенные задачи
- **Undo-снэкбар после удаления** (8–10 с, кнопка «Отменить»): требует soft delete в схеме (флаг deleted) и хендлер восстановления; портфель строку скрывает сразу. Кандидат на следующую итерацию.
- **Унификация попапов селектов** на контракт `ag-custom-component-popup` (см. §2). Менять работающее ради единообразия не обязательно.
- MultiSelectEditor: при плотных строках с 3–4 тегами проверить `collapse-tags` vs `collapse-tags-tooltip` (видимость всех выбранных).
- «Заполнить график» можно перенести в тулбар через слот fill-panel (после фикса drawer безопасно).
- Обработка битого docId при прямом заходе по URL: «документ не найден» → аккуратно в портфель, а не пустая форма.
- supplier_id: миграция с конвенции «0 = не задано» на NULLable (согласовано было временным решением совместимости с Excel-алгоритмами).
- Рефакторинг: Вариант А (полная замена строк) — при больших графиках рассмотреть дельту (upsert по id).

## 9. Layout и скролл (итоги 2026-12-17)

### Root cause ограничения высоты документа отгрузки
App.vue рендерил el-header и el-main БЕЗ el-container: el-main не получал flex-высоту,
растал по контенту → height: 100% / flex: 1 ниже по цепочке работали «вхолостую».
Приёмка НЕ была эталоном: у неё тоже 796px из 1080 — высокий контент маскировал разрыв.
Единственная настоящая цепочка была на тестовом стенде (height: 100vh).

Сделано:
- App.vue: el-container.app-shell (height: 100dvh), el-main flex:1 / min-height:0 /
  min-width:0 / display:flex / column.
- style.css: html, body, #app { margin: 0; padding: 0 } (убран лишний скролл);
  `overflow: inherit !important` на el-main УДАЛЁН.
- .page-card: width: 100%; max-width: 1440px; flex: 1 1 auto; min-height: 0; min-width: 0.
  overflow-y: auto с карточки снят — скроллер страницы только el-main (полоса у края
  экрана, колесо в любой точке).
- Регресс-чек: sticky-row липнет теперь к el-main; .top-padding (top: 7.8rem) — кандидат
  на пересмотр, компенсация хедера больше не нужна при скролле внутри el-main.

### Позиция скролла при переходе карточка ↔ документ отгрузки
Сброс scrollTop «в лоб» ломает возврат: после закрытия документа карточка открывается
сверху, список отгрузок теряется. Симметричное решение в ReceiptContracts.vue:
- openShipmentDoc(id): savedScrollTop = scrollTop el-main; открыть документ; nextTick →
  scrollTo(0).
- closeShipmentDoc: shipmentDocOpen = false; nextTick → scrollTo(savedScrollTop)
  (nextTick обязателен: без него контент укорочен и scrollTop clamped).
- Оба входа (dblclick по отгрузке и «Добавить отгрузку») идут через один openShipmentDoc.
- Известный хвост: обращение к .el-main через querySelector — оформить комментарием
  «почему так»; идеал — provide/inject от layout.
- Опция «идеал» при заметном сдвиге после сохранения отгрузки: якорить по id строки
  (scrollIntoView), не по пикселям.

### add-rows во всех трёх документах
Асимметрия фокуса count === 1 (см. гайд, раздел 12) применена в ReceiptContractCard
(номенклатура + график) и ContractShipmentDoc; в ReceiptDoc событие @add-rows было
НЕ заведено — исправлено (addRowsAndFocus, фокус в gross).


