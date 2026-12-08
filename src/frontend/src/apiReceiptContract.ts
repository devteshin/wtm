// src/apiReceiptContract.ts — мок на этапе интерфейса

const delay = (ms = 250): Promise<void> => new Promise(r => setTimeout(r, ms));

const meta: frontend.IReceiptContratMeta = {
  contract_nomenclature_list: [
    { id: 1, name: 'Пшеница продовольственная' },
    { id: 2, name: 'Ячмень фуражный' },
    { id: 3, name: 'Рожь продовольственная' },
  ],
  indicator_list: [
    { id: 1, code: 'Влажность', measurement_unit: '%', min_value: 0, max_value: 30, value_precision: 2 },
    { id: 2, code: 'Белок', measurement_unit: '%', min_value: 0, max_value: 30, value_precision: 2 },
    { id: 3, code: 'Сорность', measurement_unit: '%', min_value: 0, max_value: 10, value_precision: 2 },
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
      { contract_nomenclature_id: 1, indicator_id: 1, indicator_value: 13.5, net_weight: 26000, price: 14.2 },
      { contract_nomenclature_id: 1, indicator_id: 2, indicator_value: 12.1, net_weight: 26000, price: 14.2 },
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
      { contract_nomenclature_id: 2, indicator_id: 3, indicator_value: 2.0, net_weight: 18400, price: 11.8 },
    ],
    schedule: [
      { shipment_date: '2026-12-20', net_weight: 18400, receipt_date: '2026-12-22' },
    ],
  },
];

// на реальном API то же сделает бэкенд: сводные вместо doc_items/schedule

const todayIso = (): string => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
};

const briefOf = (doc: frontend.IReceiptContractDoc): frontend.IReceiptContractBrief => {
  const upcoming = doc.schedule
    .filter(i => i.shipment_date !== null && i.shipment_date >= todayIso())
    .sort((a, b) => (a.shipment_date ?? '').localeCompare(b.shipment_date ?? ''));
  return {
    id: doc.id,
    doc_number: doc.doc_number,
    doc_date: doc.doc_date,
    supplier_id: doc.supplier_id,
    manufacturer_id: doc.manufacturer_id,
    status_id: doc.status_id,
    items_count: doc.doc_items.length,
    total_amount: doc.doc_items.reduce((s, i) => s + i.net_weight * i.price, 0),
    schedule_count: doc.schedule.length,
    next_shipment_date: upcoming[0]?.shipment_date ?? null,
    next_receipt_date: upcoming[0]?.receipt_date ?? null,
  };
};

export async function fetchReceiptContractBriefs(): Promise<frontend.IReceiptContractBriefs> {
  await delay();
  return { briefs: docs.map(briefOf) };
}

export async function fetchReceiptContractSchedule(): Promise<frontend.IReceiptContractScheduleEntries> {
  await delay();
  return {
    entries: docs.flatMap(doc => doc.schedule.map(item => ({
      contract_id: doc.id,
      doc_number: doc.doc_number,
      supplier_id: doc.supplier_id,
      manufacturer_id: doc.manufacturer_id,
      status_id: doc.status_id,
      shipment_date: item.shipment_date,
      net_weight: item.net_weight,
      receipt_date: item.receipt_date,
    }))),
  };
}

export async function fetchReceiptContractMeta(): Promise<frontend.IReceiptContratMeta> {
  await delay();
  return meta;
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
