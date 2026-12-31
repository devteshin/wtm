// src/components/documents/issue/issue.mapping.ts
import {
  DOC_TYPE_ISSUE_PRODUCTION, DOC_TYPE_ISSUE_SHIPMENT,
  emptyRow,
  type IssueDocData, type IssueDocType, type IssueRow,
} from './issue.config';

export function docToState(doc: frontend.IIssueDoc): {
  header: IssueDocData;
  rows: IssueRow[];
} {
  // нормализация: doc_type из API может прийти строкой
  const docType = Number(doc.doc_type) === DOC_TYPE_ISSUE_PRODUCTION
    ? DOC_TYPE_ISSUE_PRODUCTION
    : DOC_TYPE_ISSUE_SHIPMENT;

  const header: IssueDocData = {
    id: doc.id,                   // маркер «существующий документ» для следующего сохранения
    docType,
    docNum: doc.doc_number ?? '',
    docDate: (doc.doc_date ?? '').slice(0, 10),
    customerId: doc.customer_id || null,
    stockId: doc.stock || null,
    stockToId: doc.stock_to || null,
    operationId: doc.operation_id || null,
    carNumber: doc.car_number ?? '',
    carBrand: doc.car_brand ?? '',
    carDriver: doc.car_driver ?? '',
  };

  const rows = (doc.doc_items ?? []).map((item) => {
    const row = emptyRow();

    row.material = item.material_id == null
      ? null
      : Number(item.material_id);
    row.materialName = item.material_name ?? null;
    row.tare = item.tare_id == null ? null : Number(item.tare_id);

    row.qty = docType === DOC_TYPE_ISSUE_PRODUCTION && Number(item.qty) === 1
      ? 1
      : null;

    row.gross = item.gross_weight == null
      ? null
      : Number(item.gross_weight);
    row.net = item.net_weight == null
      ? null
      : Number(item.net_weight);

    row.tareMark = item.tare_mark ?? null;
    row.materialMarkGroup = item.material_mark_group ?? null;
    row.tareKindName = item.tare_type ?? null;


    row.tareWeight = item.tare_weight == null
      ? null
      : Number(item.tare_weight);

    row.grossRemain =
      docType === DOC_TYPE_ISSUE_PRODUCTION &&
      item.gross_remain != null
        ? Number(item.gross_remain)
        : null;

    /*
    * Частичная строка с сохранённым остатком — новый формат,
    * оба факта доступны для редактирования.
    *
    * Частичная строка с NULL — старый формат:
    * остаток заблокирован, меняется только нетто.
    *
    * Полная строка: остаток не редактируется, пока пользователь
    * не изменит нетто и не переведёт её в частичное списание.
    */
    row.grossRemainEditable =
      docType === DOC_TYPE_ISSUE_PRODUCTION &&
      row.qty === null &&
      row.grossRemain !== null;


    return row;


  });

  return { header, rows };
}

/** Строка с хотя бы одним заполненным реквизитом. Валидация заменит этот фильтр. */
export const isFilledRow = (r: IssueRow): boolean =>
  (r.tare ?? 0) !== 0 ||
  (r.qty ?? 0) !== 0 ||
  (r.gross ?? 0) !== 0 ||
  (r.net ?? 0) !== 0 ||
  r.material !== null;

/** Зеркально docToState: состояние → payload для POST /issue/save.
    Граница данных: 0 = «не задано» на бэкенде, обязательные числа строк ?? 0 —
    до валидации. Имена справочников в payload не нужны: процедуры хранят только id. */
export function stateToPayload(
  header: IssueDocData,
  rows: IssueRow[],
): frontend.IIssueSavePayload {
  const isProduction = header.docType === DOC_TYPE_ISSUE_PRODUCTION;

  const payloadRows: frontend.IIssueRowSave[] = rows.map((row) => ({
    material_id: row.material,
    tare_id: row.tare ?? 0,
    qty: row.qty === 1 ? 1 : 0,
    gross_weight: row.gross ?? 0,
    net_weight: row.net ?? 0,

    gross_remain: !isProduction
      ? null
      : row.qty === 1
        ? 0                    // новый формат полного списания
        : row.grossRemain,     // число либо NULL у legacy-строки
  }));

  return {
    doc_id: header.id ?? 0,                          
    doc_type: header.docType,
    doc_number: header.docNum.trim(),
    doc_date: header.docDate,
    stock: header.stockId ?? 0,
    operation_id: header.docType === DOC_TYPE_ISSUE_PRODUCTION ? header.operationId ?? 0 : 0,
    customer_id: header.docType === DOC_TYPE_ISSUE_SHIPMENT ? header.customerId ?? 0 : 0,
    stock_to: header.docType === DOC_TYPE_ISSUE_SHIPMENT ? header.stockToId ?? 0 : 0,
    car_number: header.carNumber.trim() || null,
    car_brand: header.carBrand.trim() || null,
    car_driver: header.carDriver.trim() || null,
    rows: payloadRows,
  };
}
