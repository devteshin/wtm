// src/documents/receipt/receipt.config.ts
import type { DocColDef } from '@/components/doc-grid/types';
import type { HeaderFieldDef } from '@/components/doc/types';
import { useReceiptMetaStore, type MetaKey } from '@/storeReceiptMeta';
import { formatTwoDecimal } from '@/utils/numberFormat';

export const RECEIPT_DOC_TYPE = 1;

export type ReceiptRow = {
  id: number;                    // локальный, для грида (emptyRow)
  material: number | null;       // material_id
  materialGroup: number| null;   // группа материала - Mo, W, Zn и т.д. 
  materialKind: number[] | null; // shape_ids
  tareNum: number | null;        // № тары = tare_id
  tareMark: string | null;       // марка тары
  gross: number | null;
  net: number | null;
  tareKind: number | null;       // tare_type_id
  nextOperationFlag: number | null;
};

export type ReceiptDocData = {
  id?: number; 
  docNum: string;
  docDate: string;
  supplierId: number | null;
  supplierWhId: number | null;
  vehicle: string;
  brand: string;
  driver: string;
  operationId: number | null;
  warehouseId: number | null;
};

export const createDoc = (): ReceiptDocData => ({
  id: undefined,
  docNum: '',
  docDate: new Date().toISOString().slice(0, 10),
  supplierId: null, supplierWhId: null,
  vehicle: '', brand: '', driver: '',
  operationId: null, warehouseId: null,
});

let rowSeq = 0;
export const emptyRow = (): ReceiptRow => ({
  id: ++rowSeq,
  material: null, materialKind: null, materialGroup: null, tareNum: null, tareMark: null,
  gross: null, net: null, tareKind: null, nextOperationFlag: null,
});

const meta = useReceiptMetaStore();

export const nameOf = (key: MetaKey, id: number | null | undefined): string =>
  !id   // null | undefined | 0 — реквизит не задан
    ? ''
    : meta.options(key).find((o) => o.id === id)?.name ?? `#${id}`;


const fmt2 = (v: unknown): string =>
  v === null || v === undefined ? '' : Number(v).toFixed(2);

/**
 * Проверка, что ключи справочников в select-полях существуют в мете документа.
 * Падает сразу при инициализации модуля, а не в рантайме при открытии селекта.
 */
const assertKeys = (fields: HeaderFieldDef[]): HeaderFieldDef[] => {
  const known = new Set<string>(meta.keys());
  for (const f of fields) {
    if (f.type === 'select' && f.meta && !known.has(f.meta)) {
      throw new Error(`headerFields: неизвестный ключ справочника "${f.meta}"`);
    }
  }
  return fields;
};

export const headerFields: HeaderFieldDef[] = assertKeys([
  { prop: 'docNum',     label: 'Номер документа', type: 'text', span: 12, placeholder: 'номер документа' },
  { prop: 'docDate',    label: 'Дата документа',  type: 'date', span: 12 },
  { prop: 'supplierId',   label: 'Поставщик',        type: 'select', meta: 'suppliers' },
  { prop: 'supplierWhId', label: 'Склад-поставщик',  type: 'select', meta: 'supplierWhs' },
  { prop: 'materialId',   label: 'Материал',         type: 'select', meta: 'materials' },
  { prop: 'vehicle',    label: 'Автомобиль', type: 'text', span: 12, placeholder: 'гос.номер автомобиля' },
  { prop: 'brand',      label: 'Марка',      type: 'text', span: 12, placeholder: 'марка атомобиля' },
  { prop: 'driver',     label: 'Водитель',   type: 'text', placeholder: 'ФИО водителя' },
  { prop: 'operationId', label: 'Операция', type: 'select', meta: 'operations' },
  { prop: 'warehouseId', label: 'Склад',    type: 'select', meta: 'warehouses' },
]);

export const columns: DocColDef<ReceiptRow>[] = [
  {
    field: 'material', headerName: 'Материал',
    cellEditor: 'SelectEditor',
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: meta.options('materials') }),
    valueFormatter: (p) => nameOf('materials', (p as { value: number | null }).value),
  },
  {
    field: 'materialKind', headerName: 'Вид материала',
    cellEditor: 'MultiSelectEditor',
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: meta.options('materialKinds') }),
    valueFormatter: (p) => {
      const ids = (p as { value: unknown }).value;
      if (!Array.isArray(ids)) return String(ids ?? ''); // pinned-строка итогов
      return ids.map((id) => nameOf('materialKinds', id)).join(', ');
    },
  },
  {
    field: 'materialGroup', headerName: 'Группа материала',
    cellEditor: 'SelectEditor',
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: meta.options('materialGroups') }),
    valueFormatter: (p) => nameOf('materialGroups', (p as { value: number | null }).value),
  },
  {
    field: 'tareNum', headerName: '№ тары', type: 'rightAligned', maxWidth: 140,
    cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 0 },
    fillMode: 'increment',
  },
  {
    field: 'tareMark', headerName: 'Марка тары',
    cellEditor: 'agTextCellEditor',
  },
  {
    field: 'gross', headerName: 'Вес брутто', type: 'rightAligned',
    cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 2 },
    valueFormatter: (p) => formatTwoDecimal((p as { value: number | null }).value),
  },
  {
    field: 'net', headerName: 'Вес нетто', type: 'rightAligned',
    cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 2 },
    valueFormatter: (p) => formatTwoDecimal((p as { value: number | null }).value),
  },
  {
    field: 'tareKind', headerName: 'Вид тары',
    cellEditor: 'SelectEditor',
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: meta.options('tareKinds') }),
    valueFormatter: (p) => nameOf('tareKinds', (p as { value: number | null }).value),
  },
];

/** Бизнес-проверки перед проведением. Возвращают список сообщений. */
export function validateDoc(doc: ReceiptDocData, rows: ReceiptRow[]): string[] {
  const errors: string[] = [];

  const filled = rows.filter((r) => r.tareNum !== null || r.gross !== null || r.net !== null);
  if (!filled.length) errors.push('Табличная часть пуста');
  if (!doc.docNum.trim()) errors.push('Не указан номер документа');

  const nums = filled.map((r) => r.tareNum).filter((v): v is number => v !== null);
  if (new Set(nums).size !== nums.length) errors.push('Номера тар повторяются');

  for (const r of filled) {
    if (r.net !== null && r.gross !== null && r.net > r.gross) {
      errors.push(`Строка ${r.id}: вес нетто больше веса брутто`);
    }
  }

  for (const r of filled) {
  if (r.tareNum === null) errors.push(`Строка ${r.id}: не указан номер тары`);
}

  return errors;
}
