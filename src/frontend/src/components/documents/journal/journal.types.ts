//src/components/documents/journal/journal.types.ts

import type { ColDef } from 'ag-grid-community'

export type ReceiptKind = 'supplier' | 'production'

export interface JournalRowBase {
  docId: number
  docNumber: string
  docDate: string // ISO, сортировка на бэкенде
}

export interface JournalQuery {
  kind: ReceiptKind
  dateFrom?: string
  dateTo?: string
  search?: string
  page: number
  pageSize: number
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
