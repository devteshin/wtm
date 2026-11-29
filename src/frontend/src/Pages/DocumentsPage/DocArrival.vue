<template>
  <div class="receipt-doc">
    <el-splitter class="doc-split">
      <!-- Слева: серии + таблица -->
      <el-splitter-panel class="left-panel" min-size="30">
        <div class="series-toolbar">
          <div class="field">
            <span class="lbl">Начальный номер</span>
            <el-input-number v-model="series.startNum" :controls="false" :min="1"
                             :precision="0" class="num-input" />
          </div>
          <div class="field">
            <span class="lbl">Кол-во элементов</span>
            <el-input-number v-model="series.count" :controls="false" :min="1"
                             :precision="0" class="num-input" />
          </div>
          <el-button type="primary" plain @click="addSeries">Добавить серию</el-button>
          <el-divider direction="vertical" />
          <el-button @click="fillDown">Заполнить вниз</el-button>
          <el-button @click="addRowAndFocus">Добавить строку</el-button>
          <el-button type="danger" plain :disabled="selectedCount === 0"
                     @click="removeSelectedRows">
            Удалить выбранные<template v-if="selectedCount"> ({{ selectedCount }})</template>
          </el-button>
        </div>

        <div ref="gridWrapRef" class="grid-wrap">
          <AgGridVue :grid-options="gridOptions" class="grid-fill" />
          <!-- маркер fill handle: у последней отредактированной ячейки -->
          <div v-if="handleVisible" class="fill-handle" :style="handleStyle"
               @mousedown.prevent="onHandleMouseDown" />
        </div>
      </el-splitter-panel>

      <!-- Справа: реквизиты документа -->
      <el-splitter-panel class="right-panel" size="600px" min-size="30">
        <el-form label-position="top" class="doc-form">
          <el-row :gutter="12">
            <el-col :span="12">
              <el-form-item label="Номер документа">
                <el-input v-model="doc.docNum" placeholder="091224-2" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="Дата документа">
                <el-date-picker v-model="doc.docDate" type="date" :clearable="false"
                                format="DD.MM.YYYY" value-format="YYYY-MM-DD"
                                class="field-full" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-form-item label="Поставщик">
            <!-- мета пока пустая: options = [] -->
            <el-select v-model="doc.supplierId" placeholder="Поставщик" filterable clearable
                       class="field-full">
              <el-option v-for="o in suppliers" :key="o.id" :label="o.name" :value="o.id" />
            </el-select>
          </el-form-item>

          <el-form-item label="Склад-поставщик">
            <el-select v-model="doc.supplierWhId" placeholder="Склад-поставщик" filterable
                       clearable class="field-full">
              <el-option v-for="o in supplierWhs" :key="o.id" :label="o.name" :value="o.id" />
            </el-select>
          </el-form-item>

          <el-form-item label="Материал">
            <el-select v-model="doc.materialId" placeholder="Материал" filterable clearable
                       class="field-full">
              <el-option v-for="o in materials" :key="o.id" :label="o.name" :value="o.id" />
            </el-select>
          </el-form-item>

          <el-row :gutter="12">
            <el-col :span="12">
              <el-form-item label="Автомобиль">
                <el-input v-model="doc.vehicle" placeholder="М283ЕМ/716" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="Марка">
                <el-input v-model="doc.brand" placeholder="МЕРСЕДЕС-БЕНЦ" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-form-item label="Водитель">
            <el-input v-model="doc.driver" placeholder="ФИО водителя" />
          </el-form-item>

          <el-form-item label="Операция">
            <el-select v-model="doc.operationId" placeholder="Операция" filterable clearable
                       class="field-full">
              <el-option v-for="o in operations" :key="o.id" :label="o.name" :value="o.id" />
            </el-select>
          </el-form-item>

          <el-form-item label="Склад">
            <el-select v-model="doc.warehouseId" placeholder="Склад" filterable clearable
                       class="field-full">
              <el-option v-for="o in warehouses" :key="o.id" :label="o.name" :value="o.id" />
            </el-select>
          </el-form-item>

          <div class="form-actions">
            <el-button @click="onOpen">Открыть</el-button>
            <el-button type="primary" @click="onSave">Сохранить</el-button>
            <el-button @click="onClear">Очистить</el-button>
            <el-button type="danger" plain @click="onDeleteDoc">Удалить</el-button>
          </div>
        </el-form>
      </el-splitter-panel>
    </el-splitter>
  </div>
</template>

<script setup lang="ts">
import { ref, shallowRef, nextTick, onUnmounted } from 'vue';
import { AgGridVue } from 'ag-grid-vue3';
import {
  ModuleRegistry, AllCommunityModule, themeQuartz,
  type GridApi, type GridOptions, type CellEditingStoppedEvent,
  type CellValueChangedEvent, type CellKeyDownEvent, type CellFocusedEvent,
  type Column, 
} from 'ag-grid-community';
import { ElMessage } from 'element-plus';

ModuleRegistry.registerModules([AllCommunityModule]);

// ---------- реквизиты документа (шапка) ----------
type Doc = {
  docNum: string;
  docDate: string;
  supplierId: number | null;
  supplierWhId: number | null;
  materialId: number | null;
  vehicle: string;
  brand: string;
  driver: string;
  operationId: number | null;
  warehouseId: number | null;
};

const doc = ref<Doc>({
  docNum: '',
  docDate: new Date().toISOString().slice(0, 10),
  supplierId: null,
  supplierWhId: null,
  materialId: null,
  vehicle: '',
  brand: '',
  driver: '',
  operationId: null,
  warehouseId: null,
});

// ---------- мета: пока пустая, придёт из store.fetchXXXMeta ----------
type Option = { id: number; name: string };

const suppliers   = ref<Option[]>([]);
const supplierWhs = ref<Option[]>([]);
const materials   = ref<Option[]>([]);
const operations  = ref<Option[]>([]);
const warehouses  = ref<Option[]>([]);

// названия справочников для колонок-селектов (заполнятся из мета)
const materialKindValues = ref<string[]>([]);
const tareKindValues     = ref<string[]>([]);

// ---------- табличная часть ----------
type Row = {
  id: number;
  materialKind: string | null;  // вид материала
  tareNum: number | null;       // № тары
  gross: number | null;         // вес брутто
  net: number | null;           // вес нетто
  tareKind: string | null;      // вид тары
};

let rowSeq = 0;
const emptyRow = (): Row => ({
  id: ++rowSeq,
  materialKind: null, tareNum: null, gross: null, net: null, tareKind: null,
});

// shallowRef: ag-grid не должен получать deep-реактивные прокси —
// они ломают сравнение ссылок и порождают дубликаты id (warning #290)
const rows = shallowRef<Row[]>([]);

const fmt2 = (v: unknown): string =>
  v === null || v === undefined ? '' : Number(v).toFixed(2);

const columnDefs = ref([
  {
    field: 'materialKind', headerName: 'Вид материала',
    cellEditor: 'agSelectCellEditor',
    cellEditorParams: () => ({ values: materialKindValues.value }),
  },
  {
    field: 'tareNum', headerName: '№ тары', type: 'rightAligned', maxWidth: 140,
    cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 0 },
  },
  {
    field: 'gross', headerName: 'Вес брутто', type: 'rightAligned',
    cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 2 },
    valueFormatter: (p: { value: unknown }) => fmt2(p.value),
  },
  {
    field: 'net', headerName: 'Вес нетто', type: 'rightAligned',
    cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 2 },
    valueFormatter: (p: { value: unknown }) => fmt2(p.value),
  },
  {
    field: 'tareKind', headerName: 'Вид тары',
    cellEditor: 'agSelectCellEditor',
    cellEditorParams: () => ({ values: tareKindValues.value }),
  },
]);

// ---------- grid ----------
const gridWrapRef = ref<HTMLElement | null>(null);
let gridApi: GridApi | null = null;

const onGridReady = (params: { api: GridApi }): void => {
  gridApi = params.api;
};

// маркер живёт у текущей ячейки: клик/навигация переносят его без редактирования
const onCellFocused = (e: CellFocusedEvent): void => {
  const colId = colIdOf(e.column);
  if (e.rowIndex == null || !colId) return;
  if (colId === 'ag-Grid-SelectionColumn') return;
  if (e.rowIndex >= rows.value.length) return;
  anchor = { rowIndex: e.rowIndex, colId };
  requestAnimationFrame(() => repositionHandle());
};

// режим протягивания по колонкам: № тары — автоинкремент, остальное — копирование
const fillModeOf = (colId: string): 'increment' | 'copy' =>
  colId === 'tareNum' ? 'increment' : 'copy';

// colId из event.column: ag-grid v36 типизирует колонку как Column | string
const colIdOf = (col: Column | string | null | undefined): string =>
  typeof col === 'string' ? col : col?.getColId() ?? '';

const onCellValueChanged = (e: CellValueChangedEvent): void => {
  // пакетная модель: серверной записи здесь нет.
  // Позже здесь (или при «Сохранить») появится batch put в staging-таблицу
  recomputeTotals();
};

// ---------- фокус в ячейку: прокрутка + фокус + опционально редактирование ----------
const focusCell = (rowIndex: number, colId: string, edit = false): void => {
  if (!gridApi) return;
  gridApi.ensureIndexVisible(rowIndex, 'bottom');
  gridApi.setFocusedCell(rowIndex, colId);
  if (edit) gridApi.startEditingCell({ rowIndex, colKey: colId });
};

// ---------- Enter на последней строке → автодобавление ----------
// Флаг ставится в onCellKeyDown (Enter при активном редактировании последней строки),
// обрабатывается в onCellEditingStopped, когда ag-grid уже завершил свою навигацию.
let pendingAppend = false;

const onCellKeyDown = (e: CellKeyDownEvent): void => {
  const ev = e.event as KeyboardEvent | undefined;
  if (!ev || !gridApi) return;
    if (ev.key === 'Enter' && gridApi.getEditingCells().length > 0) {
    if (e.rowIndex === rows.value.length - 1) pendingAppend = true;
    }
};

// ---------- fill handle (своя реализация) ----------
type Anchor = { rowIndex: number; colId: string };
let anchor: Anchor | null = null;

const handleVisible = ref(false);
const handleStyle = ref<Record<string, string>>({});

const onCellEditingStopped = (e: CellEditingStoppedEvent): void => {
  anchor = { rowIndex: e.rowIndex ?? 0, colId: colIdOf(e.column) ?? '' };

  if (pendingAppend) {
    pendingAppend = false;
    const newRow = emptyRow();
    rows.value.push(newRow);
    gridApi?.applyTransaction({ add: [newRow] });
    void nextTick(() => {
      // anchor не null: только что присвоен выше
      focusCell(rows.value.length - 1, anchor!.colId, true);
    });
  }
  requestAnimationFrame(() => repositionHandle());
};

const cellEl = (rowIndex: number, colId: string): HTMLElement | null =>
  gridWrapRef.value?.querySelector(
    `div.ag-row[row-index="${rowIndex}"] [col-id="${colId}"]`,
  ) ?? null;

const repositionHandle = (): void => {
  if (!anchor || !gridWrapRef.value) { handleVisible.value = false; return; }
  // v36: у GridApi нет getCell — ищем ячейку в DOM грида
  const cell = gridWrapRef.value.querySelector<HTMLElement>(
    `.ag-row[row-index="${anchor.rowIndex}"] .ag-cell[col-id="${anchor.colId}"]`
  );
  if (!cell) { handleVisible.value = false; return; }
  const wrapRect = gridWrapRef.value.getBoundingClientRect();
  const r = cell.getBoundingClientRect();
  handleStyle.value = {
    left: `${r.right - wrapRect.left - 4}px`,
    top: `${r.bottom - wrapRect.top - 4}px`,
  };
  handleVisible.value = true;
};

// строка под указателем по rendered-элементам (агрид виртуализирует строки)
const rowIndexFromPointer = (y: number): number | null => {
  const wrap = gridWrapRef.value;
  if (!wrap) return null;
  const rowEls = Array.from(wrap.querySelectorAll<HTMLElement>('div.ag-row[row-index]'));
  if (!rowEls.length) return null;

  let nearest: HTMLElement | null = null;
  for (const el of rowEls) {
    const r = el.getBoundingClientRect();
    if (y >= r.top && y <= r.bottom) return Number(el.getAttribute('row-index'));
    nearest = el;
  }
  // указатель ниже последней rendered-строки → тянем к последней
  const lastIdx = Number(nearest?.getAttribute('row-index'));
  return Number.isNaN(lastIdx) ? null : lastIdx;
};

const clearHint = (): void => {
  gridWrapRef.value?.querySelectorAll('.fill-hint')
    .forEach(el => el.classList.remove('fill-hint'));
};

const highlight = (fromRow: number, toRow: number, colId: string): void => {
  const dir = toRow >= fromRow ? 1 : -1;
  for (let i = fromRow + dir; i !== toRow + dir; i += dir) {
    cellEl(i, colId)?.classList.add('fill-hint');
  }
};

const onHandleMouseDown = (): void => {
  document.addEventListener('mousemove', onDragMove);
  document.addEventListener('mouseup', onDragEnd);
};

const onDragMove = (e: MouseEvent): void => {
  if (!anchor) return;
  clearHint();
  const target = rowIndexFromPointer(e.clientY);
  if (target === null || target === anchor.rowIndex) return;
  highlight(anchor.rowIndex, target, anchor.colId);
};

const onDragEnd = (e: MouseEvent): void => {
  document.removeEventListener('mousemove', onDragMove);
  document.removeEventListener('mouseup', onDragEnd);
  clearHint();
  if (!anchor || !gridApi) return;
  const target = rowIndexFromPointer(e.clientY);
  if (target === null || target === anchor.rowIndex) return;
  applyFill(anchor.rowIndex, target);
};

const applyFill = (fromRow: number, toRow: number): void => {
  if (!gridApi || !anchor) return;
  const colId = anchor.colId;

  const srcNode = gridApi.getDisplayedRowAtIndex(fromRow);
  if (!srcNode || srcNode.rowPinned) return; // источник — не итоговая строка
  const src = (srcNode.data as Row)[colId as keyof Row] ?? null;

  const mode = fillModeOf(colId);
  const dir = toRow >= fromRow ? 1 : -1;

  for (let i = fromRow + dir; i !== toRow + dir; i += dir) {
    const node = gridApi.getDisplayedRowAtIndex(i);
    if (!node || node.rowPinned) break;      // в итоговую строку не пишем
    const v = mode === 'increment' && typeof src === 'number'
      ? src + (i - fromRow)
      : src;
    node.setDataValue(colId, v);
  }
};

// ---------- выбор строк ----------
const selectedCount = ref(0);

const onSelectionChanged = (): void => {
  selectedCount.value = gridApi?.getSelectedNodes().length ?? 0;
};

const removeSelectedRows = (): void => {
  const selected = gridApi?.getSelectedNodes() ?? [];
  if (selected.length === 0) return;
  gridApi?.applyTransaction({ remove: selected.map(n => n.data as Row) });
  rows.value = rows.value.filter(r => !selected.some(n => n.data === r));

  // пустая таблица — якорь больше не имеет смысла
  if (rows.value.length === 0) anchor = null;

  recomputeTotals();
  // DOM обновится асинхронно — проверяем позицию следующим кадром
  requestAnimationFrame(repositionHandle);
};

// ---------- строки и серии ----------
// единая точка добавления: локальный массив + транзакция гриду
const appendRows = (newRows: Row[]): void => {
  for (const r of newRows) rows.value.push(r);
  gridApi?.applyTransaction({ add: newRows });
  recomputeTotals()
};

const addRowAndFocus = (): void => {
  appendRows([emptyRow()]);
  void nextTick(() => focusCell(rows.value.length - 1, 'gross', true));
};

const series = ref({ startNum: 201, count: 1 });

const addSeries = (): void => {
  const firstIdx = rows.value.length;
  const newRows = Array.from({ length: series.value.count }, (_, i) => ({
    ...emptyRow(),
    tareNum: series.value.startNum + i,
  }));
  appendRows(newRows);
  // сразу в ввод весов: курсор в первой строке серии
  void nextTick(() => focusCell(firstIdx, 'gross', true));
};

// аналог Ctrl+D: заливаем якорную ячейку до конца таблицы
const fillDown = (): void => {
  if (!gridApi || !anchor) {
    ElMessage.info('Сначала отредактируйте ячейку — она станет источником');
    return;
  }
  applyFill(anchor.rowIndex, rows.value.length - 1);
};

type TotalsRow = { id: number; materialKind: string; gross: number; net: number };
const totalsRow = ref<TotalsRow>({ id: -1, materialKind: '', gross: 0, net: 0 });

const recomputeTotals = (): void => {
  let gross = 0, net = 0;
  for (const r of rows.value) {
    gross += r.gross ?? 0;
    net += r.net ?? 0;
  }
  totalsRow.value = {
    id: -1,
    materialKind: `Количество: ${rows.value.length}`,
    gross,
    net,
  };
  gridApi?.setGridOption('pinnedBottomRowData', [totalsRow.value]);
};



// ---------- кнопки документа (пакетная модель: серверные вызовы — заглушки) ----------
const onOpen = (): void => {
  // позже: проверка блокировки → захват → загрузка шапки;
  // строки: из staging, если сессия жива, иначе из основной таблицы
  ElMessage.info('Загрузка документа — заглушка');
};

const onSave = (): void => {
  // позже: эндпоинт проведения — одна транзакция на сервере:
  // DELETE старых строк + INSERT новых + шапка; staging очищается
  const filled = rows.value.filter(r =>
    r.tareNum !== null || r.gross !== null || r.net !== null);
  console.log('Сохранение документа:', doc.value, filled);
  ElMessage.success(`К сохранению строк: ${filled.length} (заглушка)`);
};

const onClear = (): void => {
  // пакетная модель: серверу ничего не уходит — только локальный сброс
  if (gridApi && rows.value.length) {
    gridApi.applyTransaction({ remove: [...rows.value] });
  }
  requestAnimationFrame(repositionHandle);
  rows.value = [];
  anchor = null;
  handleVisible.value = false;
  recomputeTotals();
};

const onDeleteDoc = (): void => {
  // позже: подтверждение + мягкое удаление документа
  ElMessage.info('Удаление документа — заглушка');
};

// ---------- gridOptions ----------
const gridOptions = ref<GridOptions>({
  columnDefs: columnDefs.value,
  rowData: rows.value,
  defaultColDef: {
    flex: 1,
    minWidth: 120,
    sortable: false,     // пересортировка посреди ввода серий ломает порядок
    resizable: true,
    editable: (params) => !params.node?.rowPinned,
  },
  getRowId: (p) => String(p.data.id),
  // Enter после ввода уводит фокус вниз по колонке — как в Excel
  enterNavigatesVerticallyAfterEdit: true,
  undoRedoCellEditing: true,
  stopEditingWhenCellsLoseFocus: true,
  // выбор строк: чекбоксы. В ag-grid 32 и старше вместо этого: rowSelection: 'multiple'
  rowSelection: { mode: 'multiRow', checkboxes: true, headerCheckbox: true },
    theme: themeQuartz.withParams({
    cellHorizontalPadding: 8,
    rowHeight: 36,
    // чекбоксы, галочки, фокус — цвет акцентов берём из палитры EP
    accentColor: 'var(--el-color-primary)',
    // подсветка выбранной строки — 14% того же акцента
    selectedRowBackgroundColor:
        'color-mix(in srgb, var(--el-color-primary) 14%, transparent)',
    rowHoverColor:
        'color-mix(in srgb, var(--el-color-primary) 8%, transparent)',
    borderColor: 'var(--el-border-color-lighter)',
    headerBackgroundColor: 'var(--el-fill-color-light)',
    }),
  onGridReady,
  onCellEditingStopped,
  onCellValueChanged,
  onCellKeyDown,
  onSelectionChanged,
  onCellFocused,
  onBodyScroll: () => repositionHandle(),
});

onUnmounted(() => {
  document.removeEventListener('mousemove', onDragMove);
  document.removeEventListener('mouseup', onDragEnd);
});

</script>

<style scoped>
/* корень: цепочка flex до грида начинается здесь */
.receipt-doc {
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

/* сплиттер забирает всю высоту корня */
.doc-split {
  flex: 1;
  min-height: 0;
  min-width: 0;
}

/* левая панель: тулбар серий + грид (панель — корень компонента EP,
   scoped-селектор на неё не попадает, пробиваем через :deep) */
.doc-split :deep(.left-panel) {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.doc-split :deep(.right-panel) {
  min-width: 0;
  min-height: 0;
}

.series-toolbar {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.num-input {
  width: 110px;
}

.lbl {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.grid-wrap {
  position: relative;   /* к нему привязан fill handle */
  flex: 1;
  min-height: 0;
  min-width: 0;
}

/* грид растягивается по контейнеру без width:100% при живом flex */
.grid-fill {
  flex: 1;
  width: 100%;
  height: 100%;
}

/* маркер протягивания */
.fill-handle {
  position: absolute;
  width: 8px;
  height: 8px;
  background: var(--el-color-primary);
  border: 1px solid #fff;
  border-radius: 1px;
  cursor: crosshair;
  z-index: 10;
}

/* подсветка затягиваемого диапазона */
:deep(.fill-hint) {
  outline: 2px dashed var(--el-color-primary);
  outline-offset: -2px;
}

/* правая панель: форма прокручивается, если не влезает */
.right-panel {
  background: var(--el-fill-color-light);
}

.doc-form {
  height: 100%;
  overflow-y: auto;
  padding: 16px;
  box-sizing: border-box;
}

.field-full {
  width: 100%;
}

.form-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

:deep(.ag-row-pinned) {
  font-weight: 600;
}

</style>
