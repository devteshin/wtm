// src/components/doc-grid/types.ts
import type {
  ColDef, GridApi } from 'ag-grid-community';

/** Контекст для кастомного режима протягивания */
export type FillContext<T> = {
  colId: string;
  fromRow: number;
  toRow: number;
  /** смещение текущей строки относительно источника: +1, +2, -1 … */
  offset: number;
  sourceValue: T[keyof T] | null;
};

/** ColDef + режим протягивания (ag-grid спокойно переваривает свои свойства в colDef) */
export type DocColDef<T> = ColDef & {
  /** 'copy' (по умолчанию) | 'increment' | функция для нестандартных режимов */
  fillMode?: 'copy' | 'increment' | ((ctx: FillContext<T>) => T[keyof T] | null);
  /** callback создания справочной опции из редактора (SelectEditor) */
  onCreate?: (name: string, ctx: CreateOptionContext) => void;

};


/** Контракт того, что DocGrid отдаёт наружу через defineExpose */
export type DocGridApi<T extends { id: number | string }> = {
  setCellValue: (rowId: string, colId: string, value: unknown)=> void;
  appendRows: (rows: T[]) => void;
  removeSelectedRows: () => void;
  clearAll: () => void;
  fillDown: () => boolean;
  focusCell: (rowIndex: number, colId: string, edit?: boolean) => void;
  getApi: () => GridApi | null;
  // defineExpose разворачивает ref'ы — на инстансе это число, а не Ref
  selectedCount: number;
};

/** контекст ячейки, из которой редактор запросил создание справочной позиции */
export type CreateOptionContext = { rowId: string; colId: string };

/** колбэк документа: дедупликация + диалог создания + коммит значения в ячейку */
export type CreateOptionFn = (name: string, ctx: CreateOptionContext) => void;
