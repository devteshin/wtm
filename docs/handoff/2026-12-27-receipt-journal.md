# Гайд: журнал приёмки и операторский режим (overlay)

Стек: Vue 3.4/3.5 + `<script setup lang="ts">`, vue-router (history mode), Pinia, Element Plus, Vite; бэкенд — aiohttp + asyncpg. Документ приёмки и его шапка описаны в `2026-12-24-receipt-doc-aggrid.md` — ниже он называется «документ». Этот гайд — про слой между журналом операций и документом: как передаются пресеты, как лочатся реквизиты и как строится построчный журнал.

## Задача

Оператор в журнале операций кликает по строке — открывается журнал документов приёмки, предзаполненный операцией и складом из строки. Реквизиты, преданные журналом, пользователь менять не может (лочка). Новый документ и существующий открываются из одного overlay. Также работает обычный журнал без пресетов (фильтры опциональны).

## Карта файлов

```
src/components/documents/journal/      — страница журнала документов; журнал операций
  journal.types.ts                     — ReceiptKind ('supplier' | 'production'), типы JournalQuery
src/components/documents/receipt/
  ReceiptOverlayHost.vue                   — хост overlay: стор -> пропсы документа
  ReceiptDoc.vue                       — документ (см. гайд документа)
src/stores/receiptDocOverlay.ts        — состояние overlay (kind, docId, пресеты, lockType)
src/documents/receipt/receipt.config.ts — headerFields (пер-полевые лочки), columns, validateDoc
src/components/doc/
  DocHeaderForm.vue                    — форма шапки: проксирует конфиги в DocField
  DocField.vue                         — рендер поля по типу; ветка onCreate -> CreatableSelect
src/components/shared/CreatableSelect.vue — селект с onCreate (+ проп disabled)
src/api.ts                             — fetchReceiptJournal, buildQuery
```

Бэкенд (aiohttp):
```
query_int / query_date                  — хелперы query-параметров
get_receipt_journal                     — GET /receipt/journal
build_journal_filters / select_receipt_journal — db-слой
```

Имена файлов страницы журнала в карте даны по структуре проекта — при расхождении править здесь.

## Архитектура: два URL, две сборки

На один клик оператора рождаются **два независимых адреса** — путать их нельзя:

1. **URL приложения** (адресная строка): `/receipts/journal/production?op=2048&wh=1`. Собирается vue-router'ом из конфига маршрута (`name: 'receipt-journal'`, `path: '/receipts/journal/:kind'`) плюс `params.kind` и `query { op, wh }`. Scheme/host/port — от dev-сервера Vite. `router.push` меняет адрес через `history.pushState` без перезагрузки страницы.
2. **API-запрос** (Network в DevTools): `GET /receipt/journal?doc_type=1&page=1&page_size=100&stock_id=1&operation_id=2048`. Собирается независимо: `JournalQuery` -> `buildQuery` -> `fetchReceiptJournal`. Проксируется dev-сервером на бэкенд.

Совпадение `2048` в обоих — не совпадение, а следствие общего источника: оба параметра идут из кликнутой строки операции. Между URL-ом приложения и API-запросом **нет прямого перевода**.

## URL — первоисточник состояния

```
/receipts/journal/production?op=2048&wh=1
   params.kind = 'production'     (вид приёмки)
   query.op    = id операции       (пресет)
   query.wh    = id склада         (пресет)
```

- Журнал перечитывается по `watch(route.fullPath)`: смена query руками или назад/вперёд — перезагрузка данных.
- Пустые опциональные фильтры в query не попадают (отсекаются при сборке).
- Компонент журнала читает только `route.query.op/wh` и никогда не видит `doc_type` — перевод на язык бэкенда живёт в API-слое.

## Пресеты и лочка реквизитов: цепочка из четырёх звеньев

```
журнал -> overlay-стор -> ReceiptOverlayHost -> ReceiptDoc -> headerFields -> DocField
```

1. **Журнал -> стор.** `open({ kind, docId: null, presetOperationId, presetWarehouseId, lockType: true })`.
2. **Хост -> пропсы документа.** Пресеты читаются только через `ov.state`:
   ```html
   <ReceiptDoc
     :key="overlayKey"
     :kind="ov.kind!"
     :doc-id="ov.docId"
     :lock-type="ov.state?.lockType"
     :preset-operation-id="ov.state?.presetOperationId"
     :preset-warehouse-id="ov.state?.presetWarehouseId"
     @closed="onClosed"
     @saved="ov.markSaved"
   />
   ```
   `overlayKey = `${kind}:${docId ?? 'new'}`` — пресеты в ключ сознательно не включены: ремоунт только на новый экран (новый/другой документ). Чтение пресетов не через `state` (`ov.presetOperationId`) — типичная ошибка, компютов в сторе для них нет.
3. **ReceiptDoc.** Пропсы объявлены (`kind, docId, lockType, presetOperationId, presetWarehouseId`); пресеты применяются и в начальном `doc`, и в `startNewDoc` — после «Очистить» лочка сохраняется (осознанный дизайн, не баг).
4. **Конфиг полей.** Пер-полевые флаги, а не один булев:
   ```ts
   headerFields(doc, {
     lockType: props.lockType,
     lockOperation: props.presetOperationId != null,
     lockWarehouse: props.presetWarehouseId != null,
   })
   ```
   `headerFields` вызывается из `computed` — реплика при смене props автоматична.

**Правило:** один булев (`lockRequisites`) на несколько реквизитов — источник расхождений (склад лочится, операция — нет при одинаковом механизме). Новые документы — сразу пер-полевые флаги.

### Рендер: все ветки получают disabled

- `DocField` рендерит по типу поля. Ветка `field.onCreate` рендерит `CreatableSelect` — именно в ней флаг `disabled` когда-то терялся, из-за чего лоченное поле оставалось активным. Сейчас передаётся везде:
  ```html
  <CreatableSelect ... :disabled="field.disabled === true" />
  ```
- `CreatableSelect` принял проп `disabled`, пробрасывает его в `el-select` **и на кнопку «создать»** — в залоченном поле создавать операцию бессмысленно.

### Нормализация флагов (стиль)

- Опциональные булевы в рендерах — строго: `:disabled="field.disabled === true"`. Защита от «правдивого мусора» (строка/объект в конфиге молча лочат поле) и детерминированный DOM (`disabled="false"` всегда виден в devtools).
- Решения о лочке — через `!= null`: `props.presetOperationId != null` (0 — валидный id, `undefined` — пресета нет).
- Короткая форма `:disabled="field.disabled"` работает так же, но строгая форма — единое соглашение по всему слою.

## Слой API фронта

```ts
// JournalQuery -> язык бэкенда. Единственное место знания snake_case.
{ kind: 'production', page: 1, pageSize: 100, operationId: 2048, warehouseId: 1 }
-> { doc_type: 1, page: 1, page_size: 100, operation_id: 2048, stock_id: 1 }

GET /receipt/journal?doc_type=1&page=1&page_size=100&stock_id=1&operation_id=2048
```

- `buildQuery` пропускает `undefined`/`null` — опциональные фильтры (`date_from`, `date_to`, `search`, `stock_id`, `operation_id`) в пустом виде не попадают в query. Согласовано с бэкендом: отсутствие параметра = фильтра нет.
- `kind -> doc_type`: `production` = 1, `supplier` = 0 (константы `DOC_TYPE_PRODUCTION`/`DOC_TYPE_SUPPLIER` в конфиге документа).
- Имена в URL приложения (`op`, `wh`) — короткие сознательно; в API — snake_case бэкенда. Не смешивать: документ не знает `op/wh`, журнал не знает `doc_type`.

## Бэкенд

### query-хелперы

```python
def query_int(
    request: Request,
    name: str,
    default: int | None = None,
    *,
    required: bool = False,
) -> int | None:
    """query-параметр -> int | None; мусор -> 400.

    Нет параметра: required=True -> 400, иначе -> default (None = не задан).
    """
    raw = request.query.get(name)
    if raw is None or raw == "":
        if required:
            raise ApiError(400, f"Параметр '{name}' обязателен")
        return default
    try:
        return int(raw)
    except ValueError:
        raise ApiError(400, f"Параметр '{name}' должен быть числом") from None
```

- Три смысла разведены: «обязателен» (`required=True`), «default» (`default=1`), «опционален» (без default). Раньше «нет параметра» и «нет default» были неразличимы — опциональный фильтр падал с 400.
- Мусорное значение (`abc`) по-прежнему 400 — хелпер не стал мягче, изменился только случай полного отсутствия параметра.
- `*`-разделитель делает опции keyword-only: `query_int(req, "page", default=1)` — ок, `query_int(req, "page", 1, True)` — мгновенный TypeError вместо тихой путаницы `default`/`required`.
- `query_date` — по тому же образцу, всегда опциональный (`datetime.date | None`).

Правило для новых эндпоинтов: обязательные query-параметры — `required=True`, опциональные — без default.

### get_receipt_journal

```python
doc_type = query_int(request, "doc_type", required=True)   # обязательный
if doc_type not in VALID_DOC_TYPES:
    raise ApiError(400, f"doc_type должен быть {DOC_TYPE_SUPPLIER} или {DOC_TYPE_PRODUCTION}")
date_from = query_date(request, "date_from")
date_to = query_date(request, "date_to")
search = (request.query.get("search") or "").strip() or None
page = query_int(request, "page", default=1)
page_size = query_int(request, "page_size", default=DEFAULT_PAGE_SIZE)
stock_id = query_int(request, "stock_id")           # None = фильтра нет
operation_id = query_int(request, "operation_id")   # None = фильтра нет
```

- Правая граница дат: `date_to + timedelta(days=1)` — день «по» включается.
- Валидация `doc_type` стоит после извлечения, поэтому `None` до проверки `VALID_DOC_TYPES` не дойдёт — честный 400 про doc_type.

### db-слой

- `build_journal_filters`: при `None` фильтр просто не добавляется — NULL-заглушек нет, индексы на `doc_date` целы.
- Имена колонок: `d.stock` / `d.operation` (фактические по схеме; `d.stock_id`/`d.operation_id` — ошибка). Плейсхолдеры — `%(stock_id)s`/`%(operation_id)s`, сверять с ключами `params`.
- **Точка хрупкости:** условия подзапроса агрегации ссылаются на ключи `params` через `in params` — при переименовании ключа условие молча отвалится. Кандидат на рефакторинг.
- `COUNT` считает пары «документ x материал» — построчный грид; подзапрос агрегации фильтруется теми же датами/складом (осознанное решение, не баг).
- Отладочный вывод (`print(cur._executed)`) убран — приватный атрибут курсора и утечка пользовательских данных в лог.

## Отладка

- Состояние overlay — Pinia-инспектор (stores/receiptDocOverlay). Не вставлять `{{ console.log(...) }}` в шаблон: интерполяция оставляет пустой текстовый узел в DOM и срабатывает в оба состояния. Точечный лог — `watch(() => ov.state, ...)`.
- DevTools Network: вкладка Payload — фильтры `buildQuery`; вкладка Headers — реальный URL (куда ушёл запрос после проксирования).
- Если селект не лочится — идти с конца: конфиг поля -> рендер ветки (особо ветка `onCreate`!) -> props компонента -> хост -> стор. Четыре звена, обрыв ищется в первом же месте, где флаг отсутствует.

## Чек-лист нового журнала (шаблон для других видов документов)

1. Расширить `ReceiptKind`; маршрут `journal/:kind` уже generic.
2. API-метод: обязательные параметры — `required=True`, опциональные — без default; `buildQuery` пропускает пустые.
3. db-слой: `build_journal_filters` по образцу; имена колонок сверять со схемой, плейсхолдеры — с ключами `params`.
4. Пресеты: пер-полевые лочки в `headerFields`; цепочка стор -> хост -> props -> конфиг.
5. `overlayKey` — `kind:docId ?? 'new'`, пресеты в ключ не включать.
6. Регресс незалоченного режима: обычный журнал работает, `onCreate` в шапке жив, лочка не мешает.

## Состояние

Работает: клик из журнала операций -> overlay с предзаполненным залоченным документом (тип, операция, склад); открытие существующего документа из операторского журнала с сохранением лочки после `applyDoc`; обычный журнал без пресетов (фильтры опциональны).

Заглушки и следующий этап:
- удаление документа — `onDeleteDoc`, заглушка `ElMessage.info`;
- рефакторинг `build_journal_filters` (связь подзапроса с ключами `params` через `in params`);
- опционально: компюты пресетов в сторе (сейчас экспорт только через `state` — сознательно).
