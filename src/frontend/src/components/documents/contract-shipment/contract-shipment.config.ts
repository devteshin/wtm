// src/documents/receipt-contract/contract-shipment/contract-shipment.config.ts
// Документ «Отгрузка от поставщика по контракту» (ContractShipment).
// Конфиг: шапка (DocHeaderForm), колонки списка в карточке и табличной части,
// фабрики строк, правило заполненности, итоги, сортировка.
// Временные id — только для getRowId внутри сессии; в payload не уходят.
import type { DocColDef } from '@/components/doc-grid/types';
import type { HeaderFieldDef } from '@/components/doc/types';
import { formatTwoDecimal } from '@/utils/numberFormat';

// ---------- идентичность строк ----------
let tempId = 0;
export const nextTempId = (): number => --tempId;

// ---------- строки ----------
export type ContractShipmentItemRow = {
  id: number;                    // серверный или временный отрицательный; в payload не уходит
  nomenclatureId: number | null;
  netWeight: number | null;
};

export type ContractShipmentDocRow = {
  id: number;                    // серверный или временный отрицательный (см. payload)
  docNumber: string;
  shipmentDate: string | null;   // ISO YYYY-MM-DD
  plannedReceiptDate: string | null;
  truckNumber: string | null;
  truckBrand: string | null;
  driver: string | null;
  arrivalDocId: number | null;   // заполнен → документ поступил: read-only
  arrivalNumber: string | null;  // номер приходного документа — для статуса и locked-note
  totalWeight: number | null;    // вес документа (сумма позиций) — для списка и пилюль
};

// ---------- шапка документа ----------
// select-полей нет, но DOC_OPTIONS в компоненте документа provide обязателен
// (useDocOptions бросает исключение при отсутствии провайдера).
export const headerFields: HeaderFieldDef[] = [
  { prop: 'docNumber',          label: 'Номер',           type: 'text', span: 12,
    placeholder: 'Номер документа',
    rules: [{ required: true, message: 'Укажите номер документа', trigger: 'blur' }] },
  { prop: 'shipmentDate',       label: 'Дата отгрузки',   type: 'date', span: 12 },
  { prop: 'plannedReceiptDate', label: 'Плановый приход', type: 'date', span: 12 },
  { prop: 'truckNumber',        label: 'Автомобиль',      type: 'text', span: 12,
    placeholder: 'гос.номер автомобиля' },
  { prop: 'truckBrand',         label: 'Марка',           type: 'text', span: 12,
    placeholder: 'марка автомобиля' },
  { prop: 'driver',             label: 'Водитель',        type: 'text', span: 12,
    placeholder: 'ФИО водителя' },
];

// ---------- фабрики строк ----------
export const emptyContractShipmentItemRow = (): ContractShipmentItemRow => ({
  id: nextTempId(),
  nomenclatureId: null,
  netWeight: null,
});

// строка списка карточки; создание из карточки больше не добавляет строку в список —
// «Добавить отгрузку» открывает пустой документ, фабрика нужна для getRowId
export const emptyContractShipmentRow = (): ContractShipmentDocRow => ({
  id: nextTempId(),
  docNumber: '',
  shipmentDate: null,
  plannedReceiptDate: null,
  truckNumber: null,
  truckBrand: null,
  driver: null,
  arrivalDocId: null,
  arrivalNumber: null,
  totalWeight: null,
});

// ---------- фильтр «в строке есть данные» (не валидация) ----------
// пустая строка → false; строка с любым реквизитом → true.
// Парность реквизитов (номенклатура + вес > 0) проверяет валидация документа при сохранении.
export const isFilledContractShipmentItemRow = (r: ContractShipmentItemRow): boolean =>
  r.nomenclatureId !== null || (r.netWeight ?? 0) !== 0;

// Enter/кнопка добавляют строку, только если все существующие полны
export const canAppendContractShipmentItemRow = (rows: ContractShipmentItemRow[]): boolean =>
  rows.every(isFilledContractShipmentItemRow);

// ---------- итоги: считает документ, DocGrid только рисует ----------
export const computeContractShipmentItemTotals = (rows: ContractShipmentItemRow[]) => ({
  netWeight: rows.reduce((s, r) => s + (r.netWeight ?? 0), 0),
});

// ---------- сортировка-инвариант ----------
// список документов: по дате отгрузки, null-даты — в хвосте (как в графике)
export const sortContractShipmentRows = (rows: ContractShipmentDocRow[]): ContractShipmentDocRow[] =>
  [...rows].sort((a, b) => {
    if (!a.shipmentDate && !b.shipmentDate) return a.id - b.id;
    if (!a.shipmentDate) return 1;
    if (!b.shipmentDate) return -1;
    return a.shipmentDate < b.shipmentDate ? -1 : a.shipmentDate > b.shipmentDate ? 1 : 0;
  });

// ---------- колонки списка документов в карточке (read-only грид) ----------
export const makeContractShipmentColumns = (): DocColDef<ContractShipmentDocRow>[] => [
  { 
    field: 'docNumber', 
    headerName: 'Номер', 
    flex: 2, 
    minWidth: 120, 
    editable: false 
  },
  { 
    field: 'shipmentDate', 
    headerName: 'Отгрузка', 
    width: 110, 
    type: 'dateColumn', 
    editable: false 
  },
  { 
    field: 'plannedReceiptDate', 
    headerName: 'План. приход', 
    width: 120, 
    type: 'dateColumn', 
    editable: false 
  },
  {
    field: 'totalWeight', 
    headerName: 'Вес, кг', 
    width: 110, 
    editable: false,
    valueFormatter: (p) => (p.value == null ? '—' : formatTwoDecimal(Number(p.value)))
  },
  {
    headerName: 'Статус', 
    width: 110, 
    editable: false,
    valueGetter: (p) => (p.data?.arrivalDocId ? 'Поступило' : 'В пути'),
    cellClassRules: {
      'pill-received': (p) => Boolean(p.data?.arrivalDocId),
      'pill-transit': (p) => !p.data?.arrivalDocId
    }
  },
  { 
    field: 'arrivalNumber', 
    headerName: 'Приход', 
    flex: 1, 
    minWidth: 110, 
    editable: false 
  }
];


// ---------- колонки табличной части (редактируемый грид документа) ----------
export type ContractShipmentItemColumnCtx = {
  nomenclature: () => frontend.IMetaOption[];
  editable: boolean;
};

export const makeContractShipmentItemColumns = (
    opts: ContractShipmentItemColumnCtx,
): DocColDef<ContractShipmentItemRow>[] => [
  {
    field: 'nomenclatureId',
    headerName: 'Номенклатура',
    flex: 3,
    minWidth: 380,
    editable: opts.editable,
    cellEditor: 'SelectEditor',
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: opts.nomenclature() }),
    valueFormatter: (p) =>
      p.node?.rowPinned
        ? String(p.value ?? '')
        : opts.nomenclature().find((o) => o.id === p.value)?.name ?? '',
  },
  {
    field: 'netWeight',
    headerName: 'Вес, кг',
    width: 130,
    type: 'rightAligned',
    editable: opts.editable,
    cellEditor: 'agNumberCellEditor',
    cellEditorParams: { precision: 2 },
    valueFormatter: (p) => (p.value == null ? '' : formatTwoDecimal(Number(p.value))),
  },
];

// ---------- валидация перед сохранением: список сообщений ----------
export const validateContractShipmentDoc = (
  doc: ContractShipmentDocRow,
  rows: ContractShipmentItemRow[],
): string[] => {
  const errors: string[] = [];
  if (!doc.docNumber.trim()) errors.push('Укажите номер документа');
  const filled = rows.filter(isFilledContractShipmentItemRow);
  if (!filled.length) errors.push('Добавьте хотя бы одну позицию номенклатуры с весом');
  filled.forEach((r, i) => {
    if (r.nomenclatureId === null) errors.push(`Позиция ${i + 1}: не указана номенклатура`);
    else if (!((r.netWeight ?? 0) > 0)) errors.push(`Позиция ${i + 1}: укажите вес больше нуля`);
  });
  return errors;
}; 
 