<!-- src/documents/receipt-contract/contract-shipment/ContractShipmentList.vue -->
<!-- Список отгрузок по контракту: read-only грид, выбор кликом, двойной клик открывает документ.
     Деталь (шапка + табличная часть) уехала в ContractShipmentDoc.vue. -->
<template>
  <section class="card-section fact-section">
    <div class="section-head">
      <span class="section-title">Отгрузки (факт)</span>
      <div class="section-tools">
        <span class="fact-pill">Отгружено: {{ formatCell(factShippedWeight, 'weight') }} кг</span>
        <span class="fact-pill">В пути: {{ formatCell(factInTransitWeight, 'weight') }} кг</span>
        <el-button v-if="canAddFact" type="primary" plain @click="emit('open-new-document')">
          Добавить отгрузку
        </el-button>
        <el-button v-if="canAddFact" type="danger" plain
                   :disabled="!selectedShipment || selectedLocked"
                   @click="removeShipmentDoc">Удалить</el-button>
      </div>
    </div>

    <div v-if="canAddFact" class="fact-list">
      <DocGrid v-model:rows="shipments" :columns="shipmentColumns"
               :create-row="emptyContractShipmentRow" :can-append="() => false"
               row-selection="single" readonly
               @row-dbl-click="openDocument"
               @selection-changed="onSelectionChanged" />
    </div>
    <div v-else class="empty-text">
      Факт отгрузки появится после сохранения контракта
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import DocGrid from '@/components/doc-grid/DocGrid.vue';
import { formatTwoDecimal } from '@/utils/numberFormat';
import useApplicationStore from '@/store';
import {
  makeContractShipmentColumns, sortContractShipmentRows,
  emptyContractShipmentRow,
  type ContractShipmentDocRow,
} from './contract-shipment.config';
import { contractShipmentDocToState } from './contract-shipment.mapping';

const api = useApplicationStore().api;

const props = withDefaults(
  defineProps<{
    contractDocId?: number;
    initialShipments?: frontend.IContractShipmentDoc[];
    editable?: boolean;
  }>(),
  { contractDocId: 0, initialShipments: () => [], editable: true },
);

const emit = defineEmits([
  'open-document',     // (docId: number) — открытие сохранённой отгрузки
  'open-new-document', // создание: карточка открывает пустой документ (docId 0)
  'changed',           // удаление — карточка может пересчитать KPI
]);

// ---------- состояние ----------
const shipments = ref<ContractShipmentDocRow[]>([]);
const selectedShipment = ref<ContractShipmentDocRow | null>(null);

// ---------- форматтеры (локальный реестр, как в портфеле) ----------
const formatters: Record<string, (v: unknown) => string> = {
  weight: (v) => (v == null || v === '' ? '—' : formatTwoDecimal(Number(v))),
};
const formatCell = (value: unknown, type: string): string =>
  formatters[type]?.(value) ?? String(value ?? '—');

// ---------- гейты и computed ----------
const canAddFact = computed(() => props.contractDocId > 0 && props.editable);
// приход привязан → документ история, удаление из карточки закрыто
const selectedLocked = computed(() => Boolean(selectedShipment.value?.arrivalDocId));

const shipmentColumns = computed(() => makeContractShipmentColumns());

// сводки для заголовка секции
const factShippedWeight = computed(() =>
  shipments.value.reduce((s, r) => s + (r.totalWeight ?? 0), 0));
const factInTransitWeight = computed(() =>
  shipments.value.filter(r => !r.arrivalDocId).reduce((s, r) => s + (r.totalWeight ?? 0), 0));

// ---------- инициализация ----------
const initFromProps = (): void => {
  shipments.value = sortContractShipmentRows(
    props.initialShipments.map(contractShipmentDocToState));
  selectedShipment.value = null;
};

watch(() => props.initialShipments, initFromProps, { immediate: true });

// ---------- события грида ----------
const openDocument = (doc: ContractShipmentDocRow): void => {
  emit('open-document', doc.id);
};

const onSelectionChanged = (nodes: Array<{ data?: ContractShipmentDocRow }>): void => {
  selectedShipment.value = nodes[0]?.data ?? null;
};

// ---------- удаление ----------
const confirmRemove = async (message: string): Promise<boolean> => {
  try {
    await ElMessageBox.confirm(message, 'Подтверждение',
      { type: 'warning', confirmButtonText: 'Продолжить', cancelButtonText: 'Отмена' });
    return true;
  } catch {
    return false;
  }
};

const removeShipmentDoc = async (): Promise<void> => {
  const h = selectedShipment.value;
  if (!h || selectedLocked.value) return;
  const label = h.docNumber.trim() || 'без номера';
  if (!(await confirmRemove(`Удалить отгрузку по ТТН №${label}?`))) return;

  try {
    // временный (несохранённый) документ удаляем локально, без API
    if (h.id > 0) {
      await api.deleteReceiptContractShipmentDoc({ doc_id: h.id });
    }
    shipments.value = sortContractShipmentRows(shipments.value.filter(r => r.id !== h.id));
    selectedShipment.value = null;
    emit('changed');
    ElMessage.success('Отгрузка удалена');
  } catch (e) {
    console.error('Ошибка удаления отгрузки:', e);
    ElMessage.error((e as Error)?.message ?? 'Не удалось удалить отгрузку');
  }
};
</script>

<style scoped>
.fact-section { margin-top: 0; }
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}
.section-title { font-weight: 600; color: var(--el-text-color-primary); }
.section-tools { display: flex; align-items: center; gap: 8px; }

.fact-pill {
  background: var(--el-color-primary-light-8);
  color: var(--el-color-primary);
  font-size: 12px;
  font-weight: 600;
  border-radius: 999px;
  padding: 3px 10px;
  white-space: nowrap;
}

.fact-list {
  height: 240px;               /* компактно: 6–7 строк видно без скролла */
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* статус-подсветка в списке документов (cellClassRules из makeContractShipmentColumns) */
.fact-list :deep(.pill-received) { color: var(--el-color-success); font-weight: 600; }
.fact-list :deep(.pill-transit) { color: var(--el-text-color-secondary); }

.empty-text {
  color: var(--el-text-color-secondary);
  padding: 24px 0;
  text-align: center;
}
</style>
