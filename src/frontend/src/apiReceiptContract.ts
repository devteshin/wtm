// src/apiReceiptContract.ts — мок на этапе интерфейса

const delay = (ms = 250): Promise<void> => new Promise(r => setTimeout(r, ms));

const meta: frontend.IReceiptContratMeta = {
  material_list: [
    { id: 1, name: 'Пшеница продовольственная' },
    { id: 2, name: 'Ячмень фуражный' },
    { id: 3, name: 'Рожь продовольственная' },
  ],
  indicator_set_list: [
    { id: 1, code: 'Влажность', measurement_unit: '%', min_value: 0, max_value: 30, value_precision: 2, order_num: 1 },
    { id: 2, code: 'Белок', measurement_unit: '%', min_value: 0, max_value: 30, value_precision: 2, order_num: 2 },
    { id: 3, code: 'Сорность', measurement_unit: '%', min_value: 0, max_value: 10, value_precision: 2, order_num: 3 },
  ],
  supplier_list: [
    { id: 1, name: 'ООО «Волжский Агрокомплекс»' },
    { id: 2, name: 'АО «Степные Зерна»' },
  ],
  manufacturer_list: [
    { id: 1, name: 'ООО «Мельница Поволжья»' },
    { id: 2, name: 'ЗАО «Хлебозавод №3»' },
  ],
  contract_status_list: [
    { id: 1, name: 'Черновик' },
    { id: 2, name: 'Согласован' },
    { id: 3, name: 'В работе' },
    { id: 4, name: 'Исполнен' },
  ],
};

const docs: frontend.IReceiptContractDoc[] = [
  {
    id: 1, doc_number: '45-К/2026', doc_date: '2026-11-20',
    supplier_id: 1, manufacturer_id: 1, status_id: 3,
    doc_items: [
      { material_id: 1, indicator_id: 1, indicator_value: 13.5, net_weight: 26000, price: 14.2 },
      { material_id: 1, indicator_id: 2, indicator_value: 12.1, net_weight: 26000, price: 14.2 },
    ],
    schedule: [
      { shipment_date: '2026-12-10', net_weight: 12000, receipt_date: '2026-12-13' },
      { shipment_date: '2026-12-14', net_weight: 14000, receipt_date: '2026-12-15' },
    ],
  },
  {
    id: 2, doc_number: '47-К/2026', doc_date: '2026-11-25',
    supplier_id: 2, manufacturer_id: 2, status_id: 2,
    doc_items: [
      { material_id: 2, indicator_id: 3, indicator_value: 2.0, net_weight: 18400, price: 11.8 },
    ],
    schedule: [
      { shipment_date: '2026-12-20', net_weight: 18400, receipt_date: '2026-12-22' },
    ],
  },
];

export async function fetchReceiptContractMeta(): Promise<frontend.IReceiptContratMeta> {
  await delay();
  return meta;
}

export async function fetchReceiptContractDocs(): Promise<frontend.IReceiptContractDocs> {
  await delay();
  return { docs };
}

export async function fetchReceiptContractDoc(doc_id: number): Promise<frontend.IReceiptContractDoc> {
  await delay();
  const doc = docs.find(d => d.id === doc_id);
  if (!doc) throw new Error(`Контракт #${doc_id} не найден`);
  return doc;
}

// этап 3: заменить на PUT/POST — сигнатура та же
export async function saveReceiptContractDoc(doc: frontend.IReceiptContractDoc): Promise<frontend.IReceiptContractDoc> {
  await delay(400);
  const idx = docs.findIndex(d => d.id === doc.id);
  if (idx >= 0) {
    docs[idx] = doc;
  } else {
    doc.id = Math.max(0, ...docs.map(d => d.id)) + 1; // новый контракт получает id
    docs.push(doc);
  }
  return doc;
}
