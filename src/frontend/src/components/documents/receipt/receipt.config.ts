// src/documents/receipt/receipt.config.ts
import type { DocColDef } from '@/components/doc-grid/types';
import type { HeaderFieldDef } from '@/components/doc/types';
import { useReceiptMetaStore, type MetaKey } from '@/storeReceiptMeta';
import { formatTwoDecimal } from '@/utils/numberFormat';
import { startOfToday, formatIsoDate } from '@/utils/dateFormat'

export const DOC_TYPE_SUPPLIER = 0;    // приход от поставщика / перемещение
export const DOC_TYPE_PRODUCTION = 1;  // приём из производства
export type ReceiptDocType = typeof DOC_TYPE_SUPPLIER | typeof DOC_TYPE_PRODUCTION;

// Это системный enum, а не справочник из меты — держим статично в конфиге
export const DOC_TYPE_OPTIONS: { id: ReceiptDocType; name: string }[] = [
  { id: DOC_TYPE_SUPPLIER, name: 'Приход от поставщика / перемещение' },
  { id: DOC_TYPE_PRODUCTION, name: 'Приём из производства' },
];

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
  nextOperationFlag: boolean;
};

export type ReceiptDocData = {
  id?: number; 
  docType: ReceiptDocType;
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

export const createDoc = (docType: ReceiptDocType = DOC_TYPE_SUPPLIER): ReceiptDocData => ({
  id: undefined,
  docType,
  docNum: '',
  docDate: formatIsoDate(startOfToday()),
  supplierId: null, supplierWhId: null,
  vehicle: '', brand: '', driver: '',
  operationId: null, warehouseId: null,
});

let rowSeq = 0;
export const emptyRow = (): ReceiptRow => ({
  id: ++rowSeq,
  material: null, materialKind: null, materialGroup: null, tareNum: null, tareMark: null,
  gross: null, net: null, tareKind: null, nextOperationFlag: false,
});

const getMeta = () => useReceiptMetaStore();

export const nameOf = (key: MetaKey, id: number | null | undefined): string =>
  !id   // null | undefined | 0 — реквизит не задан
    ? ''
    : getMeta().options(key).find((o) => o.id === id)?.name ?? `#${id}`;


/**
 * Проверка, что ключи справочников в select-полях существуют в мете документа.
 * Падает сразу при инициализации модуля, а не в рантайме при открытии селекта.
 */
const assertKeys = (fields: HeaderFieldDef[]): HeaderFieldDef[] => {
  const known = new Set<string>(getMeta().keys());
  if (!known.size) return fields;   // мета ещё не загружена — проверим после load()
  for (const f of fields) {
    if (f.type === 'select' && f.meta && !known.has(f.meta)) {
      throw new Error(`headerFields: неизвестный ключ справочника "${f.meta}"`);
    }
  }
  return fields;
};

export function headerFields(
  doc: ReceiptDocData,
  opts: { 
    lockType?: boolean; 
    lockOperation?: boolean;
    lockWarehouse?: boolean;
    onCreateOperation?: (name: string) => Promise<number | null>; 
  } = {},
  
): HeaderFieldDef[] {
  const isProd = doc.docType === DOC_TYPE_PRODUCTION;

  return assertKeys([
    { prop: 'docNum',  label: 'Номер документа', type: 'text', span: 12, placeholder: 'номер документа' },
    { prop: 'docDate', label: 'Дата документа',  type: 'date', span: 12 },
    { prop: 'docType', label: 'Тип документа', type: 'select',
      options: DOC_TYPE_OPTIONS.map((o) => ({ ...o })),
      clearable: false,
      disabled: opts.lockType === true },
    { prop: 'supplierId',   label: 'Поставщик',       type: 'select', meta: 'suppliers',
      hidden: isProd, disabled: doc.supplierWhId != null },
    { prop: 'supplierWhId', label: 'Склад-поставщик', type: 'select', meta: 'supplierWhs',
      hidden: isProd, disabled: doc.supplierId != null },
    { prop: 'vehicle', label: 'Автомобиль', type: 'text', span: 12, placeholder: 'гос.номер автомобиля', hidden: isProd },
    { prop: 'brand',   label: 'Марка',      type: 'text', span: 12, placeholder: 'марка автомобиля',     hidden: isProd },
    { prop: 'driver',  label: 'Водитель',   type: 'text', placeholder: 'ФИО водителя',              hidden: isProd },
    { prop: 'operationId', label: 'Операция', type: 'select', meta: 'operations', disabled: opts.lockOperation === true, onCreate: opts.onCreateOperation },
    { prop: 'warehouseId', label: 'Склад',    type: 'select', meta: 'warehouses', disabled: opts.lockWarehouse === true },
  ]);
}

export const baseColumns: DocColDef<ReceiptRow>[] = [
  {
    field: 'material', headerName: 'Материал',
    flex: 3,
    minWidth: 320,
    cellEditor: 'SelectEditor',
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: getMeta().options('materials') }),
    valueFormatter: (p) => nameOf('materials', (p as { value: number | null }).value),
  },
  {
    field: 'materialKind', headerName: 'Вид материала',
    cellEditor: 'MultiSelectEditor',
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: getMeta().options('materialKinds') }),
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
    cellEditorParams: () => ({ options: getMeta().options('materialGroups') }),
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
    editable: false,
    valueFormatter: (p) => formatTwoDecimal((p as { value: number | null }).value),
  },
  {
    field: 'tareKind', headerName: 'Вид тары',
    cellEditor: 'SelectEditor',
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: getMeta().options('tareKinds') }),
    valueFormatter: (p) => nameOf('tareKinds', (p as { value: number | null }).value),
  },
];

const EmptyCellRenderer = (): string => ''; // рендерит пустую ячейку

const nextOpColumn: DocColDef<ReceiptRow> = {
  field: 'nextOperationFlag',
  headerName: 'Запрет',
  headerTooltip: 'Запрет передачи на следующий этап (по умолчанию — разрешено)',
  hide: true,          // ← исходно скрыта; watch управляет видимостью
  maxWidth: 90,
  editable: (params) => !params.node.rowPinned,
  cellRenderer: 'agCheckboxCellRenderer',
  cellEditor: 'agCheckboxCellEditor',
  cellRendererSelector: (params) =>
    params.node.rowPinned ? { component: EmptyCellRenderer } : undefined,
};

export function columns(docType: ReceiptDocType): DocColDef<ReceiptRow>[] {
  return docType === DOC_TYPE_PRODUCTION ? [...baseColumns, nextOpColumn] : baseColumns;
}

/** Бизнес-проверки перед проведением. Возвращают список сообщений. */
export function validateDoc(doc: ReceiptDocData, rows: ReceiptRow[]): string[] {
  const errors: string[] = [];

  const filled = rows.filter((r) => r.tareNum !== null || r.gross !== null || r.net !== null);
  if (!filled.length) errors.push('Табличная часть пуста');
  if (!doc.docNum.trim()) errors.push('Не указан номер документа');

  const byMaterial = new Map<number, number[]>();           // material_id → номера тар
  for (const r of filled) {
    if (r.tareNum === null || r.material === null) continue;
    const list = byMaterial.get(r.material) ?? [];
    list.push(r.tareNum);
    byMaterial.set(r.material, list);
  }
  for (const [material, nums] of byMaterial) {
    if (new Set(nums).size !== nums.length) {
      errors.push(`Материал ${nameOf('materials', material)}: номера тар повторяются`);
    }
  }

  for (const r of filled) {
    if (r.net !== null && r.gross !== null && r.net > r.gross) {
      errors.push(`Строка ${r.id}: вес нетто больше веса брутто`);
    }
  }

  for (const r of filled) {
  if (r.tareNum === null) errors.push(`Строка ${r.id}: не указан номер тары`);
  }

  if (!doc.warehouseId) errors.push('Не указан склад');

  if (doc.docType === DOC_TYPE_PRODUCTION) {
    if (!doc.operationId) errors.push('Не указана операция');
  } else {
    const hasSupplier = doc.supplierId != null;
    const hasWhFrom = doc.supplierWhId != null;
    if (hasSupplier && hasWhFrom) errors.push('Укажите только один реквизит: поставщика или склад-поставщик');
    else if (!hasSupplier && !hasWhFrom) errors.push('Укажите поставщика или склад-поставщик');
  }

  return errors;
}
