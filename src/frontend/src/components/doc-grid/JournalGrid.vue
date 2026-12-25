<!-- src/components/doc-grid/JournalGrid.vue -->
<template>
  <AgGridVue :grid-options="gridOptions" class="journal-fill" />
</template>

<script setup lang="ts" generic="T extends JournalRowBase">
import { watch } from 'vue';
import { AgGridVue } from 'ag-grid-vue3';
import {
  CellClickedEvent,
  CellDoubleClickedEvent,
  CellKeyDownEvent,
  type GridApi,
  type GridOptions,
  type ColDef,
} from 'ag-grid-community';
import { appGridTheme } from './gridTheme';
import type { JournalRowBase } from '@/components/documents/journal/journal.types';

const props = defineProps<{
  rows: T[];
  columns: ColDef<T>[];
  loading: boolean;
}>();

// runtime-объявление событий; типизация — по одной функции на событие
// (тот же обход vue-tsc, что у соседей по папке)
const emit = defineEmits(['open']);

const emitOpen = (row: T | undefined): void => {
  if (row) (emit as any)('open', row);
};

const onCellClicked = (e: CellClickedEvent): void => {
  if (e.column.getColId() === 'docNumber') emitOpen(e.data as T);
};

const onCellDoubleClicked = (e: CellDoubleClickedEvent): void =>
  emitOpen(e.data as T);

const onCellKeyDown = (e: CellKeyDownEvent): void => {
  const keyboard = e.event as KeyboardEvent | null;
  if (keyboard?.key === 'Enter') {
    keyboard.preventDefault();
    emitOpen(e.data as T);
  }
};

// api нужен для обновлений после монтирования: колонки меняются при
// переключении вида, строки — при каждой загрузке страницы
let api: GridApi | null = null;

const onGridReady = (params: { api: GridApi }): void => {
  api = params.api;
};


const gridOptions: GridOptions = {
  columnDefs: props.columns as GridOptions['columnDefs'],
  rowData: props.rows,
  loading: props.loading,
  getRowId: (p) => `${p.data?.docId ?? 'none'}:${p.data?.materialId ?? 'none'}`,
  onGridReady,

  // фокус ячейки оставляем: стрелки + Enter = открытие документа с клавиатуры
  suppressCellFocus: false,
  rowSelection: { mode: 'singleRow', checkboxes: false, enableClickSelection: true },

  defaultColDef: {
    sortable: false, // сортировка уйдёт на сервер (этап 2), локальная внутри страницы бессмысленна
    resizable: true,
  },

  theme: appGridTheme,

  onCellClicked,
  onCellDoubleClicked,
  onCellKeyDown,
};


watch(() => props.columns, (cols) => {
  api?.setGridOption('columnDefs', cols as GridOptions['columnDefs']);
  api?.refreshCells({ force: true });
});

watch(() => props.rows, (next) => {
  api?.setGridOption('rowData', next ?? []);
});

watch(() => props.loading, (next) => {
  api?.setGridOption('loading', next);
});
</script>

<style scoped>
.journal-fill {
  width: 100%;
  height: 100%;
}

/* номер как ссылка */
:deep(.journal-doc-number) {
  color: var(--el-color-primary);
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
}
</style>
