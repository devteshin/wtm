// src/documents/receipt-contract/receipt-contract.mapping.ts
import {
  emptyItemRow, emptyScheduleRow,
  isScheduleRowFilled, sortScheduleRows,
  ShipmentDocRow, ShipmentItemRow, isFilledShipmentItemRow,
  type ContractDocData, type ContractItemRow, type ScheduleRow,
} from './contract.config';


export function docToState(doc: frontend.IReceiptContractDoc): {
  header: ContractDocData;
  items: ContractItemRow[];
  schedule: ScheduleRow[];
} {
  const header: ContractDocData = {
    id: doc.id,                                  // маркер «существующий документ»
    docNumber: doc.doc_number,
    docDate: doc.doc_date.slice(0, 10),          // в ответе бэкенда doc_date: string — всегда есть
    supplierId: doc.supplier_id || null,         // 0 = «не задано» на бэкенде
    manufacturerId: doc.manufacturer_id || null,
    statusId: doc.status_id || null,
  };

  const items = (doc.doc_items ?? []).map((item) => {
    const row = emptyItemRow();
    row.id = item.id ?? row.id;                  // серверный id; не отдал — временный остаётся
    row.nomenclatureId = item.contract_nomenclature_id || null;
    row.indicatorId = item.indicator_id || null;
    row.indicatorValue = item.indicator_value ?? null;
    row.netWeight = item.net_weight ?? null;
    row.price = item.price ?? null;
    return row;
  });

  // инвариант домена: график отсортирован по дате отгрузки, null-даты — в хвосте
  const schedule = sortScheduleRows(
    (doc.schedule ?? []).map((s) => {
      const row = emptyScheduleRow();
      row.id = s.id ?? row.id;
      row.shipmentDate = s.shipment_date || null; // ISO или null, "" не пропускаем
      row.netWeight = s.net_weight ?? null;
      row.receiptDate = s.receipt_date || null;
      return row;
    }),
  );

  return { header, items, schedule };
}

/** Строка с хотя бы одним заполненным реквизитом (кроме id). Валидация заменит этот фильтр. */
export const isFilledItemRow = (r: ContractItemRow): boolean =>
  r.nomenclatureId !== null ||
  r.indicatorId !== null ||
  r.indicatorValue !== null ||
  r.netWeight !== null ||
  r.price !== null;

/** Неполная строка графика: частично заполнена — блокирует сохранение (validateDoc). */
export const hasIncompleteSchedule = (schedule: ScheduleRow[]): boolean =>
  schedule.some((r) =>
    !isScheduleRowFilled(r) &&
    (r.shipmentDate !== null || r.netWeight !== null || r.receiptDate !== null),
  );

/** Зеркально docToState: состояние → payload для POST/PUT /receipt-contracts.
    Граница данных: 0 = «не задано» на бэкенде, null → 0 на выходе; даты — null или ISO.
    id строк НЕ сериализуются: бэкенд делает полную замену (delete + insert), Вариант А. */
export function stateToPayload(
  header: ContractDocData,
  items: ContractItemRow[],
  schedule: ScheduleRow[],
): frontend.IReceiptContractSavePayload {
  return {
    id: header.id,                              // 0 → бэкенд знает: новый документ
    doc_number: header.docNumber.trim(),
    doc_date: header.docDate ?? null,           // validateDoc требует дату — null сюда не доходит
    supplier_id: header.supplierId ?? 0,
    manufacturer_id: header.manufacturerId ?? 0,
    status_id: header.statusId ?? 0,

    doc_items: items.filter(isFilledItemRow).map((r) => ({
      contract_nomenclature_id: r.nomenclatureId ?? 0,
      indicator_id: r.indicatorId ?? 0,
      indicator_value: r.indicatorValue ?? 0,
      net_weight: r.netWeight ?? 0,
      price: r.price ?? 0,
    })),

    schedule: schedule.filter(isScheduleRowFilled).map((r) => ({
      shipment_date: r.shipmentDate,            // null остаётся null — "" не слать
      net_weight: r.netWeight ?? 0,
      receipt_date: r.receiptDate,
    })),
  };
}

/** Dirty-снимок без id строк (rowKey) — согласовано в конспекте §5.
    Снимок = JSON(stateToPayload): снимок и payload строятся одним кодом и не могут разойтись.
    Пустые строки в снимок не попадают: добавленная пустая строка не делает форму «грязной». */
export function serializeContractState(
  header: ContractDocData,
  items: ContractItemRow[],
  schedule: ScheduleRow[],
): string {
  return JSON.stringify(stateToPayload(header, items, schedule));
}


export const shipmentDocToState = (d: frontend.IReceiptShipmentDoc): ShipmentDocRow => ({
  id: d.id,
  docNumber: d.doc_number ?? '',
  shipmentDate: d.shipment_date || null,
  plannedReceiptDate: d.planned_receipt_date || null,
  truckNumber: d.truck_number || null,
  truckBrand: d.truck_brand || null,
  driver: d.driver || null,
  arrivalDocId: d.arrival_doc_id || null,
  arrivalNumber: d.arrival_doc_number || null,
  totalWeight: Number(d.total_weight ?? 0),
});

export const shipmentItemToState = (i: frontend.IReceiptShipmentItem): ShipmentItemRow => ({
  id: i.id,
  nomenclatureId: i.contract_nomenclature_id || null,
  netWeight: i.net_weight ?? null,
});

export const shipmentStateToPayload = (
  h: ShipmentDocRow,
  items: ShipmentItemRow[],
  contractDocId: number,
): frontend.IReceiptShipmentSavePayload => ({
  contract_doc_id: contractDocId,
  doc_id: h.id > 0 ? h.id : 0,               // 0 = новый документ
  doc_number: h.docNumber.trim(),
  shipment_date: h.shipmentDate || null,
  planned_receipt_date: h.plannedReceiptDate || null,
  truck_number: h.truckNumber || null,
  truck_brand: h.truckBrand || null,
  driver: h.driver || null,
  items: items.map(r => ({
    contract_nomenclature_id: r.nomenclatureId ?? 0,
    net_weight: r.netWeight ?? 0,
  })),
});

// dirty-снимок факт-документа: пустые добавленные строки снимок не портят
export const serializeShipmentState = (
  h: ShipmentDocRow | null,
  items: ShipmentItemRow[],
): string =>
  JSON.stringify({
    header: h ? { ...h } : null,
    items: items.filter(isFilledShipmentItemRow),
  });