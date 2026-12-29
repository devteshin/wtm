// src/components/documents/issue/issue.journal.ts
import type { ColDef } from 'ag-grid-community';
import type {
  JournalKind,
  JournalPage,
  JournalRowBase,
  IssueKind,
  JournalQuery,
} from '../journal/journal.types';
import { formatTwoDecimal } from '@/utils/numberFormat';
import useApplicationStore from '@/store';
import { kindToType } from './issue.config';

export type IssueJournalQuery = JournalQuery<IssueKind>;

export type IssueJournalRow = JournalRowBase & {
  operationName: string | null;
  customerName: string | null;
  stockName: string | null;      // склад-отправитель (общий для обоих видов)
  stockToName: string | null;    // склад-получатель (только отгрузка)
  materialId: number | null;
  materialName: string | null;
  qty: number | null;
  gross: number | null;
  net: number | null;
};

const money = ({ value }: { value: number | null }): string =>
  value == null ? '' : formatTwoDecimal(value);

/** колонки, одинаковые для обоих видов */
const sharedColumns: ColDef<IssueJournalRow>[] = [
  {
    field: 'docDate',
    headerName: 'Дата',
    width: 115,
    valueFormatter: ({ value }) => (value ? new Date(value).toLocaleDateString('ru-RU') : ''),
  },
  {
    field: 'docNumber',
    headerName: 'Номер',
    width: 150,
    cellClass: 'journal-doc-number',
  },
  {
    field: 'stockName',
    headerName: 'Склад',
    width: 160,
  },
  {
    field: 'materialName',
    headerName: 'Материал',
    flex: 1,
    minWidth: 200,
  },
  {
    field: 'qty',
    headerName: 'Кол-во',
    width: 100,
    type: 'numericColumn',
    valueFormatter: money,
  },
  {
    field: 'net',
    headerName: 'Нетто',
    width: 130,
    type: 'numericColumn',
    valueFormatter: money,
  },
];

/** колонки только для списания на производство */
const productionColumns: ColDef<IssueJournalRow>[] = [
  ...sharedColumns.slice(0, 2),   // Дата, Номер
  { field: 'operationName', headerName: 'Операция', flex: 1, minWidth: 220 },
  ...sharedColumns.slice(2),      // Склад, Материал, Кол-во, Нетто
];

/** колонки только для отгрузки покупателю */
const customerColumns: ColDef<IssueJournalRow>[] = [
  ...sharedColumns.slice(0, 2),
  { field: 'customerName', headerName: 'Покупатель', flex: 1, minWidth: 220 },
  { field: 'stockToName', headerName: 'Склад-получатель', width: 170 },
  { field: 'gross', headerName: 'Брутто', width: 130, type: 'numericColumn', valueFormatter: money },
  ...sharedColumns.slice(2),
];

async function fetchRealPage(query: IssueJournalQuery): Promise<JournalPage<IssueJournalRow>> {
  const api = useApplicationStore().api;   // стор — внутри вызова, не на уровне модуля

  const res = await api.fetchIssueJournal({
    doc_type: kindToType[query.kind],
    date_from: query.dateFrom,
    date_to: query.dateTo,
    search: query.search,
    page: query.page,
    page_size: query.pageSize,
    stock_id: query.warehouseId,
    operation_id: query.operationId,
  });

  const items = res.items.map((d) => ({
    docId: d.doc_id,
    docNumber: d.doc_number,
    docDate: d.doc_date,
    operationName: d.operation_name,
    customerName: d.customer_name,        // в SQL была опечатка customet_name — поправить там
    stockName: d.stock_name,
    stockToName: d.stock_to_name,
    materialId: d.material_id,
    materialName: d.material_name,
    qty: d.qty,
    gross: d.gross_weight,
    net: d.net_weight,
  }));
  return { total: res.total, items };
}

export const issueJournals: Record<IssueKind, JournalKind<IssueJournalRow, IssueKind>> = {
  production: {
    kind: 'production',
    title: 'Списание на производство',
    createLabel: 'Списание на производство',
    searchPlaceholder: 'Номер, операция или материал',
    columns: productionColumns,
    fetchPage: fetchRealPage,
  },
  customer: {
    kind: 'customer',
    title: 'Отгрузка покупателю',
    createLabel: 'Отгрузка покупателю',
    searchPlaceholder: 'Номер, покупатель или материал',
    columns: customerColumns,
    fetchPage: fetchRealPage,
  },
};
