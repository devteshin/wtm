// src/documents/receipt-contract/contract.config.ts
import type { DocColDef } from '@/components/doc-grid/types';
import DateEditor from '@/components/doc-grid/editors/DateEditor.vue';
import SelectEditor from '@/components/doc-grid/editors/SelectEditor.vue';
import { startOfToday, parseIsoDate, formatDateShort } from '@/utils/dateFormat';
import { formatTwoDecimal, formatHighPrecision, formatInteger } from '@/utils/numberFormat';

// ---------- идентичность строк ----------
// временные id — только для getRowId внутри сессии; в payload не уходят
let tempId = 0;
export const nextTempId = (): number => --tempId;

// ---------- строки ----------
export type ContractItemRow = {
  id: number;                    // серверный или временный отрицательный; в payload не уходит
  nomenclatureId: number | null;
  indicatorId: number | null;
  indicatorValue: number | null;
  netWeight: number | null;
  price: number | null;
};

export type ScheduleRow = {
  id: number;
  shipmentDate: string | null;   // ISO YYYY-MM-DD
  netWeight: number | null;
  receiptDate: string | null;
};

export type ContractDocData = {
  id: number;                    // 0 — новый документ
  docNumber: string;
  docDate: string | null;
  supplierId: number | null;
  manufacturerId: number | null;
  statusId: number | null;
};

export const emptyContractDoc = (): ContractDocData => ({
  id: 0, docNumber: '', docDate: null,
  supplierId: null, manufacturerId: null, statusId: null,
});

export const emptyItemRow = (): ContractItemRow => ({
  id: nextTempId(),
  nomenclatureId: null,
  indicatorId: null,
  indicatorValue: null,
  netWeight: null,
  price: null,
});

export const emptyScheduleRow = (): ScheduleRow => ({
  id: nextTempId(),
  shipmentDate: null,
  netWeight: null,
  receiptDate: null,
});

// ---------- правило заполненности (единственное) ----------
// строка валидна, только когда заданы все три реквизита
export const isScheduleRowFilled = (r: ScheduleRow): boolean =>
  r.shipmentDate !== null && r.netWeight !== null && r.receiptDate !== null;

// Enter/кнопка добавляют строку, только если ВСЕ существующие строки полны
export const canAppendScheduleRow = (rows: ScheduleRow[]): boolean =>
  rows.every(isScheduleRowFilled);

// ---------- сортировка-инвариант ----------
// календарный план: по дате отгрузки, null-даты — всегда в хвосте
export const sortScheduleRows = (rows: ScheduleRow[]): ScheduleRow[] =>
  [...rows].sort((a, b) => {
    if (!a.shipmentDate && !b.shipmentDate) return a.id - b.id;
    if (!a.shipmentDate) return 1;
    if (!b.shipmentDate) return -1;
    return a.shipmentDate < b.shipmentDate ? -1 : a.shipmentDate > b.shipmentDate ? 1 : 0;
  });

// ---------- даты ----------
const pad = (n: number): string => String(n).padStart(2, '0');
export const addIsoDays = (iso: string, days: number): string => {
  const d = parseIsoDate(iso); // без сдвига таймзоны
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// ---------- мастер заполнения ----------
export type ScheduleFillPayload = {
  totalKg: number;         // остаток к распределению
  portionKg: number;       // вес порции
  intervalDays: number;    // периодичность, дней
  firstShipmentDate: string; // первая отгрузка, ISO
  deliveryDays: number;    // доставка, дней: receipt = shipment + N
};

export const MAX_FILL_ROWS = 500;

export const estimateFillRowCount = (p: ScheduleFillPayload): number => {
  if (p.portionKg <= 0 || p.totalKg <= 0 || p.intervalDays <= 0) return 0;
  return Math.ceil(p.totalKg / p.portionKg);
};

// чистая функция: превью и «Применить» считают одним кодом
// хвост < порции — отдельной последней строкой («последняя порция меньше»)
export const buildScheduleFillRows = (p: ScheduleFillPayload): ScheduleRow[] => {
  const full = Math.floor(p.totalKg / p.portionKg);
  const tail = +(p.totalKg - full * p.portionKg).toFixed(3);
  const portions: number[] =
    tail > 0 ? [...Array(full).fill(p.portionKg), tail] : Array<number>(full).fill(p.portionKg);

  let id = nextTempId();
  return portions.map((w, i) => {
    const shipment = addIsoDays(p.firstShipmentDate, i * p.intervalDays);
    return {
      id: id++,
      shipmentDate: shipment,                          // camelCase, как в типе
      netWeight: w,
      receiptDate: addIsoDays(shipment, p.deliveryDays),
    };
  });
};

// ---------- итоги: считает документ, DocGrid только рисует ----------
export const computeItemTotals = (rows: ContractItemRow[]) => ({
  netWeight: rows.reduce((s, r) => s + (r.netWeight ?? 0), 0),
  amount: rows.reduce((s, r) => s + (r.netWeight ?? 0) * (r.price ?? 0), 0),
});

// итог pinned-строки = живой план: только строки с датой отгрузки >= сегодня
export const computeScheduleTotals = (rows: ScheduleRow[]) => {
  const today = startOfToday().getTime();
  let netWeight = 0;
  for (const r of rows) {
    if (!r.shipmentDate) continue;                       // null-даты в план не попадают
    if (parseIsoDate(r.shipmentDate).getTime() < today) continue;
    const w = Number(r.netWeight ?? 0);
    if (!Number.isNaN(w)) netWeight += w;
  }
  return { netWeight };
};


// NaN-защита итогов — на стороне рендера, как в документе приёмки
const safeWeight = (v: number | null): string =>
  v === null || Number.isNaN(v) ? '' : formatTwoDecimal(v);

export const makeItemColumns = (opts: {
  nomenclature: () => frontend.IMetaOption[];
  indicators: () => frontend.IIndicator[];   // один список: и для отображения, и для деталей
  editable: boolean;
}): DocColDef<ContractItemRow>[] => [
{
    field: 'nomenclatureId',
    headerName: 'Номенклатура',
    flex: 3,
    minWidth: 380,
    editable: opts.editable,
    cellEditor: 'SelectEditor',
    cellEditorPopup: true,                    // как в приёмке
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: opts.nomenclature() }),   // функция, не объект
    valueFormatter: (p) =>
      p.node?.rowPinned
        ? String(p.value ?? '')
        : opts.nomenclature().find((o) => o.id === p.value)?.name ?? '',
  },
  {
    field: 'indicatorId',
    headerName: 'Показатель',
    flex: 1,
    minWidth: 120,
    editable: opts.editable,
    cellEditor: 'SelectEditor',
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({
      options: opts.indicators().map((i) => ({ id: i.id, name: i.code })),
    }),
    valueFormatter: (p) =>
      p.node?.rowPinned
        ? String(p.value ?? '')
        : opts.indicators().find((o) => o.id === p.value)?.code ?? '',
  },
  {
    field: 'indicatorValue',
    headerName: 'Значение',
    type: 'rightAligned',
    headerClass: 'ag-right-aligned-header',
    width: 140,
    editable: opts.editable,
    cellEditor: 'agNumberCellEditor',
    cellEditorParams: (p) => {
      const ind = opts.indicators().find((i) => i.id === p.data?.indicatorId);
      return {
        precision: ind?.value_precision ?? 2,
        step: 10 ** -(ind?.value_precision ?? 2),
        min: ind?.min_value,
        max: ind?.max_value,
      };
    },
    valueFormatter: (p) => {
      if (p.value == null) return '';
      const ind = opts.indicators().find((i) => i.id === p.data?.indicatorId);
      const unit = ind?.measurement_unit ?? '';
      return `${formatTwoDecimal(Number(p.value))}${unit ? ' ' + unit : ''}`;
    },
  },
  // netWeight, price, amount — без изменений от прошлой версии
  {
    field: 'netWeight',
    headerName: 'Количество, кг',
    type: 'rightAligned',
    headerClass: 'ag-right-aligned-header',
    width: 140,
    editable: opts.editable,
    cellEditor: 'agNumberCellEditor',
    cellEditorParams: { precision: 0, step: 1, min: 0 },
    valueFormatter: (p) => (p.value == null ? '' : formatTwoDecimal(Number(p.value))),
  },
  {
    field: 'price',
    headerName: 'Цена, ₽/кг',
    type: 'rightAligned',
    headerClass: 'ag-right-aligned-header',
    width: 130,
    editable: opts.editable,
    cellEditor: 'agNumberCellEditor',
    cellEditorParams: { precision: 2, step: 0.01, min: 0 },
    valueFormatter: (p) => (p.value == null ? '' : formatTwoDecimal(Number(p.value))),
  },
  {
    colId: 'amount',
    field: 'amount',
    headerName: 'Стоимость, ₽',
    type: 'rightAligned',
    headerClass: 'ag-right-aligned-header',
    width: 140,
    editable: false,
    valueGetter: (p) => p.node?.rowPinned
      ? (p.data?.amount ?? '')
      : (p.data ? (p.data.netWeight ?? 0) * (p.data.price ?? 0) : null),
    valueFormatter: (p) => (p.value == null || p.value === '' ? '' : formatTwoDecimal(Number(p.value))),
  },
];

// ---------- колонки: график ----------
export const scheduleColumns: DocColDef<ScheduleRow>[] = [
  {
    field: 'shipmentDate',
    headerName: 'Дата отгрузки',
    width: 150,
    cellEditor: DateEditor,
    cellClassRules: {
      'cell-overdue': (p) => {
        const iso = p.data?.shipmentDate;
        return Boolean(iso) && parseIsoDate(iso as string).getTime() < startOfToday().getTime();
      },
    },
    valueFormatter: (p) =>
    p.node?.rowPinned
        ? String(p.value ?? '')
        : (p.value ? formatDateShort(p.value as string) : ''),
    fillMode: (ctx) =>
      ctx.sourceValue ? addIsoDays(ctx.sourceValue as string, ctx.offset) : null,
  },
  {
    field: 'netWeight',
    headerName: 'Вес, кг',
    type: 'rightAligned',
    headerClass: 'ag-right-aligned-header',
    width: 130,
    cellEditor: 'agNumberCellEditor',
    cellEditorParams: { precision: 2, step: 0.01 },
    valueFormatter: (p) => safeWeight(p.value as number | null),
    fillMode: 'copy',
  },
  {
    field: 'receiptDate',
    headerName: 'Дата приёмки',
    width: 150,
    cellEditor: DateEditor,
    valueFormatter: (p) =>
    p.node?.rowPinned
        ? String(p.value ?? '')
        : (p.value ? formatDateShort(p.value as string) : ''),
    // приёмка следует за отгрузкой: при протягивании сдвигается вместе с ней
    fillMode: (ctx) =>
      ctx.sourceValue ? addIsoDays(ctx.sourceValue as string, ctx.offset) : null,
  },
];

/** сдвиг всех поставок с даты fromDate включительно на days дней;
 *  receiptDate едет вместе с shipmentDate, null остаётся null */
export const shiftScheduleRows = (rows: ScheduleRow[], fromDate: string, days: number): ScheduleRow[] =>
  rows.map((r) => {
    if (!r.shipmentDate || r.shipmentDate < fromDate) return r;
    return {
      ...r,
      shipmentDate: addIsoDays(r.shipmentDate, days),
      receiptDate: r.receiptDate ? addIsoDays(r.receiptDate, days) : null,
    };
  });


// ---------- факт отгрузки ----------
export type ShipmentDocRow = {
  id: number;                      // серверный или временный отрицательный (только для getRowId)
  docNumber: string;
  shipmentDate: string | null;
  plannedReceiptDate: string | null;
  truckNumber: string | null;
  truckBrand: string | null;
  driver: string | null;
  arrivalDocId: number | null;     // NULL = в пути
  arrivalNumber: string | null;    // номер приходного документа (показ в списке)
  totalWeight: number;             // кэш суммы items для списка
};

export type ShipmentItemRow = {
  id: number;
  nomenclatureId: number | null;
  netWeight: number | null;
};

export const emptyShipmentRow = (): ShipmentDocRow => ({
  id: 0, docNumber: '', shipmentDate: null, plannedReceiptDate: null,
  truckNumber: null, truckBrand: null, driver: null,
  arrivalDocId: null, arrivalNumber: null, totalWeight: 0,
});

export const emptyShipmentItemRow = (): ShipmentItemRow => ({
  id: nextTempId(), nomenclatureId: null, netWeight: null,
});

export const isFilledShipmentItemRow = (r: ShipmentItemRow): boolean =>
  r.nomenclatureId !== null || (r.netWeight ?? 0) > 0;

// гейт Enter-автодобавления: поверх неполной позиции новую не даём
export const canAppendShipmentItemRow = (rows: ShipmentItemRow[]): boolean =>
  rows.every(r => r.nomenclatureId !== null && (r.netWeight ?? 0) > 0);

export const computeShipmentItemTotals = (rows: ShipmentItemRow[]) => {
  let netWeight = 0;
  for (const r of rows) {
    const w = Number(r.netWeight ?? 0);
    if (!Number.isNaN(w)) netWeight += w;
  }
  return { netWeight };
};

// список документов сортируем по дате отгрузки, null-даты в хвосте — как в графике
export const sortShipmentRows = (rows: ShipmentDocRow[]): ShipmentDocRow[] =>
  [...rows].sort((a, b) =>
    (a.shipmentDate ?? '9999-12-31').localeCompare(b.shipmentDate ?? '9999-12-31'));

// ---------- колонки списка документов (read-only грид, выбор кликом) ----------
export const makeShipmentColumns = (): DocColDef<ShipmentDocRow>[] => [
  { field: 'docNumber', headerName: 'Номер', flex: 2, minWidth: 120, editable: false },
  { field: 'shipmentDate', headerName: 'Отгрузка', width: 110, type: 'dateColumn', editable: false },
  { field: 'plannedReceiptDate', headerName: 'План. приход', width: 120, type: 'dateColumn', editable: false },
  {
    field: 'totalWeight', headerName: 'Вес, кг', width: 110, editable: false,
    valueFormatter: (p) => (p.value == null ? '—' : formatTwoDecimal(Number(p.value))),
  },
  {
    headerName: 'Статус', width: 110, editable: false,
    valueGetter: (p) => (p.data?.arrivalDocId ? 'Поступило' : 'В пути'),
    cellClassRules: {
      'pill-received': (p) => Boolean(p.data?.arrivalDocId),
      'pill-transit': (p) => !p.data?.arrivalDocId,
    },
  },
  { field: 'arrivalNumber', headerName: 'Приход', flex: 1, minWidth: 110, editable: false },
];


// ---------- колонки табличной части (редактируемый грид) ----------
export const makeShipmentItemColumns = (opts: {
  nomenclature: () => frontend.IMetaOption[];   // тот же тип, что и в карточке
  editable: boolean;
}): DocColDef<ShipmentItemRow>[] => [
  {
    field: 'nomenclatureId',
    headerName: 'Номенклатура',
    flex: 3,
    minWidth: 380,
    editable: opts.editable,
    cellEditor: 'SelectEditor',                  // строковый ключ — легаси-паттерн
    cellEditorPopup: true,
    cellEditorPopupPosition: 'under',
    cellEditorParams: () => ({ options: opts.nomenclature() }),   // функция, не объект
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
