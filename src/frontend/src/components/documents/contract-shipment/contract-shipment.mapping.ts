// src/documents/receipt-contract/contract-shipment/contract-shipment.mapping.ts
// Граница данных: 0 = «реквизит не задан» на бэкенде → null в состоянии (вход),
// зеркально при сборке payload. Временные (отрицательные) id строк в payload не уходят.
import {
  type ContractShipmentDocRow,
  type ContractShipmentItemRow,
} from './contract-shipment.config';

// IContractShipmentDoc / IContractShipmentItem — переименованные
// IReceiptShipmentDoc / IReceiptShipmentItem (см. src/types);
// arrival_doc_number требует добавления в интерфейс и в запрос бэкенда (JOIN к приходу).
export function contractShipmentDocToState(
  doc: frontend.IContractShipmentDoc,
): ContractShipmentDocRow {
  return {
    id: doc.id,
    docNumber: doc.doc_number ?? '',
    shipmentDate: doc.shipment_date ? doc.shipment_date.slice(0, 10) : null,
    plannedReceiptDate: doc.planned_receipt_date ? doc.planned_receipt_date.slice(0, 10) : null,
    truckNumber: doc.truck_number ?? null,
    truckBrand: doc.truck_brand ?? null,
    driver: doc.driver ?? null,
    arrivalDocId: doc.arrival_doc_id || null,   // 0 = не задано на бэкенде
    arrivalNumber: doc.arrival_doc_number ?? null,
    totalWeight: doc.total_weight ?? null,
  };
}

// поэлементный трансформер; сортировка позиций — списковая операция,
// выполняется при сборке карты позиций (initFromProps), не здесь
export function contractShipmentItemToState(
  item: frontend.IContractShipmentItem,
): ContractShipmentItemRow {
  return {
    id: item.id,
    nomenclatureId: item.contract_nomenclature_id || null,
    netWeight: item.net_weight ?? null,
  };
}

// ---------- payload: состояние → POST /receipt-contract/shipment/save ----------
// Вызывается после валидации: все items заполнены (номенклатура + вес > 0),
// номер документа задан. Приводить к нужному типу безопасно именно поэтому.
export function contractShipmentStateToPayload(
  header: ContractShipmentDocRow,
  items: ContractShipmentItemRow[],
  contractDocId: number,
): frontend.IContractShipmentSavePayload {
  return {
    contract_doc_id: contractDocId,
    doc_id: header.id > 0 ? header.id : 0,   // временный отрицательный id наружу не уходит
    doc_number: header.docNumber.trim(),
    shipment_date: header.shipmentDate,
    planned_receipt_date: header.plannedReceiptDate,
    truck_number: header.truckNumber,
    truck_brand: header.truckBrand,
    driver: header.driver,
    items: items.map((r) => ({
      contract_nomenclature_id: r.nomenclatureId as number,
      net_weight: r.netWeight as number,
    })),
  };
}

// ---------- dirty-снимок ----------
// сериализуем состояние целиком (id в этот момент стабильны);
// вызывается в компоненте документа при загрузке и после каждого сохранения
export const serializeContractShipmentState = (
  header: ContractShipmentDocRow | null,
  items: ContractShipmentItemRow[],
): string =>
  JSON.stringify({
    header: header ?? null,
    items,
  });
