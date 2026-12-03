import { emptyRow, type ReceiptDocData, type ReceiptRow } from './receipt.config';

export function docToState(doc: frontend.IReceiptDoc): {
  header: ReceiptDocData;
  rows: ReceiptRow[];
} {
  const header: ReceiptDocData = {
    docNum: doc.doc_number,
    docDate: doc.doc_date.slice(0, 10),
    supplierId: doc.supplier_id || null,
    supplierWhId: doc.stock_from || null,
    materialId: null, // умолчание для новых строк, из бэкенда не приходит
    vehicle: doc.car_number,
    brand: doc.car_brand,
    driver: doc.car_driver,
    operationId: doc.operation_id || null,
    warehouseId: doc.stock || null,
  };

  const rows = doc.doc_items.map((item) => {
    const row = emptyRow();
    row.material =  item.material_id ? Number(item.material_id) : null;
    row.materialKind = item.shape_ids ?? null;
    row.materialGroup = item.material_group_id ?? null;
    row.tareNum = item.tare_id || null;
    row.tareMark = item.tare_mark || null;
    row.gross = item.gross_weight ?? null;
    row.net = item.net_weight ?? null;
    row.tareKind = item.tare_type_id || null;
    row.nextOperationFlag = item.next_operation_flag ?? null;
    return row;
  });

  return { header, rows };
}
