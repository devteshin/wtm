//src/components/documents/journal/journal.types.ts

import type { ColDef } from 'ag-grid-community'

export type ReceiptKind = 'supplier' | 'production'

export interface JournalRowBase {
  docId: number
  docNumber: string
  docDate: string // ISO, сортировка на бэкенде
}

export interface JournalQuery {
  kind: ReceiptKind;
  page: number;
  pageSize: number;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  /** фильтр по складу-получателю; отсутствует — без фильтра */
  warehouseId?: number;
  /** фильтр по операции (операторский режим); отсутствует — без фильтра */
  operationId?: number;
}

export interface JournalPage<T extends JournalRowBase> {
  items: T[]
  total: number
}

export interface JournalKind<T extends JournalRowBase = JournalRowBase> {
  kind: ReceiptKind
  title: string
  createLabel: string
  searchPlaceholder: string;
  columns: ColDef<T>[]
  fetchPage(query: JournalQuery): Promise<JournalPage<T>>
}
