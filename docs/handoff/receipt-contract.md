Конспект: приёмка по контракту — переход к реальному API
1. Что готово (этап интерфейса завершён, всё проверено на мок-данных)
Компонент	Роль	Ключевое
ReceiptContracts.vue	Главный контейнер, три таба (01 Портфель / 02 Паспорт / 03 График)	Единственная точка задания ширины экранов: max-width: 1080px; margin: 0 auto. Экраны через v-if — пересоздаются, после возврата данные свежие. Повторный вход на паспорт из таба сбрасывает cardDocId = 0. Событие open портфеля слушает контейнер
ReceiptContractPortfolio.vue	Портфель: KPI (контрактов / сумма / к отгрузке), реестр строк-кнопок, карточка выбранного, кнопка «Открыть паспорт»	Суммы считаются на фронте (вес × цена). «К отгрузке» — по графику: есть отгрузка сегодня или позже. Имена сторон — join из мета на фронте
ReceiptContractCard.vue	Паспорт контракта (редактирование): шапка, KPI, номенклатура, график поставок, действия	Всё по первому конспекту: dirty через serialize(), race-guard, el-input-number, docId: 0 — пустая форма. Секция «Логистика» (две плитки) заменена таблицей графика
ReceiptContractSchedule.vue	График поставок: секция «Ближайшие поставки» (карточки за окно 5 дней) + «Полный график» (таблица всех отгрузок с итогом по весу)	Строка = одна отгрузка, не контракт. Сортировка по дате отгрузки. «Горячая» строка — по дате (сегодня или позже), не по статусу. Правые блоки карточек фиксированной ширины (sc-weight: 110px, sc-date-col: 130px) — колонки сходятся в одну вертикаль
src/utils/dateFormat.ts	parseIsoDate (без сдвига таймзоны), relDateLabel («через N дн.» / «N дн. назад»), formatDateShort (DD.MM.YYYY), startOfToday()	Единая точка работы с датами; new Date('YYYY-MM-DD') не использовать
src/utils/numberFormat.ts	formatTwoDecimal, formatInteger, formatHighPrecision	Без изменений, используется через реестры форматтеров
Общий вид: бежевая панель #faf7f2, border-radius: 12px, padding: 24px 28px — у всех трёх экранов; ширину экраны не задают, наследуют от контейнера.

2. Модель данных (актуальная)
ts
IMetaOption { id, name }
IIndicator { id, code, measurement_unit, min_value, max_value, value_precision }
IReceiptContratMeta { contract_nomenclature_list, indicator_list, supplier_list, manufacturer_list, contract_status_list }
IReceiptContractDoc {
  id, doc_number, doc_date,
  supplier_id, manufacturer_id, status_id,
  doc_items: IReceiptContractDocItem[],
  schedule: IReceiptContractScheduleItem[],   // вместо shipment_date/receipt_date на документе
}
IReceiptContractDocItem { contract_nomenclature_id, indicator_id, indicator_value, net_weight, price }
IReceiptContractScheduleItem { shipment_date: string|null, net_weight: number|null, receipt_date: string|null }  // YYYY-MM-DD, кг
Инварианты: количество — всегда net_weight в кг; стоимость строки и суммы — расчётные, нигде не хранятся и не отправляются. Пустая ячейка → null в модели, 0 — только в payload. Поля shipment_date/receipt_date уровня документа убраны полностью (не оставлять для совместимости — фронт их игнорирует).
Номенклатура ≠ материалы: contract_nomenclature_list — отдельный справочник под контракты приёмки; общий справочник материалов (3000+ позиций) в контрактной модели не используется. Не переименовывать обратно и не подмешивать материалы.
IReceiptContractSaveResult {doc_id: number }


Примечание по типам бэкенда: в IReceiptContractDocItem поля не-nullable (number), тогда как в форме редактирования пустая ячейка — null. Локальный EditableItem в паспорте остаётся nullable, в payload — ?? 0. Следствие: «0 = не заполнено» станет фактом ответа бэкенда (см. §6).
Новые типы для списочных ответов:
ts
// Для портфеля
export interface IReceiptContractBrief {
  id: number;
  doc_number: string;
  doc_date: string;
  supplier_id: number;
  manufacturer_id: number;
  status_id: number;
  items_count: number;
  total_amount: number;
  schedule_count: number;
  next_shipment_date: string | null;
  next_receipt_date: string | null;
}

export interface IReceiptContractBriefs {
  briefs: IReceiptContractBrief[];
}

// Для графика
export interface IReceiptContractScheduleEntry {
  contract_id: number;
  doc_number: string;
  supplier_id: number;
  manufacturer_id: number;
  status_id: number;
  shipment_date: string | null;
  net_weight: number | null;
  receipt_date: string | null;
}

export interface IReceiptContractScheduleEntries {
  entries: IReceiptContractScheduleEntry[];
}
Важно: IReceiptContratDocs и связанные типы удалены как избыточные.
3. API-слой (сигнатуры фиксированы, тела меняются на HTTP)
ts
// Основные методы
fetchReceiptContractMeta(): Promise<frontend.IReceiptContratMeta>
fetchReceiptContractBriefs(): Promise<frontend.IReceiptContractBriefs>  // для портфеля
fetchReceiptContractSchedule(): Promise<frontend.IReceiptContractScheduleEntries>  // для графика
fetchReceiptContractDoc({doc_id: number}): Promise<frontend.IReceiptContractDoc>  // для паспорта
saveReceiptContractDoc(doc: frontend.IReceiptContractDoc): Promise<frontend.IReceiptContractSaveResult>

Поведение мока, которое бэкенд должен повторить:

fetchReceiptContractDoc на несуществующий id кидает ошибку — компоненты ловят try/catch и показывают ElMessage.error.
saveReceiptContractDoc возвращает {doc_id: number} id сохранённого документа. Возврат обязателен.
Новый контракт (id: 0) получает id при сохранении, и он возвращается в ответе (в моке — заплатка Math.max(...)+1).
Компоненты грузят мета и список параллельно (Promise.all) — один запрос мета обязателен.

4. Ожидаемый REST-контракт
GET /receipt-contracts/meta → IReceiptContratMeta
GET /receipt-contracts/briefs → { briefs: IReceiptContractBrief[] }
GET /receipt-contracts/schedule → { entries: IReceiptContractScheduleEntry[] } (плоский список без сортировки)
GET /receipt-contracts/:id → IReceiptContractDoc
PUT /receipt-contracts/:id / POST /receipt-contracts → { doc_id: number }

5. Решения, которые нельзя сломать при переходе на HTTP
Формат — через реестр: formatters = { money, weight, value, count } на функциях из @/utils/numberFormat, единственная точка formatCell(value, type). Локальные Intl запрещены. Разделители — только в read-only значениях, итогах, KPI.
Итоги по column.property, сводные — SUMMARY_PROPS / SCHEDULE_SUMMARY_PROPS; NaN-защита: мусор в колонке — итог не рисуется.
Race-guard загрузки (id !== props.docId после await) — при медленном HTTP нужнее прежнего; не удалять.
Dirty через serialize()-снимок без rowKey; график поставок включён в сериализацию; Сохранить/Отменить отключены на чистой форме.
Ширина задаётся один раз — в .contracts-page. Экранам max-width/margin: auto не возвращать.
Числовые ячейки — только el-input-number с :precision/:min/:max/:step; stepOf = 10 ** -(value_precision ?? 2). Пары :formatter/:parser не использовать. src/utils/numericInput.ts удалён — не воскрешать. Триады EP не поддерживает — известная открытая проблема.
Выравнивание чисел: padding: 0 8px; margin: 0 -8px на .el-input__wrapper («число + единица» — только margin-right: -8px). Паддинг обёртки не обнулять.
Даты — только через parseIsoDate/startOfToday из @/utils/dateFormat.
el-date-picker в ячейках таблицы — самый тяжёлый контрол в ячейках; при больших графиках следить за производительностью.
Карточки графика: ключ doc.id + shipment_date + idx (у строк графика нет собственного id); min-width: 0 на тянущихся блоках, фиксированные ширины на колонках дат/веса.
Агрегаты в списочных ответах считаются на бэкенде
Дата "сегодня" для портфеля — серверная (из next_shipment_date), для графика и паспорта — локальная
Сортировка графика остаётся на фронте

6. Семантика null/0 — вопрос этапа 3
Payload отправляет null → 0. Мок съедает молча, но нулевая влажность и «не заполнено» — разные вещи, а типы doc_items теперь не-nullable, т. е. нули придут с бэкенда как обычные значения. Когда известны правила валидации: либо nullable-поля в модели, либо договориться, что 0 = «не задано». До решения не трогать.

7. Открытые пункты
Полная валидация перед сохранением (пустая строка, нулевой вес, отсутствие дат, расхождение веса партий с весом номенклатуры) — на этапе 3 по правилам бэкенда.
Паспорт после сохранения нового контракта» — закрыт: form.id обновляется из ответа, контейнер обновляет cardDocId через @saved. Оставить пометку: если бэкенд начнёт нормализовать данные при сохранении (приводить числа, обрезать строки), добавить после save refetch по doc_id — сейчас его нет сознательно.
Статусы: подсветка «горячих» строк графика сейчас по дате; статусы — только пилюли. Сверить с бэкендом, не появится ли отдельный признак «к отгрузке».
Роутинг: табы внутри контейнера без vue-router. Если паспорт станет маршрутом (/contracts/:id) — контейнер распадается на страницы, сигнатуры позволяют.
Даты с временем: сортировка графика — localeCompare по ISO-строке; при появлении времени уточнить.
График на больших данных: при тесноте таблицы на 50+ партиях — возможно, убрать ООО из колонки «Стороны» (решить по живым данным).
Окно «ближайших»: константа NEAR_WINDOW_DAYS = 5, пока фиксированная; возможно, сделать настраиваемой.
Добавить контроль часового пояса для next_shipment_date

8. Чек-лист перехода на HTTP
Тела четырёх функций в src/apiReceiptContract.ts заменены на HTTP, сигнатуры не тронуты.
Ответ списка разбирается как { docs } (rawDocs.value?.docs ?? [] — уже так).
Новый контракт получает id от сервера; ответ сохранения = актуальный документ.
Ошибки сети/сервера попадают в существующие try/catch с ElMessage.error.
Инварианты §5 не нарушены; FRONTEND_STYLE_GUIDE.md актуален.
Проверено на реальных данных: пустые справочники, пустой список контрактов, контракт без строк, контракт без графика (все экраны имеют empty-text / v-else).
Переименование material → contract_nomenclature прошло во всех типах, моке и подписях UI; глобальный поиск по material_ и material_list даёт ноль вхождений в контрактных компонентах