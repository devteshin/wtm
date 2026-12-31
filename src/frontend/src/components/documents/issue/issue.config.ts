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
  id: number;

  material: number | null;
  materialName: string | null;
  tare: number | null;

  qty: number | null;          // 1 — целиком; null — частичное списание
  net: number | null;          // нетто списания
  gross: number | null;        // только shipment

  grossRemain: number | null;  // фактический брутто-остаток после операции
  tareWeight: number | null;

  /**
   * Только UI:
   * true — новая строка, обе цифры можно вводить;
   * false — legacy-строка с неизвестным grossRemain либо полное списание.
   */
  grossRemainEditable: boolean;

  tareMark: string | null;
  materialMarkGroup: string | null;
  tareKindName: string | null;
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
  material: null,
  materialName: null,
  tare: null,
  qty: null,
  gross: null,
  net: null,
  grossRemain: null,
  tareWeight: null,
  grossRemainEditable: true,
  tareMark: null,
  materialMarkGroup: null,
  tareKindName: null,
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
    { prop: 'customerId', label: 'Покупатель',       type: 'select', meta: 'customers',  hidden: !isShipment, disabled: doc.stockToId != null },
    { prop: 'stockToId',  label: 'Склад-получатель', type: 'select', meta: 'warehouses', hidden: !isShipment, disabled: doc.customerId != null },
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

const readOnly = {
  editable: false,
} as const;



const materialColumn: DocColDef<IssueRow> = {
  field: 'material', headerName: 'Материал',
  flex: 3,
  minWidth: 320,
  ...readOnly,
  valueFormatter: (p) => {
    const r = p.data as IssueRow;
    if (p.node?.rowPinned) return '';           // pinned-строка итогов
    // имя из строки надёжнее: не зависит от полноты справочника в метe
    return r?.materialName || nameOf('materials', (p as { value: number | null }).value);
  },
};

const tareColumn: DocColDef<IssueRow> = {
  field: 'tare', headerName: '№ тары', type: 'rightAligned', maxWidth: 140,
  ...readOnly,
  // до мастера подбора — ручной ввод; мастер заменит редактор подбора из остатков
};

// отображаемые поля из material_data: заполняет мастер подбора, руками не вводятся
const tareMarkColumn: DocColDef<IssueRow> = {
  field: 'tareMark', headerName: 'Марка тары',
  ...readOnly,
  editable: false,
  
};

const materialMarkGroupColumn: DocColDef<IssueRow> = {
  field: 'materialMarkGroup', headerName: 'Марка/группа материала',
  ...readOnly,
  editable: false,
};

const tareKindNameColumn: DocColDef<IssueRow> = {
  field: 'tareKindName', headerName: 'Тип тары',
  ...readOnly,
  editable: false,
};

const qtyColumn: DocColDef<IssueRow> = {
  field: 'qty', headerName: 'Кол-во', type: 'rightAligned', maxWidth: 110,
  ...readOnly,
  valueFormatter: (p) => {
    if (p.node?.rowPinned) return String(p.value ?? 0);
    return p.value === 1 ? '1' : '';
  },
};



const grossColumn: DocColDef<IssueRow> = {
  field: 'gross', headerName: 'Вес брутто', type: 'rightAligned',
  ...readOnly,
  valueFormatter: (p) => formatTwoDecimal((p as { value: number | null }).value),
};

const grossBeforeColumn: DocColDef<IssueRow> = {
  field: 'grossBefore',
  colId: 'grossBefore',
  headerName: 'Брутто до',
  headerTooltip: 'Нетто списания + брутто-остаток после операции',
  type: 'rightAligned',
  ...readOnly,

  valueGetter: (p) => {
    const row = p.data as IssueRow | undefined;
    if (!row || p.node?.rowPinned) return null;

    if (row.qty === 1) {
      return row.net !== null && row.tareWeight !== null
        ? row.net + row.tareWeight
        : null;
    }

    return row.net !== null && row.grossRemain !== null
      ? row.net + row.grossRemain
      : null;
  },

  valueFormatter: (p) =>
    p.node?.rowPinned
      ? ''
      : formatTwoDecimal(p.value as number | null),
};

const grossRemainColumn: DocColDef<IssueRow> = {
  field: 'grossRemain',
  headerName: 'Остаток брутто',
  headerTooltip: 'Фактический вес позиции сразу после этой операции',
  type: 'rightAligned',

  editable: (params) => {
    const row = params.data as IssueRow | undefined;

    return !params.node.rowPinned &&
      row?.qty !== 1 &&
      row?.grossRemainEditable === true;
  },

  cellEditor: 'agNumberCellEditor',
  cellEditorParams: { precision: 2 },

  valueFormatter: (p) => {
    if (p.node?.rowPinned) return '';

    const row = p.data as IssueRow | undefined;

    // Для полного списания в БД пишется служебный 0,
    // но пользователю показываем пустую ячейку.
    if (row?.qty === 1) return '';

    return formatTwoDecimal(p.value as number | null);
  },
};


const createNetColumn = (isProduction: boolean): DocColDef<IssueRow> => ({
  field: 'net',
  headerName: 'Вес нетто',
  type: 'rightAligned',

  // Отгрузка — полностью только для чтения.
  // Производство — редактируется только нетто обычных строк.
  editable: (params) => isProduction && !params.node.rowPinned,

  cellEditor: 'agNumberCellEditor',
  cellEditorParams: { precision: 2 },

  valueFormatter: (p) =>
    formatTwoDecimal((p as { value: number | null }).value),
});



export function columns(docType: IssueDocType): DocColDef<IssueRow>[] {
  const isProduction = docType === DOC_TYPE_ISSUE_PRODUCTION;

  if (!isProduction) {
    return [
      materialColumn,
      tareMarkColumn,
      materialMarkGroupColumn,
      tareKindNameColumn,
      tareColumn,
      grossColumn,
      createNetColumn(false),
    ];
  }

  return [
    materialColumn,
    tareMarkColumn,
    materialMarkGroupColumn,
    tareKindNameColumn,
    tareColumn,
    qtyColumn,
    grossBeforeColumn,
    createNetColumn(true),
    grossRemainColumn,
  ];
}

export function validateDoc(doc: IssueDocData, rows: IssueRow[]): string[] {
  const errors: string[] = [];
  const isShipment = doc.docType === DOC_TYPE_ISSUE_SHIPMENT;

  if (!rows.length) errors.push('Табличная часть пуста');
  if (!doc.docNum.trim()) errors.push('Не указан номер документа');

  const positions = new Set<string>();

  for (const row of rows) {
    if (row.material === null) {
      errors.push(`Строка ${row.id}: не указан материал`);
    }
    if (row.tare === null) {
      errors.push(`Строка ${row.id}: не указан номер тары`);
    }
    if (row.net === null || row.net <= 0) {
      errors.push(`Строка ${row.id}: вес нетто должен быть больше нуля`);
    }

    if (row.material !== null && row.tare !== null) {
      const key = `${row.material}_${row.tare}`;
      if (positions.has(key)) {
        errors.push(
          `Материал ${row.materialName || nameOf('materials', row.material)}, ` +
          `тара ${row.tare}: позиция повторяется`,
        );
      }
      positions.add(key);
    }

    if (isShipment) {
      if (row.gross === null || row.gross <= 0) {
        errors.push(`Строка ${row.id}: не указан вес брутто`);
      }

      if (
        row.net !== null &&
        row.gross !== null &&
        row.net > row.gross
      ) {
        errors.push(`Строка ${row.id}: вес нетто больше веса брутто`);
      }

      continue;
    }

    if (row.qty !== null && row.qty !== 1) {
      errors.push(
        `Строка ${row.id}: количество может быть 1 или пусто ` +
        `для частичного списания`,
      );
      continue;
    }

    // Полное списание: физического остатка позиции нет.
    if (row.qty === 1) continue;

    // Старая строка: grossRemain неизвестен и редактирование заблокировано.
    // Разрешаем сохранять её с NULL, меняя только нетто.
    if (!row.grossRemainEditable) continue;

    // Новая частичная строка: производство должно передать обе цифры.
    if (row.grossRemain === null || row.grossRemain <= 0) {
      errors.push(`Строка ${row.id}: укажите остаток брутто после списания`);
      continue;
    }

    if (
      row.tareWeight !== null &&
      row.grossRemain < row.tareWeight
    ) {
      errors.push(
        `Строка ${row.id}: остаток брутто меньше веса тары ` +
        `(${row.tareWeight})`,
      );
    }
    
  }

  if (!doc.stockId) errors.push('Не указан склад');

  if (isShipment) {
    const hasCustomer = doc.customerId != null;
    const hasStockTo = doc.stockToId != null;
    if (hasCustomer && hasStockTo) errors.push('Укажите только один реквизит: покупателя или склад-поплучатель');
    else if (!hasCustomer && !hasStockTo) errors.push('Укажите покапателя или склад-получатель');
  } else if (!doc.operationId) {
    errors.push('Не указана операция');
  }

  return errors;
}
