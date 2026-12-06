<!-- src/components/ReceiptContractSchedule.vue -->
<template>
  <div class="schedule" v-loading="loading">
    <div v-if="rows.length" class="schedule-list">
      <div v-for="row in rows" :key="row.doc.id" class="schedule-card">
        <div class="sc-main">
          <div class="sc-head">
            <span class="sc-number">{{ row.doc.doc_number }}</span>
            <span class="status-pill" :class="{ hot: row.isHot }">{{ row.statusName }}</span>
          </div>
          <div class="sc-parties">{{ partiesLabel(row.doc) }}</div>
          <div class="sc-materials">{{ materialsLabel(row.doc) }}</div>
        </div>
        <div class="sc-dates">
          <div class="sc-date-col">
            <span class="sc-date-caption">Отгрузка</span>
            <span class="sc-date-value">{{ formatDateShort(row.doc.shipment_date) }}</span>
            <span class="sc-date-rel" :class="{ hot: row.isHot }">{{ relDateLabel(row.doc.shipment_date) }}</span>
          </div>
          <div class="sc-date-col">
            <span class="sc-date-caption">Получение</span>
            <span class="sc-date-value">{{ formatDateShort(row.doc.receipt_date) }}</span>
            <span class="sc-date-rel" :class="{ hot: row.isHot }">{{ relDateLabel(row.doc.receipt_date) }}</span>
          </div>
        </div>
      </div>
    </div>
    <div v-else class="empty-text">Контрактов с запланированными датами нет</div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import { relDateLabel, formatDateShort } from '@/utils/dateFormat';
import {
  fetchReceiptContractMeta,
  fetchReceiptContractDocs,
} from '@/apiReceiptContract';

const meta = ref<frontend.IReceiptContratMeta | null>(null);
const rawDocs = ref<frontend.IReceiptContratDocs | null>(null);
const loading = ref(false);

const docs = computed<frontend.IReceiptContractDoc[]>(() => rawDocs.value?.docs ?? []);

// «К отгрузке» — статус «В работе»; сверить с бэкендом на этапе 3
const STATUS_IN_WORK = 3;

const rows = computed(() =>
  [...docs.value]
    // для руководителя: чем ближе событие — тем выше строка
    .sort((a, b) => (a.shipment_date ?? '').localeCompare(b.shipment_date ?? ''))
    .map(doc => ({
      doc,
      statusName: meta.value?.contract_status_list.find(s => s.id === doc.status_id)?.name ?? '—',
      isHot: doc.status_id === STATUS_IN_WORK,
    })));

const partiesLabel = (doc: frontend.IReceiptContractDoc): string => {
  const supplier = meta.value?.supplier_list.find(s => s.id === doc.supplier_id)?.name ?? '—';
  const manufacturer = meta.value?.manufacturer_list.find(m => m.id === doc.manufacturer_id)?.name ?? '—';
  return `${supplier} · ${manufacturer}`;
};

// материалы строк контракта — уникальные имена через запятую
const materialsLabel = (doc: frontend.IReceiptContractDoc): string => {
  const names = [...new Set(doc.doc_items
    .map(i => meta.value?.material_list.find(m => m.id === i.material_id)?.name)
    .filter((n): n is string => Boolean(n)))];
  return names.join(', ') || '—';
};

const load = async (): Promise<void> => {
  loading.value = true;
  try {
    [rawDocs.value, meta.value] = await Promise.all([
      fetchReceiptContractDocs(), fetchReceiptContractMeta(),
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
  background: #faf7f2;
  border-radius: 12px;
  padding: 24px 28px;
}

.schedule-list { display: flex; flex-direction: column; gap: 16px; }

.schedule-card {
  display: flex;
  justify-content: space-between;
  gap: 24px;
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  padding: 18px 24px;
}
.sc-main { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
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

.sc-parties, .sc-materials {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sc-dates { display: flex; gap: 32px; flex-shrink: 0; }
.sc-date-col { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.sc-date-caption {
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--el-text-color-secondary);
}
.sc-date-value { font-size: 18px; font-weight: 700; white-space: nowrap; }
.sc-date-rel { font-size: 13px; font-weight: 500; color: var(--el-text-color-secondary); }
.sc-date-rel.hot { color: var(--el-color-primary); }

.empty-text {
  color: var(--el-text-color-secondary);
  padding: 32px 0;
  text-align: center;
}

@media (max-width: 720px) {
  .schedule-card { flex-direction: column; }
  .sc-dates { gap: 24px; }
  .sc-date-col { align-items: flex-start; }
}
</style>
