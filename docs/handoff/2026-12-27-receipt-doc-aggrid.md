
Проект: документ «Приход из производства» на AG Grid + Vue 3
Стек: Vue 3.4/3.5 + <script setup lang="ts">, AG Grid Community 32/33 (ag-grid-vue3), Element Plus, Pinia, Vite.

Задача: страница документа приёмки материалов — шапка (справа), табличная часть на AG Grid (слева), справочники из мета-эндпоинта /receipt/meta, чтение документа /receipt/docs?doc_number=|doc_id=. Сохранение — заглушка, следующий этап.

Карта файлов
text
src/components/doc-grid/
  DocGrid.vue              — обёртка AgGridVue, generic<T>, владелец строк
  useEditableGrid.ts       — фокус, Enter-автодобавление, fill handle, транзакции
  types.ts                 — DocColDef (+fillMode), DocGridApi, FillContext
  DocTableToolbar.vue      — добавить/удалить/заполнить вниз + drawer «Заполнить…»
  editors/SelectEditor.vue, MultiSelectEditor.vue — popup-редакторы на el-select-v2
src/components/doc/        — DocHeaderForm, DocField, types, options (provide DOC_OPTIONS)
src/components/documents/receipt/
  ReceiptDoc.vue           — точка входа (роутится как страница)
  receipt.config.ts        — headerFields, columns, emptyRow, createDoc, validateDoc
  receipt.mapping.ts       — docToState: IReceiptDoc → состояние
  fill/SeriesFillPanel.vue — серия номеров тары
src/components/shared/
  CreatableSelect.vue       — селект с опцией «Создать …» (мастер, шапка)
src/storeReceiptMeta.ts    — Pinia-стор меты, 8 ключей (MetaKey)
src/api.ts                 — ClientAPI (request/requestSafe/new-методы receipt)
src/store.ts               — общий стор приложения (useApplicationStore)
src/utils/numberFormat.ts  — Intl-форматтеры (formatTwoDecimal и др.)
src/types/                 — namespace frontend (IReceiptDoc, IReceiptMeta…)
Архитектурные решения (не ломать — на них всё стоит)
Владелец массива строк — shallowRef внутри DocGrid, наружу только через v-model:rows (полные замены массива) и @cell-changed (правки ячеек). Глубокие прокси Vue ломают сравнение ссылок в ag-grid и порождают дубли id (warning #290). Все добавления/удаления — через applyTransaction в useEditableGrid.
Generic-SFC: события объявлены через defineEmits([...]) без типизации — vue-tsc в generic-SFC схлопывает перегруженные сигнатуры emit.
AG Grid v32/33 особенности: event.column — Column | string | null (хелпер colIdOf), getCell нет — ячейки ищутся в DOM по [row-index]/[col-id]; маркер fill handle позиционируется по DOM.
Fill handle: anchor = {rowIndex, colId}, режимы fillMode: 'copy' | 'increment' | fn, видимость маркера — по классу is-focused на обёртке (состояние focusin/focusout, НЕ CSS :has() — scoped-стили портят селекторы атрибутами data-v).
Редакторы: popup, :teleported="false"; контракт getValue() + params.value в onMounted; Esc при открытом дропдауне глушится (stopPropagation), иначе AG Grid откатывает правку целиком; коммит на закрытии дропдауна; value обязательно инициализируется из params.value (иначе открытие на заполненной ячейке стирает значение).
Мета: один Pinia-стор, in-flight Promise против гонок, гварды ?? [], supplierWhs — копия stock_list. Конфиг колонок получает опции через cellEditorParams: () => ({...}) (лениво). Шапка — через provide(DOC_OPTIONS). assertKeys валидирует ключи справочников при инициализации модуля.
Границы данных: 0 = «реквизит не задан» в бэкенде → нормализуется в null в docToState (вход) и в nameOf (!id → пустая строка). При сохранении — зеркально null → 0.
Числа: только через @/utils/numberFormat (formatTwoDecimal для брутто/нетто, valueFormatter в колонках; итоги форматируются тем же путём).
canEdit в DocGrid различает «эхо» дефолта (def.editable === canEdit) от собственного правила колонки.
Итоги: документ считает (recomputeTotals), DocGrid только рисует pinned-строку (totalsRow prop).
Состояние на момент передачи
Работает: ввод/редактирование таблицы (селекты, мультиселект, числа), протягивание, серии тар, итоги, открытие документа по номеру, диалог подбора при нескольких документах (клик по строке → дозагрузка по doc_id), Esc-поведение редакторов, форматирование весов.

Следующий этап: реальное сохранение (onSave → эндпоинт проведения). Перед этим нужно решить: чем заполнять doc_type, что слать в pr_doc_id для нового документа, как представлять null-поля строк (0/отсутствие поля — договориться с бэкендом). Также заглушки: удаление документа.

Конспект для повторной ревизии (чек-лист второй итерации)
Проверять по файлам; статус по памяти диалога — но подтверждать кодом, бандл мог отставать от правок.

Закрыто в первой итерации (проверить, что не откатилось)
Проверка	Где
Видимость fill handle через is-focused, нет селекторов с :has() в scoped-стилях	DocGrid.vue
Esc в редакторах: dropdownOpen + onEsc + stopPropagation; value инициализируется в onMounted; отладочные console.log убраны	оба редактора
В шаблоне редакторов стоит @visible-change="onVisibleChange" (не инлайн)	оба редактора
В мультиселекте нет @change="commit"	MultiSelectEditor.vue
Мета-стор: in-flight Promise, ?? [] в apply, supplierWhs — копия	storeReceiptMeta.ts
onOpen прерывается при !meta.ready после load()	ReceiptDoc.vue
Диалог подбора: колонки через nameOf, клик по строке → fetchReceiptDoc({ doc_id }), страж opening	ReceiptDoc.vue
nameOf обрабатывает 0 как «не задано» (!id → '')	receipt.config.ts
Форматтеры весов из @/utils/numberFormat, локальная fmt2 удалена	receipt.config.ts
Открытые замечания первой итерации (не подтверждено исправление)
receipt.config.ts / ReceiptDoc.vue:

Единый isFilled (любое поле, кроме id) — использовать в onSave и validateDoc вместо трёх независимых фильтров; сейчас строка с выбранным материалом без тары молча теряется при сохранении.
Валидация: сообщения со человеческими номерами строк (№ тары / позиция), а не локальным id.
Ленивый стор в конфиге (meta создаётся на уровне модуля — риск «no active Pinia» при раннем импорте).
Мёртвый код: names в конфиге; computed selectedCount в ReceiptDoc (шаблон читает gridRef?.selectedCount напрямую); стили .series-toolbar, .field, .num-input, .lbl в ReceiptDoc.
Комментарий-заголовок в DocGrid.vue и types.ts говорит src/components/grid/... — поправить путь.
rowIndexFromPointer: указатель выше первой rendered-строки возвращает последнюю строку — заливка прыгает в конец. Добавить сравнение y < rect.top первой строки.
docToState: сверить с живым payload, убрать/обосновать Number(item.material_id) — тип говорит number, но другие документы шлют строки.
После загрузки меты при уже существующих строках — refreshCells({ force: true }).
api.ts:

request(): merge заголовков (...init.headers + requestHeaders()) — сейчас init.headers молча затирается; POST-методам добавить Content-Type.
UnauthorizedError — добавить { status: 403 }, иначе requestSafe ретраит 403 трижды.
searchOperations пишет в materials_list — реальный баг, копипаст из searchMaterials.
Легаси-долг: 403 без throw (код продолжает выполнение), alert в handleError/мутирующих методах, doLogin бросает строку, опечатка changePasswor (согласованно в store и api), мёртвые закомментированные блоки измерений, production_report_data никогда не пишется.
fetchProductionGraphData при неизвестном type возвращает undefined вместо throw.
Согласованность loading (методы только сбрасывают в finally без установки true); долгосрочно — счётчик запросов.

Исправлено 2026-12-17 (в рамках закрытия высоты/скролла):
- В DocTableToolbar эмит add-rows существовал, но ReceiptDoc его не слушал — «Добавить
  несколько строк» молча не работал. Заведён @add-rows="addRowsAndFocus".
- Асимметрия фокуса: одиночная строка — focusCell в gross; массовая вставка — без
  автофокуса (единое правило для приёмки/контракта/отгрузки).
- App.vue переведён на el-container + el-main с flex-высотой: приёмка впервые стала
  честно полновысотной (ранее 796px при окне 1080 — маскировалось контентом).
- Скроллер страницы — el-main (правка в FRONTEND_STYLE_GUIDE, разделы 10–12).


Обновлено 2026-12-24 (создание записей «на месте», prefill селектов)

CreatableSelect.vue (новый общий компонент, стоит в шапке документа «Операция» и в мастере «Материал»):
- Владеет значением внутри: v-model="inner"; наружу — эхо через update:modelValue + change.
  Одностороннее :model-value ломает подпись EP: она рисуется из внутреннего стейта и теряется
  на круге «эмит → родитель → проп».
- Опция «Создать «запрос»» (value=CREATE_TOKEN) появляется только если есть onCreate,
  запрос не пуст и нет ТОЧНОГО совпадения имени (normalize: trim + схлопывание пробелов + lower).
- Ветка токена: inner=null (откат), query='', selectKey++ (ремоунт!), nextTick → inner=prev.
  Ремоунт обязателен: el-select-v2 кэширует подпись выбранного значения и при возврате прежнего
  id после пересборки списка опций показывает голый id («2048», «3091»). Ремоунт лечит гарантированно.
- onCreate вернула id != null → inner=id, эмит наружу. Вернула null → ничего (пользователь в диалоге).
- prefill по visible-change(true): input.value = имя выбранной опции + синтетический input
  + setSelectionRange(len, len) — сценарий «допишу суффикс к существующему» («замес» → «замес - 01»).
  Инпут ищется через querySelector по обёртке с ref (ref компонента — не DOM).

Контракт создания материалов (специфика справочника материалов!):
- API создания материала возвращает id, 0 или null. 0 — имя зарезервировано материалами типа
  «проба», создавать нельзя: НЕ throw, а ElMessage.warning и остаёмся в диалоге (как в Excel-приложении).
  null — сбой/отмена: throw → ElMessage.error.
- Желательно зафиксировать в типе метода createMaterial: Promise<number> с комментарием
  (0 = имя занято «пробой», null = не создано), иначе 0 — магия.
- runCreate(kind, name, apply): дубликат по normalizeName → подстановка существующего id + info;
  иначе диалог подтверждения → API → добавление в справочник → apply(id).
  runCreate берёт normalizeName из общего модуля (раньше там была потерянная ссылка).

SelectEditor.vue (ag-grid, ячейка «Материал» и аналоги):
- Тот же prefill, но по монтированию редактора: вход в ячейку БЕЗ ввода с клавиатуры
  (двойной клик/Enter) → подставляем имя текущего значения; вход с клавиатуры (eventKey) →
  пишем только этот символ, подстановка вредна.
- Порядок внутри rAF: focus → синтетический click (открывает дропдаун; onVisibleChange сбрасывает
  query) → и только потом prefill, иначе открытие затрёт фильтр.
- Токен-логика и getValue без изменений; при отмене диалога редактор уже закрыт
  (stopEditing до диалога), артефакт «застрявшего id» в гриде не воспроизводится.

SeriesFillPanel.vue:
- Селект материала расширен до 280px (проверить на самых длинных наименованиях).
- Вместо текстовой ссылки «показать все материалы» — иконка FolderOpened в el-tooltip
  («Загрузить все опции», placement top), el-button text, v-if=materialsLimited.
  materialsLimited=true только когда список ограничен операцией; при «Приход от поставщика»
  операции нет — иконки нет, это не баг.
- Свободные диапазоны выводятся ВСЕ, без slice(0,4) и тега «ещё N».

Чек-лист этой итерации (сверять кодом, статус — по памяти диалога):
- CreatableSelect: ремоунт по selectKey в ветке токена; на отмене в поле прежняя опция С ИМЕНЕМ.
- Родители не получают эмит на отмене создания (operationId/material не «загрязнены» токеном или id).
- SelectEditor: prefill только при пустом eventKey; фильтр после подстановки сужает список.
- Master: создание материала из мастера и из шапки проходят оба сценария (создать/отмена).
- В стилях SeriesFillPanel остался мёртвый класс .all-materials (остаток текстовой ссылки) — убрать.
- Открытые хвосты: возврат фокуса в CreatableSelect после ремоунта при отмене; высота блока
  свободных номеров на материале без занятых номеров (если теги разрастутся — блок со скроллом).

Обновлено 2026-12-27 (пресеты из журнала, лочка шапки, disabled в CreatableSelect)

Общая ссылка: слой журнала, пресетов и лочки подробно описан в новом гайде
`2026-12-27-receipt-journal.md`. Ниже — только правки этого документа.

ReceiptDoc больше не «роутится как страница» (карта файлов выше): он монтируется в overlay
из ReceiptOverlayHost.vue и получает пресеты пропсами. Пункт карты файлов поправить при следующей
ревизии.

- ReceiptDoc принимает props `lockType` / `presetOperationId` / `presetWarehouseId`; пресеты
  пишутся в doc при создании и в startNewDoc — после «Очистить» лочка сохраняется
  (осознанный дизайн).
- headerFields: opts переведён с одного `lockRequisites` на пер-полевые флаги
  `lockType` / `lockOperation` / `lockWarehouse`. Один булев на несколько реквизитов провоцировал
  расхождения (склад лочился, операция — нет при одинаковом механизме). Новые документы — сразу
  пер-полевые флаги.
- DocField: ветка `field.onCreate` (CreatableSelect) теперь передаёт
  `:disabled="field.disabled === true"` — раньше флаг терялся, и лоченное поле оставалось активным.
- CreatableSelect: новый проп `disabled`; пробрасывается в el-select и на кнопку «создать»
  (в залоченном поле создание бессмысленно). Регресс-проверка: в незалоченном режиме создание
  работает как раньше.
- Стиль: опциональные флаги нормализуются строгим сравнением — `disabled === true` в рендерах,
  `!= null` в решениях о лочке. Короткая форма `:disabled="field.disabled"` работала бы так же,
  но строгая защищает от «правдивого мусора» (строка/объект в конфиге молча лочат поле) и даёт
  детерминированный DOM.
- beforeUnload: `e.preventDefault()` + `(e as { returnValue?: string }).returnValue = ''`.
  returnValue deprecated в lib.dom — хинт осознанно давится кастом: Firefox и старые Chromium
  показывают диалог только по returnValue. Оба механизма безвредны и не дублируют друг друга.
- Отладка overlay: не вставлять `{{ console.log(...) }}` в шаблон (пустой текстовый узел в DOM,
  лог срабатывает и при закрытии) — точечный лог через `watch(() => ov.state, ...)` или
  Pinia-инспектор.

Не по теме этого гайда (но учтено в журнальном): query-хелперы бэкенда (`query_int` c keyword-only
`required`), опциональные фильтры журнала (`stock_id`/`operation_id` без default), правки
build_journal_filters — см. гайд журнала.
