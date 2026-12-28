import type { IssueDocData, IssueRow } from './issue.config';
import { DOC_TYPE_ISSUE_PRODUCTION, DOC_TYPE_ISSUE_SHIPMENT, type IssueDocType } from './issue.config';

// тот же источник локальных id, что и emptyRow: id сквозной,
// чтобы loaded-строки не пересекались со строками, добавленными мастером подбора
let rowSeq = 0;

export function docToState(d: frontend.IIssueDoc): { header: IssueDocData; rows: IssueRow[] } {
  return {
    header: {
      id: d.id,
      docType: d.doc_type as IssueDocType,
      docNum: d.doc_number ?? '',
      docDate: d.doc_date ?? '',
      operationId: d.operation_id ?? null,
      stockId: d.stock ?? null,
      customerId: d.customer_id ?? null,
      stockToId: d.stock_to ?? null,
      carNumber: d.car_number ?? '',
      carBrand: d.car_brand ?? '',
      carDriver: d.car_driver ?? '',
    },
    rows: (d.doc_items ?? []).map((r) => ({
      id: ++rowSeq,
      material: r.material_id,
      tare: r.tare_id,
      qty: r.qty ?? null,
      gross: r.gross_weight ?? null,
      net: r.net_weight ?? null,
      materialName: r.material_name ?? '',
      tareMark: r.tare_mark ?? '',
      materialMarkGroup: r.material_mark_group ?? '',
    })),
  };
}

export function stateToPayload(
  header: IssueDocData,
  rows: IssueRow[],
): frontend.IIssueSavePayload {
  return {
    doc_id: header.id ?? undefined,
    doc_type: header.docType,
    doc_number: header.docNum.trim(),
    doc_date: header.docDate,
    stock: header.stockId,
    operation_id: header.docType === DOC_TYPE_ISSUE_PRODUCTION ? header.operationId : null,
    customer_id: header.docType === DOC_TYPE_ISSUE_SHIPMENT ? header.customerId : null,
    stock_to: header.docType === DOC_TYPE_ISSUE_SHIPMENT ? header.stockToId : null,
    car_number: header.carNumber.trim() || null,
    car_brand: header.carBrand.trim() || null,
    car_driver: header.carDriver.trim() || null,
    rows: rows.map((r) => ({
      material_id: r.material,
      tare_id: r.tare,
      qty: r.qty,
      gross_weight: r.gross,
      net_weight: r.net,
    })),
  };
}
