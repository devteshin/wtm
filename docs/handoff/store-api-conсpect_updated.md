# Конспект: связка стор (Pinia) ↔ API-клиент

## Общая архитектура

```
Компонент → Store (Pinia, setup-синтаксис) → ClientAPI (fetch-обёртка) → Бэкенд
```

- **Store** — единственная точка, где живут реактивные состояния и логика «запрос → сохранение ответа → управление `loading`».
- **API-клиент** — тонкий транспорт: построение URL, заголовки, обработка статусов. Данные бизнес-логикой не обогащает (кроме мелочей вроде `Boolean(job.done)` в `fetchTask`).
- Стор создаётся через `defineStore("app_store", () => {...})` и экспортирует и методы, и реф-состояния. Всё в одном плоском объекте — для такой структуры это ок, но при росте стоит подумать о разбивке на несколько сторов (measurements, production, tasks, auth…).

## Два поколения методов API

### Новое (целевой стандарт) — через `request<T>()`

```ts
async fetchMeasurementsMeta(
    params: frontend.IMeasurementsMetaQueryParams = {},
): Promise<frontend.IMeasurementsMeta> {
    const qs = this.buildQuery(params);
    return this.request(`${BASE_URL}/measurements_meta${qs ? `?${qs}` : ""}`);
}
```

Что даёт `request()`:

- `checkToken()` + подстановка заголовка `token`;
- **403 → очистка токена и редирект на `/login`** с броском `UnauthorizedError`;
- разбор `detail` из JSON-тела ошибки; ошибка — экземпляр `ApiRequestError` с полем `status`;
- `204` → `undefined` без попытки парсить JSON;
- строгая типизация через дженерик.

Класс ошибки (живёт в модуле API-клиента, экспортируется для компонентов):

```ts
export class ApiRequestError extends Error {
    status: number;
    constructor(message: string, status: number) {
        super(message);
        this.status = status;
    }
}
```

В `request()` вместо старого хака `Object.assign(new Error(...), { status })` — явный `throw new ApiRequestError(detail || \`HTTP ${response.status}\`, response.status)`. Проверки статуса в компонентах — через `e instanceof ApiRequestError && e.status === 409`, без кастов. Наследование от `Error` гарантирует: существующие `catch` с проверкой `e instanceof Error ? e.message : ...` продолжают работать без правок.

Строители URL:

- `buildQuery(params)` — универсальный сборщик query-string, пропускает `undefined`/`null`;
- ручной `URLSearchParams` с `qs.set(...)` — когда параметры обязательные/необязательные выборочно (пример `fetchMeasurementsChart`).

Вспомогательное: `requestSafe(fn, attempts=3)` — ретрай **только идемпотентных GET** (обрывы, случайные 5xx), 4xx не ретраит, задержки 150·2ⁿ мс.

### Старое (легаси, на вымирание) — дублирующий код

Паттерн вида `fetch → проверка 403 вручную → response.json()` повторён почти в каждом методе (`fetchMaterialsMeta`, `fetchStocks`, `fetchTasksList`, `fetchZoneDocs`, все `fetchOperations*`, search-методы, `fetchDNMDocNumber`, `fetchScadaTestData` и т.д.). Проблемы:

- **403 без `throw`**: редирект сработает, но выполнение продолжится и упадёт на `response.json()`;
- нет типизации, нет обработки не-2xx статусов — JSON может не распарситься и улетит необработанный отказ;
- копипаста `Object.entries(params).forEach(...)` вместо `buildQuery`.

**Правило для новых методов: всегда писать через `this.request()`. Старые переводить по мере касания, за один заход не обязательно.**

## Конвенция по мутациям (POST/PUT/DELETE)

Мутации в `request()` не оборачиваются (там нет retry — правильно). Новые мутации идут через `request<T>()`; ошибки не глотаются — `request()` бросает `ApiRequestError` со статусом и `detail`, UI решает, как показать:

```ts
async createMaterial(payload: frontend.INamePayload): Promise<number> {
    const body = await this.request<frontend.ICreatedId>(
        `${BASE_URL}/${MATERIAL_CREATE}`,
        { method: "POST", body: JSON.stringify(payload) },
    );
    return body.id;
}
```

Контракты по состоянию:

- **переведены (громкие)**: методы измерений (`createMeasurementData`, `updateMeasurementData`, upsert/delete value), `createMaterial`/`createOperation` → унифицированный ответ `{"id": number}`, сигнатура `Promise<number>`;
- **ещё легаси (тихие)**: `createArrival` → `new_doc_id`, `updateOperation`/`updateTask` → id, `deleteArrival`/`deleteOperation` → `boolean success`; ошибки ловятся в `handleError` (alert), метод возвращает `null`/`0`/`false` вместо throw — переводить по мере касания.

Бэкенд отдаёт ошибки единообразно: `{"detail": "..."}` с честным статусом (400 — валидация, 404 — не найдено, 409 — конфликт имён `NameConflict`). Старая спецификация «0 = имя зарезервировано пробой» больше не используется: конфликт приходит как 409, в компоненте (`onConfirmCreate`) 409 обрабатывается как warning с возможностью исправить имя и повторить; мёртвые ветки `id === 0` / `id == null` удалены.

## Конвенция по стору

### Базовый шаблон fetch-метода

```ts
const fetchXxxData = (params?: frontend.IXxxQueryParams) => {
    return api.fetchXxxData(params)
        .then(body => xxx_data.value = body)      // успех → пишем в ref
        .finally(() => loading.value = false);    // loading снимаем всегда
};
```

- `loading` — общий флаг для всего приложения; отдельные сущности (scada) имеют свои (`scada_loading`) — это правильный путь, если интерфейсы независимы.
- Есть тонкая опция: `fetchTask(..., with_load=true)` — когда флаг ставить не надо (фон, автоповтор).

### Особые паттерны (уже реализованы — не ломать)

- **Отмена устаревших ответов**: `fetchSelectionPair` — счётчик `selectionPairSeq`; ответ пишется в стор, только если его последовательность последняя. Пара «сводка + показатели» пишется атомарно: ошибка одной части → обе таблицы остаются в старом состоянии. Пустой `key_material_list` → сразу чистим оба без запросов.
- **Дедупликация параллельных запросов**: `fetchMeasurementsMeta` — `Map<measId, Promise>`, повторный вызов с тем же `meas_id` дожидается уже летящего промиса; после завершения ключ удаляется.
- **Роутинг ответа по параметру**: `fetchSelectionData` выбирает target-ref по `query_type` (`selection` / `selection_indicators` / `raw_materials`); `fetchProductionGraphData` — по `type` (`product`/`material`).
- **Автообновление**: `doAutofetch`/`stopAutofetch` — `setInterval` 15 с с явной остановкой старого таймера перед запуском нового; вызов `fetchTask` с `with_load=false`.
- **Выход**: `logOut()` — чистит `api.currentUser`, `api.token`, localStorage, `currentStockID`, редирект на `/login`.

## Известные несоответствия и баги (аккуратно исправлять при касании)

1. **`searchOperations` пишет результат в `materials_list`**, а не в `operations`/свой реф — поиск операций по факту затирает список материалов.
2. **`changePasswor`** — опечатка в имени метода API; стор вызывает именно её.
3. **Мёртвые состояния**: `zone_docs` и `production_report_data` заполняются только старым кодом — актуальные методы пишут в `*_with_limit`. Проверить, не читаются ли мёртвые где-то в компонентах.
4. **`fetchProductionGraphData`** в сторе: если `type` не задан — возвращает `undefined` (промис без значения), а в API `params` имеет дефолт `{}` — несоответствие ожиданий.
5. **`fetchArrival` / `fetchTask`**: при 404/не-200 делается `location.href` редирект, но код продолжает выполняться → `response.json()` всё равно упадёт. В `request()` эта проблема уже решена — повод перевести эти методы на него.
6. **`fetchMeasurementsChart` в API требует `params.meas_id`** (строго), стор прокидывает параметры — убедиться, что все вызовы передают `meas_id`.
7. **`handleError`** ловит и `throw` внутри самого метода мутации — т.е. легаси-мутации глотают ошибки. Контракт решён: новые мутации — «громкие» через `request()`; `handleError` остаётся только в легаси до перевода. `createMaterial`/`createOperation` уже переведены.
8. **Дублирование 403-логики** в старых методах — главный источник рассинхрона; целевое поведение живёт в `request()`.
9. Мелочи: `window.localStorage.removeItem` vs `localStorage.removeItem` — унифицировать; `METRICS_INVENOTORY_AGING` — опечатка в имени константы.

## Чек-лист для нового эндпоинта

1. Константа пути в верху `ClientAPI`.
2. Метод API: `async fetchX(params: IXxxParams = {}): Promise<IXxx[]> { const qs = this.buildQuery(params); return this.request(\`${BASE_URL}/xxx${qs ? \`?${qs}\` : ""}\`); }`.
3. Для тяжёлых GET — обернуть в `requestSafe` (как `fetchMeasurementsMeta`).
4. В сторе: ref с типом `ref<IXxx[] | null>(null)`, fetch-метод по шаблону с `.then/.finally`.
5. Если запрос может лететь параллельно с меняющимся контекстом — задуматься о seq-счётчике (по образцу `fetchSelectionPair`) или дедупликации (по образцу `metaInFlight`).
6. Экспортировать из стора и метод, и ref.
7. Для мутаций: POST/PUT без retry, через `request<T>()`; ошибки приходят как `ApiRequestError` — UI-слой решает, как показывать (409 → warning, остальное → error).
8. Старый метод с тем же URL (если был) — удалить или перевести на `request()`; закомментированный старый код удалять, история есть в git.

## Шпаргалка по разделению ответственности

| Слой | Отвечает | Не делает |
|---|---|---|
| API-клиент | URL, query, заголовки, статусы, 403-редирект, retry, типизация ответа | бизнес-логика, состояние UI |
| Store | refs, запись ответа, `loading`, отмена гонок, дедуп, таймеры, logout | построение URL, парсинг ошибок |
| Компонент | вызов методов стора, показ ошибок из throw, реакция на `loading` | прямые вызовы `api` (кроме особых случаев `api.currentUser`) |
