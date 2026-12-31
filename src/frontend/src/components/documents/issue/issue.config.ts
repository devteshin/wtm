// src/components/documents/issue/issue.config.ts
import type { DocColDef } from '@/components/doc-grid/types';
import type { HeaderFieldDef } from '@/components/doc/types';
import { useIssueMetaStore, type IssueMetaKey } from '@/storeIssueMeta';
import { formatTwoDecimal } from '@/utils/numberFormat';
import { startOfToday, formatIsoDate } from '@/utils/dateFormat';

export const DOC_TYPE_ISSUE_SHIPMENT = 0;    // отгрузка покупателю (таблица shipment)
export const DOC_TYPE_ISSUE_PRODUCTION = 1;  // списание на производство (таблица production)

export type IssueDocType = typeof DOC_TYPE_ISSUE_SHIPMENT | typeof DOC_TYPE_ISSUE_PRODUCTION;

export const DOC_TYPE_OPTIONS: { id: IssueDocType; name: string }[] = [
  { id: DOC_TYPE_ISSUE_SHIPMENT, name: 'Отгрузка покупателю' },
  { id: DOC_TYPE_ISSUE_PRODUCTION, name: 'Списание на производство' },
];

export type IssueKind = 'customer' | 'production';

export const kindToType: Record<IssueKind, IssueDocType> = {
  customer: DOC_TYPE_ISSUE_SHIPMENT,
  production: DOC_TYPE_ISSUE_PRODUCTION,
};
export const kindOfType: Record<IssueDocType, IssueKind> = {
  [DOC_TYPE_ISSUE_SHIPMENT]: 'customer',
  [DOC_TYPE_ISSUE_PRODUCTION]: 'production',
};

export type IssueRow = {
  id: number;                   // локальный, для грида (emptyRow)
  material: number | null;      // material_id
  materialName: string | null;
  tare: number | null;          // № тары — существующий, tare_id
  qty: number | null;           // production: количество тар (shipment — строка = одна тара)
  gross: number | null;         // shipment
  net: number | null;           // оба вида
  tareMark: string | null;      // из material_data — только отображение
  materialMarkGroup: string | null;
};

export type IssueDocData = {
  id?: number;
  docType: IssueDocType;
  docNum: string;
  docDate: string;
  customerId: number | null;    // shipment
  stockId: number | null;       // склад-отправитель, оба вида
  stockToId: number | null;     // shipment
  operationId: number | null;   // production
  carNumber: string; carBrand: string; carDriver: string;  // shipment
};

export const createDoc = (docType: IssueDocType = DOC_TYPE_ISSUE_SHIPMENT): IssueDocData => ({
  id: undefined,
  docType,
  docNum: '',
  docDate: formatIsoDate(startOfToday()),
  customerId: null, stockId: null, stockToId: null, operationId: null,
  carNumber: '', carBrand: '', carDriver: '',
});

let rowSeq = 0;

/** единый источник локальных id строк: emptyRow и docToState (issue.mapping) не пересекутся */
export const nextRowId = (): number => ++rowSeq;

export const emptyRow = (): IssueRow => ({
  id: nextRowId(),
  material: null, materialName: null, tare: null, qty: null, gross: null, net: null,
  tareMark: null, materialMarkGroup: null,
});

const getMeta = () => useIssueMetaStore();

export const nameOf = (key: IssueMetaKey, id: number | null | undefined): string =>
  !id
    ? ''
    : getMeta().options(key).find((o) => o.id === id)?.name ?? `#${id}`;

const assertKeys = (fields: HeaderFieldDef[]): HeaderFieldDef[] => {
  const known = new Set<string>(getMeta().keys());
  if (!known.size) return fields;
  for (const f of fields) {
    if (f.type === 'select' && f.meta && !known.has(f.meta)) {
      throw new Error(`headerFields: неизвестный ключ справочника "${f.meta}"`);
    }
  }
  return fields;
};

export interface IssueHeaderOptions {
  lockOperation?: boolean;   // операторский режим: операция — пресет
  lockStock?: boolean;       // операторский режим: склад — пресет
  onCreateOperation?: (name: string) => Promise<number | null>;
}

export function headerFields(
  doc: IssueDocData,
  opts: IssueHeaderOptions = {},
): HeaderFieldDef[] {
  const isShipment = doc.docType === DOC_TYPE_ISSUE_SHIPMENT;

  return assertKeys([
    { prop: 'docNum',  label: 'Номер документа', type: 'text', span: 12, placeholder: 'номер документа' },
    { prop: 'docDate', label: 'Дата документа',  type: 'date', span: 12 },
    { prop: 'docType', label: 'Тип документа', type: 'select',
      options: DOC_TYPE_OPTIONS.map((o) => ({ ...o })),
      clearable: false,
      disabled: true },   // вид задаёт журнал; переключение — смена журнала, не поля

    // отгрузка покупателю
    { prop: 'customerId', label: 'Покупатель',       type: 'select', meta: 'customers',  hidden: !isShipment },
    { prop: 'stockToId',  label: 'Склад-получатель', type: 'select', meta: 'warehouses', hidden: !isShipment },
    { prop: 'carNumber',  label: 'Автомобиль', type: 'text', span: 12, placeholder: 'гос.номер автомобиля', hidden: !isShipment },
    { prop: 'carBrand',   label: 'Марка',      type: 'text', span: 12, placeholder: 'марка автомобиля',     hidden: !isShipment },
    { prop: 'carDriver',  label: 'Водитель',  type: 'text', placeholder: 'ФИО водителя', hidden: !isShipment },

    // списание на производство
    { prop: 'operationId', label: 'Операция', type: 'select', meta: 'operations',
      hidden: isShipment, disabled: opts.lockOperation === true, onCreate: opts.onCreateOperation },

    // склад-отправитель — у обоих видов
    { prop: 'stockId', label: 'Склад', type: 'select', meta: 'warehouses', disabled: opts.lockStock === true },
  ]);
}

const materialColumn: DocColDef<IssueRow> = {
  field: 'material', headerName: 'Материал',
  flex: 3,
  minWidth: 320,
  cellEditor: 'SelectEditor',
  cellEditorPopup: true,
  cellEditorPopupPosition: 'under',
  cellEditorParams: () => ({ options: getMeta().options('materials') }),
  valueFormatter: (p) => {
    const r = p.data as IssueRow;
    if (p.node?.rowPinned) return '';           // pinned-строка итогов
    // имя из строки надёжнее: не зависит от полноты справочника в метe
    return r?.materialName || nameOf('materials', (p as { value: number | null }).value);
  },
};

const tareColumn: DocColDef<IssueRow> = {
  field: 'tare', headerName: '№ тары', type: 'rightAligned', maxWidth: 140,
  cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 0 },
  fillMode: 'increment',
  // до мастера подбора — ручной ввод; мастер заменит редактор подбора из остатков
};

// отображаемые поля из material_data: заполняет мастер подбора, руками не вводятся
const tareMarkColumn: DocColDef<IssueRow> = {
  field: 'tareMark', headerName: 'Марка тары',
  editable: false,
};

const materialMarkGroupColumn: DocColDef<IssueRow> = {
  field: 'materialMarkGroup', headerName: 'Марка/группа материала',
  editable: false,
};

const qtyColumn: DocColDef<IssueRow> = {
  field: 'qty', headerName: 'Кол-во', type: 'rightAligned', maxWidth: 110,
  cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 0 },
  fillMode: 'increment',
  valueFormatter: (p) => {
    if (p.node?.rowPinned) return String((p as { value: number | null }).value ?? '');
    return formatTwoDecimal((p as { value: number | null }).value);
  },
};

const grossColumn: DocColDef<IssueRow> = {
  field: 'gross', headerName: 'Вес брутто', type: 'rightAligned',
  cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 2 },
  valueFormatter: (p) => formatTwoDecimal((p as { value: number | null }).value),
};

const netColumn: DocColDef<IssueRow> = {
  field: 'net', headerName: 'Вес нетто', type: 'rightAligned',
  cellEditor: 'agNumberCellEditor', cellEditorParams: { precision: 2 },
  valueFormatter: (p) => formatTwoDecimal((p as { value: number | null }).value),
};

export function columns(docType: IssueDocType): DocColDef<IssueRow>[] {
  return docType === DOC_TYPE_ISSUE_PRODUCTION
    ? [materialColumn, tareMarkColumn, materialMarkGroupColumn, tareColumn, qtyColumn, netColumn]
    : [materialColumn, tareMarkColumn, materialMarkGroupColumn, tareColumn, grossColumn, netColumn];
}

export function validateDoc(doc: IssueDocData, rows: IssueRow[]): string[] {
  const errors: string[] = [];
  const isShipment = doc.docType === DOC_TYPE_ISSUE_SHIPMENT;

  const filled = rows.filter((r) => r.tare !== null || r.net !== null || r.gross !== null);
  if (!filled.length) errors.push('Табличная часть пуста');
  if (!doc.docNum.trim()) errors.push('Не указан номер документа');

  // дубли номеров тар — группировка по материалу, как в приёмке
  const byMaterial = new Map<number, number[]>();
  for (const r of filled) {
    if (r.tare === null || r.material === null) continue;
    const list = byMaterial.get(r.material) ?? [];
    list.push(r.tare);
    byMaterial.set(r.material, list);
  }
  for (const [material, nums] of byMaterial) {
    if (new Set(nums).size !== nums.length) {
      errors.push(`Материал ${nameOf('materials', material)}: номера тар повторяются`);
    }
  }

  for (const r of filled) {
    if (r.material === null) errors.push(`Строка ${r.id}: не указан материал`);
    if (r.tare === null) errors.push(`Строка ${r.id}: не указан номер тары`);
    if (r.net === null) errors.push(`Строка ${r.id}: не указан вес нетто`);

    if (isShipment) {
      if (r.gross === null) errors.push(`Строка ${r.id}: не указан вес брутто`);
      if (r.net !== null && r.gross !== null && r.net > r.gross) {
        errors.push(`Строка ${r.id}: вес нетто больше веса брутто`);
      }
    } else {
      if (r.qty === null || r.qty < 1) errors.push(`Строка ${r.id}: количество должно быть не меньше 1`);
    }
  }

  if (!doc.stockId) errors.push('Не указан склад');

  if (isShipment) {
    if (!doc.customerId) errors.push('Не указан покупатель');
    if (!doc.stockToId) errors.push('Не указан склад-получатель');
  } else {
    if (!doc.operationId) errors.push('Не указана операция');
  }

  return errors;
}
