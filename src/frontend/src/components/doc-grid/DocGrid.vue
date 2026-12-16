<!-- src/components/doc-grid/DocGrid.vue -->
<template>
  <div ref="wrapRef" class="grid-wrap" :class="{ 'is-focused': gridFocused }">
    <AgGridVue :grid-options="gridOptions" class="grid-fill" />
    <!-- маркер fill handle: у последней отредактированной ячейки -->
    <div v-if="!readonly && handleVisible" class="fill-handle" :style="handleStyle"
         @mousedown.prevent="handleProps.onMouseDown" />
  </div>
</template>

<script setup lang="ts" generic="T extends { id: number | string }">
import { ref, watch, computed, shallowRef, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { AgGridVue } from 'ag-grid-vue3';
import {
  themeQuartz,
  type GridApi, type GridOptions,
  type CellValueChangedEvent, type IRowNode, type EditableCallbackParams,
  type ICellEditorParams,
  CellDoubleClickedEvent,
} from 'ag-grid-community';
import { useEditableGrid } from '@/components/doc-grid/useEditableGrid';
import type { DocColDef, CreateOptionFn } from './types';
import SelectEditor from './editors/SelectEditor.vue';
import MultiSelectEditor from './editors/MultiSelectEditor.vue';

const props = defineProps<{
  /** начальные строки; дальше массив живёт внутри — наружу через v-model:rows */
  rows?: T[];
  columns: DocColDef<T>[];
  totalsRow?: Record<string, unknown> | null;
  createRow: () => T;
  canAppend?: (rows: T[]) => boolean;
  onCreateOption?: CreateOptionFn;
  /**
   * Режим выбора: 'multiple' (по умолчанию) — чекбоксы для тулбара,
   * 'single' — выбор кликом по строке (мастер-детей: список факта отгрузок).
   */
  rowSelection?: 'single' | 'multiple';
  readonly?: boolean;
}>();

// runtime-объявление событий; типизация — по одной функции на событие:
// vue-tsc в generic-SFC схлопывает перегруженные сигнатуры вызова
// до последней (PrettifyLocal теряет overloads), поэтому обходим их
const emit = defineEmits([
  'update:rows', 'cell-changed', 'selection-changed', 'grid-ready','row-dbl-click',
]);

const emitUpdateRows = (rows: T[]): void =>
  (emit as any)('update:rows', rows);

const emitCellChanged = (event: CellValueChangedEvent): void =>
  (emit as any)('cell-changed', event);

const emitSelectionChanged = (nodes: IRowNode<T>[]): void =>
  (emit as any)('selection-changed', nodes);

const emitGridReady = (api: GridApi): void =>
  (emit as any)('grid-ready', api);

// единственный владелец массива строк — этот shallowRef (deep-прокси Vue ломают
// сравнение ссылок в ag-grid и порождают дубли id, warning #290)
const rows = shallowRef<T[]>(props.rows ?? []);
const wrapRef = ref<HTMLElement | null>(null);

// эхо-подавление: собственные структурные изменения (onRowsChanged → update:rows
// → props.rows) не перезагружают rowData; проходят только внешние замены
// (загрузка документа, revert, применение мастера)
let suppressRowsWatch = false;

const {
  handlers, commands, handleProps, handleVisible, handleStyle, selectedCount,
} = useEditableGrid<T>({
  rows,
  columns: computed(() => props.columns),
  createRow: () => props.createRow(),
  wrap: wrapRef,
  onRowsChanged: () => {
    suppressRowsWatch = true;
    emitUpdateRows([...rows.value]);
    void nextTick(() => { suppressRowsWatch = false; });
  },
  canAppend: (r) => (props.canAppend ? props.canAppend(r) : true),
});

/**
 * Колонки с прокинутым onCreateOption: в cellEditorParams select-колонок
 * добавляется колбэк «создать позицию». Остальные колонки проходят как есть.
 */
const wrappedColumns = computed<DocColDef<T>[]>(() => {
  if (!props.onCreateOption) return props.columns;
  return props.columns.map((col) => {
    // редактор может быть задан прямой ссылкой или строковым ключом — ловим обе
    if (col.cellEditor !== 'SelectEditor' && col.cellEditor !== SelectEditor) return col;

    const baseParams = col.cellEditorParams;
    const wrapped = {
      ...col,
      cellEditorParams: (p: any) => ({
        ...(typeof baseParams === 'function' ? baseParams(p) : (baseParams ?? {})),
        onCreate: props.onCreateOption,
      }),
    };
    return wrapped;
  });
});

// колонки зависят от меты, которая грузится после монтирования —
// подаем их в грид реактивно, иначе formatter'ы встретят пустые справочники
watch(wrappedColumns, (cols) => {
  const api = commands.getApi();
  if (!api) return;
  api.setGridOption('columnDefs', cols as GridOptions['columnDefs']);
  api.refreshCells({ force: true });
});

// итоги: документ считает — DocGrid только рисует pinned-строку
const applyTotals = (): void => {
  commands.getApi()?.setGridOption(
    'pinnedBottomRowData',
    props.totalsRow ? [props.totalsRow] : [],
  );
};
watch(() => props.totalsRow, applyTotals);
// внешняя замена массива строк: синхронизируем shallowRef и rowData грида
watch(() => props.rows, (newRows) => {
  const next = newRows ?? [];
  if (suppressRowsWatch || next === rows.value) return;
  rows.value = next;
  commands.getApi()?.setGridOption('rowData', next);
});
const canEdit = (params: EditableCallbackParams): boolean => {
  if (params.node?.rowPinned) return false;

  const def = params.colDef as DocColDef<T>;
  // «разрешено без вопросов»: нет своего правила, эхо дефолта или явное true
  const noOwnRule = def.editable === canEdit
    || def.editable === undefined
    || def.editable === true;
  if (noOwnRule) return true;

  // своё правило: функция колонки или её явный запрет
  return typeof def.editable === 'function'
    ? def.editable(params)
    : def.editable !== false;
};

const singleSelection = props.rowSelection === 'single';
const emitRowDblClick = (e: CellDoubleClickedEvent): void =>
  (emit as any)('row-dbl-click', e.data as T);   // тот же стиль обёрток, что у соседей

const gridOptions: GridOptions = {
  // read-only: ячейки не фокусируются и не редактируются; выбор строки кликом не трогаем
  suppressCellFocus: props.readonly,

  // кастомные cell-редакторы: ключ = строка в cellEditor конфига колонки
  // (легаси для документа приёмки; новые конфиги — прямые ссылки на компоненты)
  components: {
    SelectEditor,
    MultiSelectEditor,
  },
  columnDefs: wrappedColumns.value as GridOptions['columnDefs'],
  rowData: rows.value,
  defaultColDef: {
    flex: 1,
    minWidth: 120,
    sortable: false,    // пересортировка посреди ввода серий ломает порядок
    resizable: true,
    editable: canEdit,
  },
  // у pinned-строки своего id нет — даём стабильный служебный
  getRowId: (p) => String(p.data?.id ?? 'pinned'),
  // Enter после ввода уводит фокус вниз по колонке — как в Excel
  enterNavigatesVerticallyAfterEdit: true,
  undoRedoCellEditing: true,

  rowSelection: singleSelection
    ? { mode: 'singleRow', checkboxes: false, enableClickSelection: true }                                    // выбор кликом по строке
    : { mode: 'multiRow', checkboxes: true, headerCheckbox: true }, // как было
  
  theme: themeQuartz.withParams({
    cellHorizontalPadding: 8,
    rowHeight: 36,
    accentColor: 'var(--el-color-primary)',
    selectedRowBackgroundColor:
      'color-mix(in srgb, var(--el-color-primary) 14%, transparent)',
    rowHoverColor:
      'color-mix(in srgb, var(--el-color-primary) 8%, transparent)',
    borderColor: 'var(--el-border-color-lighter)',
    headerBackgroundColor: 'var(--el-fill-color-light)',
  }),
  onGridReady: (params) => {
    handlers.onGridReady(params);
    applyTotals();
    emitGridReady(params.api);
  },
  onCellFocused: handlers.onCellFocused,
  onCellKeyDown: handlers.onCellKeyDown,
  onCellDoubleClicked: emitRowDblClick,
  onCellEditingStopped: handlers.onCellEditingStopped,
  onCellValueChanged: (e) => emitCellChanged(e),
  onSelectionChanged: () => {
    handlers.onSelectionChanged();
    emitSelectionChanged(commands.getApi()?.getSelectedNodes() ?? []);
  },
  onBodyScroll: handlers.onBodyScroll,
};

const gridFocused = ref(false);

const onFocusIn = (): void => { gridFocused.value = true; };
const onFocusOut = (e: FocusEvent): void => {
  if (!wrapRef.value) return;
  const to = e.relatedTarget as Node | null;
  if (!to || !wrapRef.value.contains(to)) gridFocused.value = false;
};

onMounted(() => {
  wrapRef.value?.addEventListener('focusin', onFocusIn);
  wrapRef.value?.addEventListener('focusout', onFocusOut);
});
onBeforeUnmount(() => {
  wrapRef.value?.removeEventListener('focusin', onFocusIn);
  wrapRef.value?.removeEventListener('focusout', onFocusOut);
});

defineExpose({ ...commands, selectedCount });
</script>

<style scoped>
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

:deep(.fill-hint) {
  outline: 2px dashed var(--el-color-primary);
  outline-offset: -2px;
}

:deep(.ag-row-pinned) {
  font-weight: 600;
}

/* popup-редактор и селект занимают ячейку целиком */
:deep(.ag-cell-inline-editing) {
  padding: 0;
  height: 100%;
}

:deep(.ag-cell-inline-editing .el-select-v2) {
  height: 100%;
}

:deep(.ag-cell-inline-editing .el-select-v2__wrapper) {
  height: 100%;
  box-shadow: none;        /* гасим рамку фокуса EP */
  border-radius: 0;        /* не плавает внутри прямоугольной ячейки */
  flex-wrap: nowrap;
  overflow: hidden;
}

:deep(.ag-cell-inline-editing .multi-editor .el-select-v2__selected-item) {
  min-width: 0;
  overflow: hidden;
}

/* маркер виден, только пока фокус внутри грида */
.grid-wrap:not(.is-focused) .fill-handle {
  display: none;
}
</style>
