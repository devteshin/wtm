// src/documents/receipt/receipt.mapping.ts
import { DOC_TYPE_PRODUCTION, DOC_TYPE_SUPPLIER, emptyRow, type ReceiptDocData, type ReceiptRow } from './receipt.config';
import { type MetaKey } from '@/storeReceiptMeta';



export function docToState(doc: frontend.IReceiptDoc): {
  header: ReceiptDocData;
  rows: ReceiptRow[];
} {

  // нормализация: doc_type из API может прийти строкой
  const docType = Number(doc.doc_type) === DOC_TYPE_PRODUCTION
    ? DOC_TYPE_PRODUCTION
    : DOC_TYPE_SUPPLIER;
 
  const header: ReceiptDocData = {
    id: doc.id,                 // маркер «существующий документ» для следующего сохранения
    docType,
    docNum: doc.doc_number,
    docDate: doc.doc_date.slice(0, 10),
    supplierId: doc.supplier_id || null,
    supplierWhId: doc.stock_from || null,
    vehicle: doc.car_number,
    brand: doc.car_brand,
    driver: doc.car_driver,
    operationId: doc.operation_id || null,
    warehouseId: doc.stock || null,
  };

  const rows = doc.doc_items.map((item) => {
    const row = emptyRow();
    row.material = item.material_id ? Number(item.material_id) : null;
    row.materialKind = item.shape_ids ?? null;
    row.materialGroup = item.material_group_id ?? null;
    row.tareNum = item.tare_id || null;
    row.tareMark = item.tare_mark || null;
    row.gross = item.gross_weight ?? null;
    row.net = item.net_weight ?? null;
    row.tareKind = item.tare_type_id || null;
    row.nextOperationFlag = Number(item.next_operation_flag) === 0;
    return row;
  });

  return { header, rows };
}

/** Строка с хотя бы одним заполненным реквизитом. Валидация заменит этот фильтр. */
export const isFilledRow = (r: ReceiptRow): boolean =>
  (r.tareNum ?? 0) !== 0 ||
  (r.gross ?? 0) !== 0 ||
  (r.net ?? 0) !== 0 ||
  r.material !== null ||
  r.materialGroup !== null ||
  r.tareKind !== null ||
  (r.materialKind?.length ?? 0) > 0;

/** Зеркально docToState: состояние → payload для POST /receipt/save.
    Граница данных: 0 = «не задано» на бэкенде. Числовые обязательные поля строк
    на этом этапе ?? 0 — до валидации, идентификаторы/тексты — null как есть. */
export function stateToPayload(
  header: ReceiptDocData, 
  rows: ReceiptRow[],
  nameOf: (key: MetaKey, id: number) => string,
): frontend.IReceiptSavePayload {
  const payloadRows: frontend.IReceiptRowSave[] = rows.filter(isFilledRow).map((r) => ({
    tare_id: r.tareNum ?? 0,                    // обязательное число (валидация — след. итерация)
    gross_weight: r.gross ?? 0,
    net_weight: r.net ?? 0,
    material_id: r.material ?? null,
    material_group_id: r.materialGroup ?? null,
    material_group: r.materialGroup !== null
      ? (nameOf('materialGroups', r.materialGroup) || null)   
      : null,
    tare_type_id: r.tareKind ?? null,
    tare_type: r.tareKind !== null
      ? (nameOf('tareKinds', r.tareKind) || null)   
      : null,
    tare_mark: r.tareMark ?? null,
    shape_ids: r.materialKind?.length ? r.materialKind : null,
    shape: r.materialKind?.length
      ? r.materialKind.map((id) => nameOf('materialKinds', id)).filter(Boolean).join(', ') || null
      : null,    
    next_operation_flag: r.nextOperationFlag ? 0 : null,
  }));

  return {
    doc_id: header.id,                          // undefined → бэкенд знает: новый документ
    doc_type: header.docType,
    doc_number: header.docNum.trim(),
    doc_date: header.docDate,
    supplier_id: header.supplierId ?? 0,        // триада: ровно один реальный, остальные 0
    stock_from: header.supplierWhId ?? 0,
    operation_id: header.operationId ?? 0,
    stock: header.warehouseId ?? 0,
    car_number: header.vehicle ?? null,
    car_brand: header.brand ?? null,
    car_driver: header.driver ?? null,
    rows: payloadRows,
  };
}
