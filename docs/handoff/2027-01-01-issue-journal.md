# Гайд: журнал документов отгрузки / списания и операторский контекст (overlay)

Дата фиксации: 2027-01-01.

Стек: Vue 3 + `<script setup lang="ts">`, vue-router (history mode), AG Grid, Element Plus, Pinia, Vite. Журнал построен по той же схеме, что журнал приёмки: URL хранит состояние фильтров, отдельный конфиг описывает вид журнала, документ открывается в общем overlay.

Этот гайд описывает **только журнал и передачу контекста в документ**. Расчёт строк отгрузки / списания, `grossBefore`, `grossRemain` и сохранение табличной части относятся к отдельному гайду документа. Мастер заполнения и полноценная стыковка приёмки со списанием — следующие этапы.

## 1. Назначение

Один компонент `IssueJournalPage.vue` обслуживает два вида документов:

- `customer` — отгрузка покупателю или на склад-получатель;
- `production` — списание материалов на производство.

Поддерживаются два сценария:

1. **Обычный журнал.** Пользователь переключает вид документа, выбирает склад-отправитель, период и строку поиска.
2. **Операторский журнал.** Операция и склад заданы URL-параметрами `op` и `wh`. Вид принудительно становится `production`; переключатель вида и выбор склада скрываются. Эти же значения передаются в новый или открытый документ как пресеты.

## 2. Карта файлов

```text
src/components/documents/journal/
  IssueJournalPage.vue              — страница журнала, URL-фильтры, загрузка, overlay
  JournalGrid.vue                   — таблица журнала на AG Grid
  journal.types.ts                  — базовые типы строк, запросов и конфигов журналов

src/components/documents/issue/
  issue.journal.ts                  — issueJournals, IssueJournalRow, IssueJournalQuery
  issue.config.ts                   — IssueKind, вид документа и его константы
  IssueDoc.vue                      — документ, открываемый в overlay

src/stores/
  issueDocOverlay.ts                — состояние overlay, пресеты, признак сохранения

src/storeIssueMeta.ts               — справочники складов, операций, покупателей и др.
src/api.ts                          — API-запросы журнала и документа
```

Конкретные API-поля ответа `issue.journal.ts` и устройство `IssueOverlayHost.vue` в этом гайде не переопределяются: их нужно сверять с текущими файлами. Компонент журнала работает с ними только через `issueJournals` и `useIssueDocOverlay()`.

## 3. Два URL и две сборки параметров

Как и в журнале приёмки, адрес приложения и API-запрос формируются независимо.

Пример адреса приложения:

```text
/issue/journal/production?op=2048&wh=1&from=2026-12-01&to=2026-12-31&page=2
```

Здесь:

- `params.kind` — вид документа в обычном режиме;
- `query.op` — операция операторского контекста;
- `query.wh` — склад-отправитель;
- `query.from`, `query.to` — период;
- `query.search` — поисковая строка;
- `query.page` — страница.

`IssueJournalPage` формирует типизированный `IssueJournalQuery`:

```ts
const query: IssueJournalQuery = {
  kind: kind.value,
  page: page.value,
  pageSize: 100,
  search: search.value || undefined,
  dateFrom: dateFrom.value || undefined,
  dateTo: dateTo.value || undefined,
  warehouseId: warehouseId.value ?? undefined,
  operationId: operationId.value,
};
```

Дальше `journal.value.fetchPage(query)` переводит его на язык API. Журнальная страница не должна собирать `doc_type`, `stock_id`, `operation_id` и другие snake_case-параметры самостоятельно.

## 4. Вид журнала и операторский режим

### Проверка query-параметров

```ts
const operatorOpId = computed<number | null>(() => {
  const v = Number(route.query.op);
  return Number.isInteger(v) && v > 0 ? v : null;
});

const whIdFromQuery = computed<number | null>(() => {
  const v = Number(route.query.wh);
  return Number.isInteger(v) && v > 0 ? v : null;
});
```

Нулевые, отрицательные, дробные и нечисловые значения не считаются корректными id.

### Условие операторского режима

```ts
const isOperatorMode = computed(() =>
  operatorOpId.value != null && operatorWhId.value != null,
);
```

Операторский режим включается **только при наличии обоих параметров**. Одиночный `op` не создаёт фильтр по операции; одиночный `wh` остаётся обычным фильтром склада-отправителя.

### Выбор вида

```ts
const kind = computed<IssueKind>(() =>
  isOperatorMode.value
    ? 'production'
    : route.params.kind === 'customer'
      ? 'customer'
      : 'production',
);
```

Следствия:

- в операторском режиме нельзя открыть отгрузку покупателю через смену `params.kind`;
- в обычном режиме неизвестный `kind` безопасно сводится к `production`;
- конфиг страницы, поисковый placeholder, колонки и загрузчик берутся из `issueJournals[kind]`.

## 5. Пресеты документа

```ts
const operatorPresets = computed<IssueOverlayPresets | undefined>(() => {
  if (operatorOpId.value == null || operatorWhId.value == null) {
    return undefined;
  }

  return {
    presetOperationId: operatorOpId.value,
    presetWarehouseId: operatorWhId.value,
  };
});
```

Открытие документа:

```ts
function openDoc(row: IssueJournalRow) {
  ov.openDoc(kind.value, row.docId, operatorPresets.value);
}

function createDoc() {
  ov.openNew(kind.value, operatorPresets.value);
}
```

Цепочка передачи:

```text
IssueJournalPage
  -> issueDocOverlay
  -> IssueOverlayHost
  -> IssueDoc props
  -> headerFields / startNewDoc
```

Важные правила:

- пресеты передаются и при создании, и при открытии существующего документа;
- документ получает уже числовые `presetOperationId` и `presetWarehouseId`, а не `op` / `wh`;
- в `IssueDoc` операция блокируется при `presetOperationId != null`;
- склад блокируется при пресете либо при наличии строк;
- после «Очистить» операторские пресеты применяются повторно — контекст оператора не теряется;
- `kind` фиксируется ремоунтом документа, поэтому `docType` вычисляется один раз из `props.kind`.

## 6. URL как источник состояния фильтров

Период, поиск и страница читаются из `route.query`:

```ts
const page = computed(() => Math.max(1, Number(route.query.page) || 1));
const search = computed(() => String(route.query.search ?? ''));
const dateFrom = computed(() => String(route.query.from ?? ''));
const dateTo = computed(() => String(route.query.to ?? ''));
```

Размер страницы фиксирован: `pageSize = 100`.

Общий помощник изменения query:

```ts
function updateQuery(patch: Record<string, string | undefined>) {
  const query = { ...route.query };

  for (const [key, value] of Object.entries(patch)) {
    if (value) query[key] = value;
    else delete query[key];
  }

  void router.push({
    name: 'issue-journal',
    params: { kind: kind.value },
    query,
  });
}
```

Это даёт:

- рабочие кнопки браузера «назад / вперёд»;
- ссылки с восстанавливаемыми фильтрами;
- единый механизм перезагрузки;
- удаление пустых параметров из адреса.

При смене фильтра страница сбрасывается через `page: undefined`. При смене вида `setKind()` сознательно делает новый `router.push` только с `params.kind`: старые фильтры и операторский query не переносятся автоматически.

## 7. Поиск и период

Поиск имеет локальный буфер:

```ts
const searchInput = ref(search.value);
```

Запрос выполняется только по Enter, кнопке «Найти» или очистке поля. Это отделяет редактирование текста от фактического фильтра в URL.

Диапазон дат считается заданным только при наличии обеих границ:

```ts
const dateRange = computed<[string, string] | null>(() =>
  dateFrom.value && dateTo.value
    ? [dateFrom.value, dateTo.value]
    : null,
);
```

`el-date-picker` возвращает `string[] | null`, поэтому запись выполняется явным обработчиком:

```ts
function onDateRangeChange(value: string[] | null) {
  updateQuery({
    from: value?.[0],
    to: value?.[1],
    page: undefined,
  });
}
```

Формат отображения — `DD.MM.YYYY`, формат URL и запроса — `YYYY-MM-DD`.

## 8. Загрузка и защита от гонок

Каждый запрос получает монотонный номер:

```ts
let requestId = 0;

async function load() {
  const currentRequest = ++requestId;
  loading.value = true;

  // сборка query и fetchPage...

  if (currentRequest !== requestId) return;
}
```

Проверка выполняется после успешного ответа, в `catch` и `finally`. Поэтому поздний ответ предыдущего фильтра не может:

- заменить строки нового фильтра;
- перезаписать `total`;
- показать устаревшую ошибку;
- снять `loading` у актуального запроса.

Основной watcher:

```ts
watch(
  () => [route.fullPath],
  () => {
    searchInput.value = search.value;
    void load();
  },
  { immediate: true },
);
```

Любое изменение полного URL приводит к синхронизации поискового поля и перезагрузке журнала.

### Если текущая страница стала пустой

После фильтрации или удаления данных может остаться `total > 0`, но текущая страница окажется за последней. Тогда журнал переходит на последнюю доступную:

```ts
updateQuery({
  page: String(Math.ceil(result.total / pageSize)),
});
```

Повторная загрузка происходит уже через watcher URL.

## 9. Обновление после сохранения документа

Документ открывается поверх журнала. После закрытия overlay данные перечитываются только если сохраняли документ текущего вида:

```ts
watch(
  () => ov.open,
  (open, wasOpen) => {
    if (wasOpen && !open) {
      if (ov.savedKind === kind.value) void load();
      ov.resetSaved();
    }
  },
);
```

Так исключаются лишние запросы при обычном закрытии без сохранения и обновление чужого вида журнала.

## 10. Справочники и отображение контекста

Мета загружается при инициализации страницы:

```ts
void meta.load();
```

Загрузка идемпотентна: повторный вызов не должен создавать дублирующий запрос.

В операторском режиме вместо селектов показываются disabled-поля:

```text
Операция: <имя операции>
Склад: <имя склада>
```

Если справочник ещё не загружен или запись не найдена, отображается `#id`. Это временное представление id, а не ошибка маршрутизации.

Обычный режим содержит:

- переключатель вида документа;
- селект склада-отправителя с очисткой;
- диапазон дат;
- поиск;
- кнопку «Создать».

## 11. Таблица и пагинация

`JournalGrid` получает только данные и конфиг:

```vue
<JournalGrid
  :rows="rows"
  :columns="journal.columns"
  :loading="loading"
  @open="openDoc"
/>
```

Он не владеет фильтрами, URL и overlay. По событию `open` страница берёт `row.docId` и открывает документ.

Пагинация серверная:

- `total` приходит вместе со страницей;
- размер страницы — 100;
- смена страницы записывается в URL;
- локальной нарезки `rows` нет.

## 12. Регрессионный чек-лист

### Обычный режим

- [ ] `/issue/journal/customer` показывает отгрузки, `/issue/journal/production` — производственные списания.
- [ ] Переключение вида меняет колонки, placeholder и загружаемые данные.
- [ ] Склад фильтрует именно склад-отправитель.
- [ ] Поиск срабатывает по Enter, кнопке и очистке; при вводе без подтверждения запросов нет.
- [ ] Период и страница сохраняются в URL и восстанавливаются после перезагрузки.
- [ ] Смена любого фильтра сбрасывает страницу.
- [ ] Быстрая смена фильтров не показывает строки устаревшего запроса.

### Операторский режим

- [ ] При `op` и `wh` вид принудительно `production`.
- [ ] Переключатель вида и выбор склада скрыты, имена контекста видны.
- [ ] В `IssueJournalQuery` попадают и `warehouseId`, и `operationId`.
- [ ] «Создать» передаёт оба пресета в overlay.
- [ ] Открытие существующего документа тоже передаёт оба пресета.
- [ ] После очистки документа пресеты не теряются.
- [ ] При одиночном `wh` журнал остаётся обычным, а склад работает фильтром.

### Overlay и сохранение

- [ ] Закрытие без сохранения не перезагружает журнал.
- [ ] Сохранение и закрытие документа текущего вида перезагружают журнал.
- [ ] `savedKind` сбрасывается после обработки.
- [ ] Клик по строке открывает документ по `docId`, а не по номеру.

## 13. Отладка

- **Фильтр не применяется:** сначала проверить `route.fullPath`, затем собранный `IssueJournalQuery`, затем Payload фактического API-запроса.
- **Показываются старые строки:** проверить, что все три ветки `load()` сравнивают `currentRequest` с `requestId`.
- **Не открывается нужный вид:** проверить `isOperatorMode` и вычисленный `kind`; операторский контекст имеет приоритет над `params.kind`.
- **Пресет потерян:** идти по цепочке журнал → overlay-стор → хост → props `IssueDoc` → `headerFields` / `startNewDoc`.
- **Склад можно изменить:** проверить `lockStock`: пресет либо `rows.value.length > 0`.
- **Имя показано как `#id`:** проверить готовность `useIssueMetaStore` и наличие записи в соответствующем справочнике.

## 14. Состояние и следующие этапы

Реализовано в показанном компоненте: два вида журнала, URL-фильтры, серверная пагинация, защита от устаревших ответов, операторский контекст, создание и открытие документа через overlay, перезагрузка после сохранения.

Следующие темы фиксируются отдельно:

1. документ отгрузки / списания и финальная модель `net` / `grossRemain` / `grossBefore`;
2. мастер заполнения строк из актуальных складских остатков;
3. операторский сценарий со стыковкой документа приёмки материалов и документа списания.

Не относить к задачам журнала: восстановление остатков на дату документа, пересчёт хронологии списаний и контроль цепочек `grossRemain`. Это логика документа и складского учёта.
