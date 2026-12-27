// src/components/documents/receipt/receipt.journal.ts
import type { ColDef } from 'ag-grid-community';
import type {
  JournalKind,
  JournalPage,
  JournalQuery,
  JournalRowBase,
  ReceiptKind,
} from '../journal/journal.types';
import { formatTwoDecimal } from '@/utils/numberFormat';
import useApplicationStore from '@/store';

export interface ReceiptJournalRow extends JournalRowBase {
  docType: 0 | 1;
  supplierName: string | null;
  operationName: string | null;
  stockName: string | null;
  stockFromName: string | null;
  materialId: number | null;
  materialName: string | null;
  qty: number | null;
  gross: number | null;
  net: number | null;
}

const money = ({ value }: { value: number | null }): string =>
  value == null ? '' : formatTwoDecimal(value);

/** колонки, одинаковые для обоих видов */
const sharedColumns: ColDef<ReceiptJournalRow>[] = [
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
    field: 'gross',
    headerName: 'Брутто',
    width: 130,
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

/** колонки только для приёма от поставщика */
const supplierColumns: ColDef<ReceiptJournalRow>[] = [
  ...sharedColumns.slice(0, 2), // Дата, Номер
  { field: 'supplierName', headerName: 'Поставщик', flex: 1, minWidth: 220 },
  { field: 'stockFromName', headerName: 'Склад-отправитель', width: 170 },
  ...sharedColumns.slice(2),    // Склад, Материал, Брутто, Нетто
];

/** колонки только для приёма из производства */
const productionColumns: ColDef<ReceiptJournalRow>[] = [
  ...sharedColumns.slice(0, 2),
  { field: 'operationName', headerName: 'Операция', flex: 1, minWidth: 220 },
  ...sharedColumns.slice(2),
];

async function fetchRealPage(query: JournalQuery): Promise<JournalPage<ReceiptJournalRow>> {
  const api = useApplicationStore().api;   // стор — внутри вызова, не на уровне модуля

  const res = await api.fetchReceiptJournal({
    doc_type: query.kind === 'production' ? 1 : 0,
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
      docType: d.doc_type as 0 | 1,
      supplierName: d.supplier_name,
      operationName: d.operation_name,
      stockName: d.stock_name,
      stockFromName: d.stock_from_name,
      materialId: d.material_id,
      materialName: d.material_name,
      qty: d.qty,
      gross: d.gross_weight,
      net: d.net_weight,
  }));
  return { total: res.total, items };
}

export const receiptJournals: Record<ReceiptKind, JournalKind<ReceiptJournalRow>> = {
  supplier: {
    kind: 'supplier',
    title: 'Приём от поставщика',
    createLabel: 'Приём от поставщика',
    searchPlaceholder: 'Номер, поставщик или материал',
    columns: supplierColumns,
    fetchPage: fetchRealPage,
  },
  production: {
    kind: 'production',
    title: 'Приём из производства',
    createLabel: 'Приём из производства',
    searchPlaceholder: 'Номер, операция или материал',
    columns: productionColumns,
    fetchPage: fetchRealPage,
  },
};
