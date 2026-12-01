// src/components/grid/types.ts
import type {
  ColDef, GridApi, RowNode, CellValueChangedEvent,
} from 'ag-grid-community';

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
};

/** Контракт того, что DocGrid отдаёт наружу через defineExpose */
export type DocGridApi<T extends { id: number | string }> = {
  appendRows: (rows: T[]) => void;
  removeSelectedRows: () => void;
  clearAll: () => void;
  fillDown: () => boolean;
  focusCell: (rowIndex: number, colId: string, edit?: boolean) => void;
  getApi: () => GridApi | null;
  // defineExpose разворачивает ref'ы — на инстансе это число, а не Ref
  selectedCount: number;
};

