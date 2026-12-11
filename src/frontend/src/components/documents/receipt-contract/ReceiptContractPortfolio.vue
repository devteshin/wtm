<!-- src/components/ReceiptContractPortfolio.vue -->
<template>
  <div class="portfolio" v-loading="loading">
    <div class="kpis">
      <div class="kpi">
        <span class="kpi-label">Контрактов</span>
        <span class="kpi-value">{{ formatCell(briefs.length, 'count') }}</span>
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
      <section class="registry card">
        <div class="registry-head">
          <span class="card-title">Реестр контрактов</span>
          <span v-if="briefs.length" class="count-pill">{{ countLabel }}</span>
        </div>
        <div v-if="briefs.length" class="registry-list">
          <button v-for="b in briefs" :key="b.id" type="button" class="registry-row"
                  :class="{ selected: b.id === selectedId }" @click="selectedId = b.id">
            <span class="row-main">
              <span class="row-number">{{ b.doc_number }}</span>
              <span class="row-parties">{{ partiesLabel(b) }}</span>
            </span>
            <span class="row-amount">{{ formatCell(b.total_amount, 'money') }} ₽</span>
          </button>
        </div>
        <div v-else class="empty-text">Контракты не найдены</div>
      </section>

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
              <span class="detail-value">{{ formatCell(selected.total_amount, 'money') }} ₽</span>
            </div>
            <div class="detail-row">
              <span class="field-label">Позиций</span>
              <span class="detail-value">{{ formatCell(selected.items_count, 'count') }}</span>
            </div>
            <div class="detail-row">
              <span class="field-label">Отгрузок</span>
              <span class="detail-value">{{ formatCell(selected.schedule_count, 'count') }}</span>
            </div>
            <div class="detail-row">
              <span class="field-label">Ближайшая отгрузка</span>
              <span class="detail-value">{{ formatDateShort(selected.next_shipment_date) }}</span>
 </div>
            <div class="detail-row">
              <span class="field-label">Приход (партии)</span>
              <span class="detail-value">{{ formatDateShort(selected.next_receipt_date) }}</span>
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
import { formatDateShort } from '@/utils/dateFormat';
import useApplicationStore from '@/store';

const appStore = useApplicationStore();
const api = appStore.api;

/* import {
  fetchReceiptContractMeta,
  fetchReceiptContractBriefs,
} from '@/apiReceiptContract';
 */
const emit = defineEmits<{ (e: 'open', docId: number): void }>();

const formatters: Record<string, (v: unknown) => string> = {
  money: (v) => (v == null || v === '' ? '—' : formatTwoDecimal(Number(v))),
  count: (v) => (v == null || v === '' ? '—' : formatInteger(Number(v))),
};
const formatCell = (value: unknown, type: string): string =>
  formatters[type]?.(value) ?? String(value ?? '—');

const meta = ref<frontend.IReceiptContratMeta | null>(null);
const rawBriefs = ref<frontend.IReceiptContractBriefs | null>(null);
const loading = ref(false);
const selectedId = ref(0);

const briefs = computed<frontend.IReceiptContractBrief[]>(() => rawBriefs.value?.briefs ?? []);

// сумма портфеля — из сводных бэкенда; паспорт считает сам по строкам
const totalAmount = computed(() =>
  briefs.value.reduce((s, b) => s + b.total_amount, 0));
const portfolioAmountLabel = computed(() =>
  totalAmount.value >= 1_000_000
    ? `${formatTwoDecimal(totalAmount.value / 1_000_000)} млн ₽`
    : `${formatTwoDecimal(totalAmount.value)} ₽`);

// «К отгрузке» — по сводной: есть ближайшая отгрузка (серверное «сегодня»)
const shipmentCount = computed(() =>
  briefs.value.filter(b => b.next_shipment_date !== null).length);

const partyNames = (b: frontend.IReceiptContractBrief): string => {
  const supplier = meta.value?.supplier_list.find(s => s.id === b.supplier_id)?.name ?? '—';
  const manufacturer = meta.value?.manufacturer_list.find(m => m.id === b.manufacturer_id)?.name ?? '—';
  return `${supplier} · ${manufacturer}`;
};
const partiesLabel = partyNames;

const statusName = (id: number | null): string =>
  meta.value?.contract_status_list.find(s => s.id === id)?.name ?? '—';

const countLabel = computed(() => {
  const n = briefs.value.length;
  const mod10 = n % 10, mod100 = n % 100;
  const word = mod10 === 1 && mod100 !== 11 ? 'контракт'
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'контракта'
    : 'контрактов';
  return `${n} ${word}`;
});

const selected = computed(() => briefs.value.find(b => b.id === selectedId.value) ?? null);
watch(briefs, (list) => {
  if (!list.some(b => b.id === selectedId.value)) selectedId.value = list[0]?.id ?? 0;
}, { immediate: true });

const load = async (): Promise<void> => {
  loading.value = true;
  try {
    [rawBriefs.value, meta.value] = await Promise.all([
      api.fetchReceiptContractBriefs(), api.fetchReceiptContractMeta(),
    ]);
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
