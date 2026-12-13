<!-- src/components/ReceiptContractSchedule.vue -->
<template>
  <div class="schedule" v-loading="loading">
    <section class="card-section">
      <div class="section-title">
        Ближайшие поставки
        <span class="window-note">— окно {{ NEAR_WINDOW_DAYS }} дн.</span>
      </div>
      <div v-if="nearRows.length" class="schedule-list">
        <div v-for="(row, idx) in nearRows" :key="`${row.entry.contract_id}-${row.entry.shipment_date}-${idx}`"
             class="schedule-card">
          <div class="sc-main">
            <div class="sc-head">
              <span class="sc-number">{{ row.entry.doc_number }}</span>
              <span class="status-pill" :class="{ hot: row.isHot }">{{ row.statusName }}</span>
            </div>
            <div class="sc-parties">{{ partiesLabel(row.entry) }}</div>
          </div>
          <div class="sc-weight">
            <span class="sc-caption">Вес, кг</span>
            <span class="sc-weight-value">{{ formatCell(row.entry.net_weight, 'weight') }}</span>
          </div>
          <div class="sc-date-col">
            <span class="sc-caption">Отгрузка</span>
            <span class="sc-date-value">{{ formatDateShort(row.entry.shipment_date) }}</span>
            <span class="sc-date-rel" :class="{ hot: row.isHot }">{{ relDateLabel(row.entry.shipment_date) }}</span>
          </div>
          <div class="sc-date-col">
            <span class="sc-caption">Приход</span>
            <span class="sc-date-value">{{ formatDateShort(row.entry.receipt_date) }}</span>
            <span class="sc-date-rel" :class="{ hot: row.isHot }">{{ relDateLabel(row.entry.receipt_date) }}</span>
          </div>
        </div>
      </div>
      <div v-else class="empty-text">В ближайшие {{ NEAR_WINDOW_DAYS }} дн. отгрузок нет</div>
    </section>

    <section class="card-section">
      <div class="section-title">Полный график</div>
      <el-table :data="allRows" show-summary :summary-method="getSummary"
                scrollbar-always-on empty-text="Отгрузок не запланировано">
        <el-table-column label="Контракт" prop="doc_number" width="180">
          <template #default="{ row }">
            <div class="t-contract">
              <span class="t-number">{{ row.entry.doc_number }}</span>
              <span class="status-pill" :class="{ hot: row.isHot }">{{ row.statusName }}</span>
            </div>
        </template>
        </el-table-column>
        <el-table-column label="Стороны" prop="parties" min-width="220">
          <template #default="{ row }">
            <span class="t-parties">{{ partiesLabel(row.entry) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="Отгрузка" prop="shipment_date" width="140" align="right">
          <template #default="{ row }">
            <div class="t-date">
              <span class="t-date-value">{{ formatDateShort(row.entry.shipment_date) }}</span>
              <span class="t-date-rel" :class="{ hot: row.isHot }">{{ relDateLabel(row.entry.shipment_date) }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="Вес, кг" prop="net_weight" width="120" align="right">
          <template #default="{ row }">
            <span class="cell-value">{{ formatCell(row.entry.net_weight, 'weight') }}</span>
          </template>
        </el-table-column>
        <el-table-column label="Приход" prop="receipt_date" width="140" align="right">
          <template #default="{ row }">
            <div class="t-date">
              <span class="t-date-value">{{ formatDateShort(row.entry.receipt_date) }}</span>
              <span class="t-date-rel">{{ relDateLabel(row.entry.receipt_date) }}</span>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { relDateLabel, formatDateShort, parseIsoDate, startOfToday } from '@/utils/dateFormat';
import { formatTwoDecimal, formatInteger } from '@/utils/numberFormat';
import useApplicationStore from '@/store';

const appStore = useApplicationStore();
const api = appStore.api;

const formatters: Record<string, (v: unknown) => string> = {
  weight: (v) => (v == null || v === '' ? '—' : formatInteger(Number(v))),
  money: (v) => (v == null || v === '' ? '—' : formatTwoDecimal(Number(v))),
};
const formatCell = (value: unknown, type: string): string =>
  formatters[type]?.(value) ?? String(value ?? '—');

const NEAR_WINDOW_DAYS = 5;
const SUMMARY_PROPS = ['net_weight'];

const meta = ref<frontend.IReceiptContratMeta | null>(null);
const rawEntries = ref<frontend.IReceiptContractScheduleEntries | null>(null);
const loading = ref(false);

const entries = computed<frontend.IReceiptContractScheduleEntry[]>(() =>
  rawEntries.value?.entries ?? []);

type ScheduleRow = {
  entry: frontend.IReceiptContractScheduleEntry;
  statusName: string;
  isHot: boolean;
};

// «чем ближе событие, тем выше»; порядок строк — на фронте
const allRows = computed<ScheduleRow[]>(() =>
  entries.value
    .map(entry => ({
      entry,
      statusName: meta.value?.contract_status_list.find(s => s.id === entry.status_id)?.name ?? '—',
      isHot: Boolean(entry.shipment_date) &&
        parseIsoDate(entry.shipment_date as string).getTime() >= startOfToday().getTime(),
    }))
    .sort((a, b) => (a.entry.shipment_date ?? '').localeCompare(b.entry.shipment_date ?? '')));

const inNearWindow = (iso: string | null): boolean => {
  if (!iso) return false;
  const t = parseIsoDate(iso).getTime();
  const today = startOfToday().getTime();
  return t >= today && t <= today + NEAR_WINDOW_DAYS * 86400000;
};
const nearRows = computed(() => allRows.value.filter(r => inNearWindow(r.entry.shipment_date)));

const getSummary = ({ columns }: { columns: Array<{ property?: string }> }): string[] =>
  columns.map((column, index) => {
    if (index === 0) return 'Итого';
    if (!column.property || !SUMMARY_PROPS.includes(column.property)) return '';
    const values = allRows.value.map(r => Number(r.entry.net_weight ?? 0));
    if (values.some((v: number) => Number.isNaN(v))) return '';
    return formatCell(values.reduce((acc: number, v: number) => acc + v, 0), 'weight');
  });

const partiesLabel = (e: frontend.IReceiptContractScheduleEntry): string => {
  const supplier = meta.value?.supplier_list.find(s => s.id === e.supplier_id)?.name ?? '—';
  const manufacturer = meta.value?.manufacturer_list.find(m => m.id === e.manufacturer_id)?.name ?? '—';
  return `${supplier} · ${manufacturer}`;
};

const load = async (): Promise<void> => {
  loading.value = true;
  try {
    [rawEntries.value, meta.value] = await Promise.all([
      api.fetchReceiptContractSchedule(), api.fetchReceiptContractMeta(),
    ]);
  } catch (e) {
    console.error('Ошибка загрузки графика поставок:', e);
    ElMessage.error('Не удалось загрузить график поставок');
  } finally {
    loading.value = false;
  }
};

onMounted(load);
</script>

<style scoped>
.schedule {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
  background: #faf7f2;
  border-radius: 12px;
  padding: 24px 28px;
}

.card-section {
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  padding: 20px;
}
.section-title { font-weight: 600; color: var(--el-text-color-primary); }
.window-note {
  font-weight: 500;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

/* карточки: правые блоки фиксированной ширины — колонки сходятся в одну вертикаль */
.schedule-list { display: flex; flex-direction: column; gap: 16px; margin-top: 12px; }

.schedule-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 24px;
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  padding: 18px 24px;
}
.sc-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.sc-head { display: flex; align-items: center; gap: 10px; }
.sc-number { font-size: 18px; font-weight: 700; }

.status-pill {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 600;
  border-radius: 999px;
  padding: 3px 10px;
  white-space: nowrap;
}
.status-pill.hot {
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary);
}

.sc-parties {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sc-weight {
  width: 110px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}
.sc-weight-value { font-size: 18px; font-weight: 700; white-space: nowrap; }

.sc-dates { display: flex; gap: 32px; flex-shrink: 0; } /* больше не используется — можно удалить вместе с блоком */
.sc-date-col {
  width: 130px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}
.sc-caption {
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--el-text-color-secondary);
}
.sc-date-value { font-size: 18px; font-weight: 700; white-space: nowrap; }
.sc-date-rel { font-size: 13px; font-weight: 500; color: var(--el-text-color-secondary); }
.sc-date-rel.hot { color: var(--el-color-primary); }

/* таблица полного графика */
.t-contract { display: flex; align-items: center; gap: 8px; }
.t-number { font-weight: 600; }
.t-parties {
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.t-date { display: flex; flex-direction: column; align-items: flex-end; gap: 1px; }
.t-date-value { font-weight: 600; white-space: nowrap; }
.t-date-rel { font-size: 12px; color: var(--el-text-color-secondary); white-space: nowrap; }
.t-date-rel.hot { color: var(--el-color-primary); }

:deep(.el-table .el-table__cell) { padding: 6px 8px; }
.cell-value { display: block; width: 100%; text-align: right; }

.empty-text {
  color: var(--el-text-color-secondary);
  padding: 24px 0;
  text-align: center;
}

.cell-overdue { color: var(--el-color-danger); }

@media (max-width: 720px) {
  .schedule-card { flex-direction: column; align-items: stretch; }
  .sc-weight, .sc-date-col { align-items: flex-start; }
}
</style>
