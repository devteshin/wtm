// src/components/documents/issue/issue.journal.ts
import type { ColDef } from 'ag-grid-community';
import useApplicationStore from '@/store';
import { kindToType, type IssueKind } from './issue.config';

export interface IssueJournalQuery {
  kind: IssueKind;
  page: number;
  pageSize: number;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  warehouseId?: number;   // склад-отправитель
  operationId?: number;   // только операторский режим
}

export type IssueJournalRow = frontend.IIssueJournalRow;

const getApi = () => useApplicationStore().api;

const dash = (v: unknown): string => (v == null ? '—' : String(v));
const num = (v: unknown): string =>
  v == null ? '—' : new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2 }).format(Number(v));
const dateFmt = (v: string | null): string => (v ? new Date(v).toLocaleDateString('ru-RU') : '');

const baseColumns: ColDef[] = [
  { field: 'doc_number', headerName: 'Номер', width: 140 },
  { field: 'doc_date', headerName: 'Дата', width: 110, valueFormatter: (p) => dateFmt(p.value as string | null) },
];

const materialColumns: ColDef[] = [
  { field: 'material_name', headerName: 'Материал', flex: 3, minWidth: 240,
    valueFormatter: (p) => dash(p.value) },
  { field: 'qty', headerName: 'Кол-во', width: 90, valueFormatter: (p) => dash(p.value) },
  { field: 'net_weight', headerName: 'Нетто', width: 110, valueFormatter: (p) => num(p.value) },
];

async function fetchPage(q: IssueJournalQuery): Promise<{ items: IssueJournalRow[]; total: number }> {
  const page = await getApi().fetchIssueJournal({
    doc_type: kindToType[q.kind],
    page: q.page,
    page_size: q.pageSize,
    search: q.search,
    date_from: q.dateFrom,
    date_to: q.dateTo,
    stock_id: q.warehouseId,
    operation_id: q.kind === 'production' ? q.operationId : undefined,
  });
  return { items: page.items, total: page.total };
}

export const issueJournals: Record<IssueKind, {
  kind: IssueKind;
  title: string;
  searchPlaceholder: string;
  columns: ColDef[];
  fetchPage: (q: IssueJournalQuery) => Promise<{ items: IssueJournalRow[]; total: number }>;
}> = {
  production: {
    kind: 'production',
    title: 'Списание на производство',
    searchPlaceholder: 'Поиск по номеру документа',
    columns: [...baseColumns,
      { field: 'operation_name', headerName: 'Операция', flex: 2, valueFormatter: (p) => dash(p.value) },
      { field: 'stock_name', headerName: 'Склад', flex: 1, valueFormatter: (p) => dash(p.value) },
      ...materialColumns,
    ],
    fetchPage,
  },
  customer: {
    kind: 'customer',
    title: 'Отгрузка покупателю',
    searchPlaceholder: 'Поиск по номеру документа',
    columns: [...baseColumns,
      { field: 'customer_name', headerName: 'Покупатель', flex: 2, valueFormatter: (p) => dash(p.value) },
      { field: 'stock_name', headerName: 'Склад-отправитель', flex: 1, valueFormatter: (p) => dash(p.value) },
      { field: 'stock_to_name', headerName: 'Склад-получатель', flex: 1, valueFormatter: (p) => dash(p.value) },
      { field: 'gross_weight', headerName: 'Брутто', width: 110, valueFormatter: (p) => num(p.value) },
      ...materialColumns,
    ],
    fetchPage,
  },
};
