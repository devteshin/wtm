Конспект для нового чата (вставить первым сообщением)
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
frontend-типы:

slice_date?: date → string (ошибка компиляции).
IStock объявлен дважды.
IOpertion → IOperation (+ перевести ссылки).
Индексные сигнатуры IMaterialsData/ISelectionData противоречат строковым полям → [key: string]: number | string.
pr_doc_id ослабить до number | null; сверить shape_options в живом ответе /receipt/meta (id/name или shape_id/shape_name) и подправить тип ITareOption[] → IMetaOption[] при необходимости.
material_id в IReceiptDocItem — сверить с реальностью (number vs string).
Порядок второго прохода
Прогнать чек-лист «открытых замечаний» по свежему коду — собрать фактические статусы.
Повторный осмотр изменённых мест (диалог, форматтеры, редакторы) на регрессии и новые находки.
Дозагрузить в чат то, чего не было в бандле: конец api.ts, объявления frontend.*, свежие версии исправленных файлов.