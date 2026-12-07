<template>
  <div class="portfolio" v-loading="loading">
    <!-- KPI: белая карточка, три колонки с вертикальными разделителями -->
    <div class="kpis">
      <div class="kpi">
        <span class="kpi-label">Контрактов</span>
        <span class="kpi-value">{{ formatCell(docs.length, 'count') }}</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Сумма портфеля</span>
        <span class="kpi-value">{{ portfolioAmountLabel }}</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">К отгрузке</span>
        <span class="kpi-value">{{ formatCell(shipmentCount, 'count') }}</span>
      </div>
    </div>

    <div class="portfolio-body">
      <!-- реестр: строки-кнопки, выделение темой -->
      <section class="registry card">
        <div class="registry-head">
          <span class="card-title">Реестр контрактов</span>
          <span v-if="docs.length" class="count-pill">{{ countLabel }}</span>
        </div>
        <div v-if="docs.length" class="registry-list">
          <button v-for="doc in docs" :key="doc.id" type="button" class="registry-row"
                  :class="{ selected: doc.id === selectedId }" @click="selectedId = doc.id">
            <span class="row-main">
              <span class="row-number">{{ doc.doc_number }}</span>
              <span class="row-parties">{{ partiesLabel(doc) }}</span>
            </span>
            <span class="row-amount">{{ formatCell(contractAmount(doc), 'money') }} ₽</span>
          </button>
        </div>
        <div v-else class="empty-text">Контракты не найдены</div>
      </section>

      <!-- детали выбранного -->
      <aside class="details card">
        <template v-if="selected">
          <div class="details-caption">Выбранный контракт</div>
          <div class="details-number">{{ selected.doc_number }}</div>
          <div class="details-parties">{{ partiesLabel(selected) }}</div>
          <div class="details-rows">
            <div class="detail-row">
              <span class="field-label">Статус</span>
              <span class="status-pill">{{ statusName(selected.status_id) }}</span>
            </div>
            <div class="detail-row">
              <span class="field-label">Сумма</span>
              <span class="detail-value">{{ formatCell(contractAmount(selected), 'money') }} ₽</span>
            </div>
            <div class="detail-row">
              <span class="field-label">Позиций</span>
              <span class="detail-value">{{ formatCell(selected.doc_items.length, 'count') }}</span>
            </div>
            <div class="detail-row">
              <span class="field-label">Отгрузок</span>
              <span class="detail-value">{{ formatCell(selected.schedule.length, 'count') }}</span>
            </div>
            <div class="detail-row">
              <span class="field-label">Ближайшая отгрузка</span>
              <span class="detail-value">{{ formatDateShort(nextShipment(selected)?.shipment_date ?? null) }}</span>
            </div>
            <div class="detail-row">
              <span class="field-label">Приход (партии)</span>
              <span class="detail-value">{{ formatDateShort(nextShipment(selected)?.receipt_date ?? null) }}</span>
            </div>

          </div>
          <el-button type="primary" class="open-btn" @click="emit('open', selected.id)">
            Открыть паспорт
          </el-button>
        </template>
        <div v-else class="empty-text">Выберите контракт в реестре</div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { formatTwoDecimal, formatInteger } from '@/utils/numberFormat';
import {
  fetchReceiptContractMeta,
  fetchReceiptContractDocs,
} from '@/apiReceiptContract';
import { parseIsoDate, startOfToday, formatDateShort } from '@/utils/dateFormat';

const emit = defineEmits<{ (e: 'open', docId: number): void }>();

// реестр форматтеров — те же функции, что в паспорте; локальных Intl нет
const formatters: Record<string, (v: unknown) => string> = {
  money: (v) => (v == null || v === '' ? '—' : formatTwoDecimal(Number(v))),
  count: (v) => (v == null || v === '' ? '—' : formatInteger(Number(v))),
};
const formatCell = (value: unknown, type: string): string =>
  formatters[type]?.(value) ?? String(value ?? '—');

const meta = ref<frontend.IReceiptContratMeta | null>(null);
const rawDocs = ref<frontend.IReceiptContractDocs | null>(null);
const docs = computed<frontend.IReceiptContractDoc[]>(() =>
  rawDocs.value?.docs ?? []);

const loading = ref(false);
const selectedId = ref(0);

// ---------- расчётные значения: стоимость строк в модели не хранится ----------
const contractAmount = (doc: frontend.IReceiptContractDoc): number =>
  doc.doc_items.reduce((s, i) => s + (i.net_weight ?? 0) * (i.price ?? 0), 0);

const totalAmount = computed(() => docs.value.reduce((s, d) => s + contractAmount(d), 0));
// в KPI суммы от миллиона — в млн ₽, как в демо
const portfolioAmountLabel = computed(() =>
  totalAmount.value >= 1_000_000
    ? `${formatTwoDecimal(totalAmount.value / 1_000_000)} млн ₽`
    : `${formatTwoDecimal(totalAmount.value)} ₽`);

// «К отгрузке» — контракты с отгрузкой сегодня или позже
const isShipmentUpcoming = (doc: frontend.IReceiptContractDoc): boolean =>
  doc.schedule.some(i =>
    i.shipment_date && parseIsoDate(i.shipment_date).getTime() >= startOfToday().getTime());
const shipmentCount = computed(() => docs.value.filter(isShipmentUpcoming).length);

// первая партия с отгрузкой сегодня или позже; прошедшие — не «ближайшие»
const nextShipment = (doc: frontend.IReceiptContractDoc): frontend.IReceiptContractScheduleItem | null =>
  doc.schedule
    .filter(i => i.shipment_date && parseIsoDate(i.shipment_date).getTime() >= startOfToday().getTime())
    .sort((a, b) => (a.shipment_date ?? '').localeCompare(b.shipment_date ?? ''))[0] ?? null;



// ---------- справочники: join имён на фронте ----------
const partyNames = (doc: frontend.IReceiptContractDoc): string => {
  const supplier = meta.value?.supplier_list.find(s => s.id === doc.supplier_id)?.name ?? '—';
  const manufacturer = meta.value?.manufacturer_list.find(m => m.id === doc.manufacturer_id)?.name ?? '—';
  return `${supplier} · ${manufacturer}`;
};
const statusName = (id: number | null): string =>
  meta.value?.contract_status_list.find(s => s.id === id)?.name ?? '—';
const partiesLabel = partyNames;

const countLabel = computed(() => {
  const n = docs.value.length;
  const mod10 = n % 10, mod100 = n % 100;
  const word = mod10 === 1 && mod100 !== 11 ? 'контракт'
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'контракта'
    : 'контрактов';
  return `${n} ${word}`;
});

const formatDate = (iso: string | null): string => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
};

// выбранный: по умолчанию первый; пропадает из списка — сброс на первый
const selected = computed(() => docs.value.find(d => d.id === selectedId.value) ?? null);
watch(docs, (list) => {
  if (!list.some(d => d.id === selectedId.value)) selectedId.value = list[0]?.id ?? 0;
}, { immediate: true });

// ---------- загрузка ----------
const load = async (): Promise<void> => {
  loading.value = true;
  try {
    const [raw, m] = await Promise.all([fetchReceiptContractDocs(), fetchReceiptContractMeta()]);
    rawDocs.value = raw;
    meta.value = m;
  } catch (e) {
    console.error('Ошибка загрузки портфеля:', e);
    ElMessage.error('Не удалось загрузить портфель контрактов');
  } finally {
    loading.value = false;
  }
};

onMounted(load);
</script>

<style scoped>
.portfolio {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
  background: #faf7f2;
  border-radius: 12px;
  padding: 24px 28px;
}

/* KPI — та же схема, что в паспорте */
.kpis {
  display: flex;
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  overflow: hidden;
}
.kpi {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 18px 24px;
}
.kpi + .kpi { border-left: 1px solid var(--el-border-color-lighter); }
.kpi-label { font-size: 12px; color: var(--el-text-color-secondary); }
.kpi-value { font-size: 32px; font-weight: 700; color: var(--el-text-color-primary); line-height: 1.1; }

.portfolio-body {
  display: flex;
  align-items: stretch;
  gap: 20px;
}
.portfolio-body > * { min-width: 0; }

.card {
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  padding: 20px;
}
.registry { flex: 1; }
.details {
  flex: 0 0 340px;
  display: flex;
  flex-direction: column;
}

.registry-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.card-title { font-weight: 600; color: var(--el-text-color-primary); }
.count-pill {
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary);
  font-size: 12px;
  font-weight: 600;
  border-radius: 999px;
  padding: 3px 10px;
}

.registry-list { display: flex; flex-direction: column; }
.registry-row {
  appearance: none;
  margin: 0;
  padding: 12px 16px;
  font: inherit;
  text-align: left;
  border: 0;
  border-left: 3px solid transparent;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}
.registry-row:hover { background: var(--el-fill-color-light); }
.registry-row.selected {
  background: var(--el-color-primary-light-8);
  border-left-color: var(--el-color-primary);
}
.row-main { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.row-number { font-weight: 600; color: var(--el-text-color-primary); }
.registry-row.selected .row-number { color: var(--el-color-primary); }
.row-parties {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.row-amount { font-weight: 600; white-space: nowrap; }

.empty-text {
  color: var(--el-text-color-secondary);
  padding: 24px 0;
  text-align: center;
}

.details-caption {
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--el-text-color-secondary);
}
.details-number { font-size: 26px; font-weight: 700; margin-top: 4px; }
.details-parties { font-size: 13px; color: var(--el-text-color-secondary); margin-top: 2px; }

.details-rows { display: flex; flex-direction: column; margin-top: 16px; }
.detail-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.detail-row:last-child { border-bottom: 0; }
.field-label { font-size: 13px; color: var(--el-text-color-secondary); }
.detail-value { font-weight: 600; white-space: nowrap; }
.status-pill {
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary);
  font-size: 12px;
  font-weight: 600;
  border-radius: 999px;
  padding: 3px 10px;
}

.open-btn { margin-top: auto; width: 100%; }

@media (max-width: 900px) {
  .portfolio-body { flex-direction: column; }
  .details { flex: 0 0 auto; }
  .open-btn { margin-top: 16px; }
}
</style>
