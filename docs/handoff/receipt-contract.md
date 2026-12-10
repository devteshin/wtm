Конспект: приёмка по контракту — переход к реальному API
1. Что готово (интерфейс завершён, работает на реальном API)
Компонент	Роль	Ключевое
ReceiptContracts.vue	Главный контейнер, три таба (01 Портфель / 02 Паспорт / 03 График)	Единственная точка задания ширины экранов, теперь по табам: .page-portfolio/.page-schedule — 1080px, .page-card — 1440px (паспорт — единственный широкий экран). Экраны через v-if — пересоздаются. Повторный вход на паспорт сбрасывает cardDocId = 0; событие open портфеля и saved паспорта слушает контейнер
ReceiptContractPortfolio.vue	Портфель: KPI, реестр строк-кнопок, карточка выбранного, «Открыть паспорт»	Данные — плоский briefs (§2), агрегаты с бэкенда. «К отгрузке» — next_shipment_date !== null (серверное «сегодня»). Имена сторон — join из мета на фронте
ReceiptContractCard.vue	Паспорт контракта: шапка, KPI, номенклатура, график поставок, действия	Кнопки «Сохранить»/«Отменить» — в шапке (.head-actions, справа в head-row), футера нет. Таблицы с max-height (480/320) — sticky-заголовок и итог внутри, страница не растёт с данными. dirty через serialize(), race-guard с гашением loading в finally. docId: 0 — пустая форма
ReceiptContractSchedule.vue	График: «Ближайшие поставки» (карточки, окно NEAR_WINDOW_DAYS = 5) + «Полный график» (таблица с итогом по весу)	Строка = одна отгрузка (плоский entries). Сортировка по дате — на фронте. «Горячая» строка — по дате, не по статусу. Правые блоки карточек фиксированной ширины (sc-weight: 110px, sc-date-col: 130px)
src/utils/dateFormat.ts	parseIsoDate (без сдвига таймзоны), relDateLabel, formatDateShort (DD.MM.YYYY), startOfToday()	Единая точка работы с датами; new Date('YYYY-MM-DD') не использовать
src/utils/numberFormat.ts	formatTwoDecimal, formatInteger, formatHighPrecision	Используется через реестры форматтеров, локальные Intl запрещены
Общий вид: бежевая панель #faf7f2, border-radius: 12px, padding: 24px 28px у всех экранов; ширину экраны не задают.

2. Модель данных (актуальная)
ts
IMetaOption { id, name }
IIndicator { id, code, measurement_unit, min_value, max_value, value_precision }  // без order_num
IReceiptContratMeta {
  contract_nomenclature_list,  // отдельный справочник, НЕ общий справочник материалов (3000+)
  indicator_list,              // плоский список; порядок — ответственность бэкенда
  supplier_list, manufacturer_list, contract_status_list
}
IReceiptContractBrief {        // портфель, плоский
  id, doc_number, doc_date, supplier_id, manufacturer_id, status_id,
  items_count, total_amount,           // агрегат бэкенда
  schedule_count, next_shipment_date,  // ближайшая отгрузка «сегодня или позже» по серверной дате
  next_receipt_date
}
IReceiptContractBriefs { briefs: IReceiptContractBrief[] }
IReceiptContractScheduleEntry { // график, плоский: контракт × партия
  contract_id, doc_number, supplier_id, manufacturer_id, status_id,
  shipment_date: string|null, net_weight: number|null, receipt_date: string|null
}
IReceiptContractScheduleEntries { entries: IReceiptContractScheduleEntry[] }
IReceiptContractDoc { id, doc_number, doc_date, supplier_id, manufacturer_id, status_id,
  doc_items: IReceiptContractDocItem[], schedule: IReceiptContractScheduleItem[] }
IReceiptContractDocItem { contract_nomenclature_id, indicator_id, indicator_value, net_weight, price }
IReceiptContractScheduleItem { shipment_date: string|null, net_weight: number|null, receipt_date: string|null }
IReceiptContractSaveResult { doc_id: number }   // ответ сохранения — только id
Удалены и не воскрешать: IReceiptContractDocs/fetchReceiptContractDocs, IIndicatorSet (+ order_num), поля material_list/material_id, даты уровня документа shipment_date/receipt_date.

Инварианты:

количество — всегда net_weight в кг; стоимость строки и суммы — расчётные (в списках — агрегат бэкенда, в паспорте — считает фронт; источники не смешивать);
пустая ячейка → null в модели, 0 — только в payload; даты — null или ISO YYYY-MM-DD, "" не слать;
номенклатура ≠ материалы: contract_nomenclature_list — отдельный справочник под контракты; не подмешивать материалы;
бэкенд отдаёт все даты ISO (нативный DATE из MySQL, без DATE_FORMAT в SQL); UI-форматирование — только на фронте через formatDateShort;
«сегодня» в портфеле — серверное (внутри next_shipment_date), в графике/паспорте — локальное (startOfToday); расхождение на стыке суток — известное допущение.
Примечание: в IReceiptContractDocItem поля не-nullable (number), в форме редактирования пустая ячейка — null (локальный EditableItem остаётся nullable, payload — ?? 0). «0 = не заполнено» — факт ответа бэкенда (§6).

3. API-слой (реальное API уже подключено)
ts
fetchReceiptContractMeta(): Promise<frontend.IReceiptContratMeta>
fetchReceiptContractBriefs(): Promise<frontend.IReceiptContractBriefs>
fetchReceiptContractSchedule(): Promise<frontend.IReceiptContractScheduleEntries>
fetchReceiptContractDoc(params: { doc_id: number }): Promise<frontend.IReceiptContractDoc>
saveReceiptContractDoc(doc: frontend.IReceiptContractDoc): Promise<frontend.IReceiptContractSaveResult>
Все компоненты грузят мета и список параллельно (Promise.all).
Обёртка { doc_id } в fetchReceiptContractDoc — на фронте; остальные функции без обёрток.
Ошибки — через существующие try/catch с ElMessage.error, текст — e?.message ?? 'Не удалось …'.
Мок удалён; его поведение, которое должен повторять бэкенд: несуществующий id при загрузке — ошибка; при сохранении нового контракта — назначение id и возврат { doc_id }.
4. REST-контракт (фактический, сверить с бэкендом)
GET /receipt-contracts/meta → IReceiptContratMeta
GET /receipt-contracts/briefs → { briefs: IReceiptContractBrief[] }
GET /receipt-contracts/schedule → { entries: IReceiptContractScheduleEntry[] } — плоский список без сортировки, порядок держит фронт
GET /receipt-contracts/:id → IReceiptContractDoc
PUT /receipt-contracts/:id / POST /receipt-contracts (новый, id: 0) → { doc_id: number }
Сохранение: после ответа паспорт фиксирует doc_id в обоих местах (loadedDoc.id и form.id — иначе повторный save пойдёт POST-дублем), переснимает snapshot, эмитит saved(docId); контейнер по saved обновляет cardDocId. Refetch после сохранения не делается сознательно — если бэкенд начнёт нормализовать данные при сохранении, добавить refetch по doc_id (место: после записи id, до переснятия snapshot).

5. Решения, которые нельзя сломать
Формат — через реестр: formatters = { money, weight, value, count } на функциях из @/utils/numberFormat, единственная точка formatCell(value, type).
Итоги по column.property, сводные — SUMMARY_PROPS / SCHEDULE_SUMMARY_PROPS; NaN-защита: мусор в колонке — итог не рисуется.
Race-guard загрузки: захват id = props.docId до await, проверка после; в finally loading гасит только актуальный вызов; при переходе на HTTP добавить ту же проверку в catch (чтобы ошибка устаревшего вызова не показывалась).
Dirty через serialize()-снимок без rowKey; график включён в сериализацию; кнопки disabled на чистой форме.
Ширина по табам (.page-* в контейнере) — экранам max-width не возвращать; колонка «Материал» в паспорте — min-width: 260, show-overflow-tooltip в read-only.
Числовые ячейки — только el-input-number с :precision/:min/:max/:step; stepOf = 10 ** -(value_precision ?? 2). Пары :formatter/:parser не использовать. src/utils/numericInput.ts удалён. Триады EP не поддерживает — известная открытая проблема.
Выравнивание чисел: padding: 0 8px; margin: 0 -8px на .el-input__wrapper («число + единица» — только margin-right: -8px). Паддинг обёртки не обнулять.
Даты — только через parseIsoDate/startOfToday из @/utils/dateFormat; сравнение ISO-дат в моке — строковое, без new Date.
el-date-picker в ячейках таблицы — самый тяжёлый контрол в ячейках; при больших графиках следить за производительностью.
Карточки графика: ключ contract_id + shipment_date + idx; min-width: 0 на тянущихся блоках.
Таблицы паспорта — с max-height (номенклатура 480, график 320): sticky-заголовок и sticky-итог — штатно от EP; высоты — константы, при необходимости привязать к окну.
Действия паспорта — в шапке (.head-actions в head-row, margin-left: auto); футер и sticky-варианты не используются.
6. Семантика null/0 — открытый вопрос
Payload отправляет null → 0. Нулевая влажность и «не заполнено» — разные вещи; типы doc_items не-nullable, нули приходят как обычные значения. Когда известны правила валидации: nullable-поля в модели или договориться, что 0 = «не задано». До решения не трогать.

7. Открытые пункты
Полная валидация перед сохранением (пустая строка, нулевой вес, отсутствие дат, расхождение веса партий с весом номенклатуры) — по правилам бэкенда.
next_shipment_date считается по серверной дате — сверить часовой пояс.
Сортировка графика — localeCompare по ISO-строке на фронте; при появлении времени в датах уточнить.
el-select номенклатуры — локальный filterable затормозит на нескольких тысячах опций; при росте справочника — remote-filterable select или ленивая подгрузка.
Статусы: «горячие» строки графика — по дате; сверить с бэкендом, не появится ли отдельный признак «к отгрузке».
Роутинг: табы без vue-router; если паспорт станет маршрутом (/contracts/:id) — контейнер распадается на страницы, сигнатуры позволяют. Тогда же можно вернуться к sticky-шапке паспорта.
На живых данных сверить: набор indicator_id по строкам номенклатуры (на скрине у всех строк «Мо» — проверить, не подтягивается ли показатель не оттуда).
8. Чек-лист (переход на HTTP выполнен, пункты — для регресса)
Ответы списочных эндпоинтов — { briefs } / { entries }.
fetchReceiptContractDoc({ doc_id }); ошибки — существующие try/catch.
Новый контракт получает id от сервера; повторный save — PUT, не POST-дубль.
Все даты — ISO или null (не "", не dd.mm.yyyy).
Глобальный поиск по material_, material_list, IIndicatorSet, order_num, fetchReceiptContractDocs по src/ — ноль вхождений.
Инварианты §5 не нарушены; FRONTEND_STYLE_GUIDE.md актуален.
Проверено: пустые справочники, пустой список, контракт без строк, контракт без графика, контракт с 20+ строками (скролл таблиц, sticky-итог, кнопки в шапке всегда доступны).
