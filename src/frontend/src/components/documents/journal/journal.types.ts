// src/components/documents/journal/journal.types.ts
import type { ColDef } from 'ag-grid-community'

export type ReceiptKind = 'supplier' | 'production'
export type IssueKind = 'customer' | 'production'

export interface JournalRowBase {
  docId: number
  docNumber: string
  docDate: string // ISO, сортировка на бэкенде
}

/** kind — сегмент пути внутри своего семейства (receipt / issue) */
export interface JournalQuery<K = ReceiptKind> {
  kind: K;
  page: number;
  pageSize: number;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  /** receipt: склад-получатель; issue: склад-отправитель */
  warehouseId?: number;
  /** фильтр по операции (операторский режим); отсутствует — без фильтра */
  operationId?: number;
}

export interface JournalPage<T extends JournalRowBase> {
  items: T[]
  total: number
}

export interface JournalKind<
  T extends JournalRowBase = JournalRowBase,
  K extends string = ReceiptKind,
> {
  kind: K
  title: string
  createLabel: string
  searchPlaceholder: string;
  columns: ColDef<T>[]
  fetchPage(query: JournalQuery<K>): Promise<JournalPage<T>>
}
