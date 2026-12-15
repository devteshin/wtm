<!-- src/components/documents/receipt-contract/ReceiptShipmentFact.vue -->
<!-- Факт отгрузки по контракту: master-detail (список документов + шапка/табличная часть).
     Живёт независимо от карточки контракта: собственное сохранение, собственный dirty-снимок.
     Статус выводится из arrival_doc_id: NULL = «в пути», заполнен = «поступило» (read-only). -->
<template>
  <section class="card-section fact-section">
    <div class="section-head">
      <span class="section-title">Отгрузки (факт)</span>
      <div class="section-tools">
        <span class="fact-pill">Отгружено: {{ formatCell(factShippedWeight, 'weight') }} кг</span>
        <span class="fact-pill">В пути: {{ formatCell(factInTransitWeight, 'weight') }} кг</span>
        <el-button v-if="canAddFact" type="primary" plain @click="addShipmentDoc">
          Добавить отгрузку
        </el-button>
        <el-button v-if="canAddFact" type="danger" plain
                   :disabled="!shipmentHeader || shipmentLocked"
                   @click="removeShipmentDoc">Удалить</el-button>
      </div>
    </div>

    <div v-if="canAddFact" class="fact-layout">
      <!-- список документов: read-only грид, выбор кликом -->
      <div class="fact-list">
        <DocGrid ref="shipmentGridRef" v-model:rows="shipments" :columns="shipmentColumns"
                :create-row="emptyShipmentRow" :can-append="() => false"
                row-selection="single" readonly
                @selection-changed="onShipmentSelectionChanged" />
      </div>

      <!-- выбранный документ -->
      <div class="fact-detail">
        <template v-if="shipmentHeader">
          <div class="fact-head">
            <div class="fact-field">
              <span class="field-label">Номер</span>
              <el-input v-model="shipmentHeader.docNumber" :disabled="shipmentLocked"
                        placeholder="Номер" />
            </div>
            <div class="fact-field">
              <span class="field-label">Дата отгрузки</span>
              <el-date-picker v-model="shipmentHeader.shipmentDate" type="date" :clearable="false"
                              :disabled="shipmentLocked"
                              format="DD.MM.YYYY" value-format="YYYY-MM-DD" placeholder="—" />
            </div>
            <div class="fact-field">
              <span class="field-label">Плановый приход</span>
              <el-date-picker v-model="shipmentHeader.plannedReceiptDate" type="date"
                              :disabled="shipmentLocked"
                              format="DD.MM.YYYY" value-format="YYYY-MM-DD" placeholder="—" />
            </div>
            <div class="fact-field">
              <span class="field-label">Автомобиль</span>
              <el-input v-model="shipmentHeader.truckNumber" :disabled="shipmentLocked"
                        placeholder="Гос.номер автомобиля" />
            </div>
            <div class="fact-field">
              <span class="field-label">Марка</span>
              <el-input v-model="shipmentHeader.truckBrand" :disabled="shipmentLocked"
                        placeholder="Марка автомобиля" />
            </div>
            <div class="fact-field">
              <span class="field-label">Водитель</span>
              <el-input v-model="shipmentHeader.driver" :disabled="shipmentLocked" />
            </div>
          </div>
          <div class="fact-grid-head">
            <span class="fact-grid-caption">Позиции отгрузки</span>
            <DocTableToolbar v-if="canEditItems"
                            :selected-count="shipmentItemsGridRef?.selectedCount ?? 0"
                            @add-rows="addShipmentItems" @add-row="addShipmentItem"
                            @remove-selected="removeShipmentItems" @fill-down="fillDownShipmentItems" />
          </div>
          <div class="fact-grid-box">
            <DocGrid ref="shipmentItemsGridRef" v-model:rows="shipmentItems"
                     :columns="shipmentItemColumns" :totals-row="shipmentItemsTotalsRow"
                     :create-row="emptyShipmentItemRow" :can-append="canAppendShipmentItemRow"
                     @cell-changed="onShipmentItemCellChanged" />
          </div>

          <div class="fact-actions">
            <span v-if="shipmentLocked" class="locked-note">
              Поступило: приход №{{ shipmentHeader.arrivalNumber }} — правка закрыта
            </span>
            <el-button type="primary" :disabled="!shipmentDirty || shipmentLocked"
                       :loading="savingShipment" @click="saveShipment">Сохранить</el-button>
            <el-button :disabled="!shipmentDirty || shipmentLocked"
                       @click="revertShipment">Отменить</el-button>
          </div>
        </template>
        <div v-else class="empty-text">Выберите отгрузку слева или добавьте новую</div>
      </div>
    </div>
    <div v-else class="empty-text">Факт отгрузки появится после сохранения контракта</div>
  </section>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import DocGrid from '@/components/doc-grid/DocGrid.vue';
import type { DocGridApi } from '@/components/doc-grid/types';
import useApplicationStore from '@/store';
import {
  emptyShipmentRow, emptyShipmentItemRow,
  canAppendShipmentItemRow, isFilledShipmentItemRow,
  computeShipmentItemTotals, sortShipmentRows, makeShipmentColumns, makeShipmentItemColumns,
  type ShipmentDocRow, type ShipmentItemRow,
} from './contract.config';
import {
  shipmentDocToState, shipmentItemToState, shipmentStateToPayload, serializeShipmentState,
} from './receipt-contract.mapping';
import { formatTwoDecimal } from '@/utils/numberFormat';
import { parseIsoDate, startOfToday } from '@/utils/dateFormat';
import DocTableToolbar from '@/components/doc-grid/DocTableToolbar.vue';

// SelectEditor — тот же, что в карточке (путь как в contract.config.ts)
import SelectEditor from '@/components/doc-grid/editors/SelectEditor.vue';
import { CellValueChangedEvent } from 'ag-grid-community';

const appStore = useApplicationStore();
const api = appStore.api;

const props = withDefaults(
  defineProps<{
    contractDocId?: number;
    initialShipments?: frontend.IReceiptShipmentDoc[];  // было: shipments
    nomenclature: () => frontend.IMetaOption[];
    editable?: boolean;
  }>(),
  { contractDocId: 0, initialShipments: () => [], editable: true },
);

const emit = defineEmits<{
  (e: 'changed'): void;   // сохранение/удаление факта — карточка может среагировать (KPI и т.п.)
}>();

const canEditItems = computed(() => props.editable && !shipmentLocked.value);

// ---------- форматтеры (локальный реестр, как в портфеле) ----------
const formatters: Record<string, (v: unknown) => string> = {
  weight: (v) => (v == null || v === '' ? '—' : formatTwoDecimal(Number(v))),
};
const formatCell = (value: unknown, type: string): string =>
  formatters[type]?.(value) ?? String(value ?? '—');

// ---------- состояние ----------
const shipments = ref<ShipmentDocRow[]>([]);
const shipmentItemsById = ref<Map<number, ShipmentItemRow[]>>(new Map());

const shipmentHeader = ref<ShipmentDocRow | null>(null);
const shipmentItems = ref<ShipmentItemRow[]>([]);
const shipmentBaseline = ref('');
const shipmentPristine = ref<{ header: ShipmentDocRow | null; items: ShipmentItemRow[] } | null>(null);

const savingShipment = ref(false);
let nextShipmentTempId = -1;   // временные отрицательные id — только для getRowId

const shipmentGridRef = ref<DocGridApi<ShipmentDocRow> | null>(null);
const shipmentItemsGridRef = ref<DocGridApi<ShipmentItemRow> | null>(null);

// ---------- гейты и computed ----------
// факт привязан к сохранённому контракту: нужен contract_doc_id
const canAddFact = computed(() => props.contractDocId > 0 && props.editable);
// read-only: приход привязан — документ история, правится только в приходе
const shipmentLocked = computed(() => Boolean(shipmentHeader.value?.arrivalDocId));

const shipmentColumns = computed(() => makeShipmentColumns());
const shipmentItemColumns = computed(() => makeShipmentItemColumns({
  nomenclature: props.nomenclature,
  editable: props.editable && !shipmentLocked.value,
}));

const shipmentItemsTotalsRow = ref(computeShipmentItemTotals([]));

const serializeShipment = (): string =>
  serializeShipmentState(shipmentHeader.value, shipmentItems.value);

const shipmentDirty = computed(() =>
  Boolean(shipmentHeader.value) && serializeShipment() !== shipmentBaseline.value);

// сводки для заголовка секции
const factShippedWeight = computed(() =>
  shipments.value.reduce((s, r) => s + (r.totalWeight ?? 0), 0));
const factInTransitWeight = computed(() =>
  shipments.value.filter(r => !r.arrivalDocId).reduce((s, r) => s + (r.totalWeight ?? 0), 0));

// ---------- инициализация: по смене контракта, а не по каждому движению пропа ----------
// сохранение контракта факт не меняет → переинициализация только по contractDocId,
// несохранённая отгрузка не теряется при сохранении контракта
const initFromProps = (): void => {
  shipments.value = sortShipmentRows(props.initialShipments.map(shipmentDocToState));
  shipmentItemsById.value = new Map(
    props.initialShipments.map(s => [
      s.id, 
      [...s.items].sort((a, b) => a.id - b.id).map(shipmentItemToState),
    ])
  );
  shipmentHeader.value = null;
  shipmentItems.value = [];
  shipmentPristine.value = null;
  shipmentBaseline.value = '';
};

watch(() => props.contractDocId, initFromProps, { immediate: true });

// ---------- подтверждения ----------
const confirmRemove = async (message: string): Promise<boolean> => {
  try {
    await ElMessageBox.confirm(message, 'Подтверждение',
      { type: 'warning', confirmButtonText: 'Продолжить', cancelButtonText: 'Отмена' });
    return true;
  } catch {
    return false;
  }
};

// ---------- выбор документа (мастер-детей с dirty-гейтом) ----------
let suppressSelection = false;

const loadShipmentDetail = (row: ShipmentDocRow): void => {
  const items = shipmentItemsById.value.get(row.id) ?? [];
  shipmentHeader.value = { ...row };
  shipmentItems.value = items.map(r => ({ ...r }));
  shipmentPristine.value = { header: { ...row }, items: items.map(r => ({ ...r })) };
  shipmentBaseline.value = serializeShipmentState(shipmentHeader.value, shipmentItems.value);
  recomputeShipmentItems();
};

const reselectShipmentRow = (id: number): void => {
  suppressSelection = true;
  const apiRef = shipmentGridRef.value?.getApi();
  apiRef?.deselectAll();
  apiRef?.getRowNode(String(id))?.setSelected(true);
  void nextTick(() => { suppressSelection = false; });
};

const onShipmentSelectionChanged = (): void => {
  if (suppressSelection) return;
  const data = shipmentGridRef.value?.getApi()
    ?.getSelectedNodes()[0]?.data as ShipmentDocRow | undefined;
  if (!data) return;                                   // клик мимо строки
  if (data.id === shipmentHeader.value?.id) return;
  void selectShipment(data);
};

const selectShipment = async (row: ShipmentDocRow): Promise<void> => {
  if (shipmentDirty.value) {
    const ok = await confirmRemove(
      'В открытой отгрузке есть несохранённые изменения — они будут потеряны. Перейти к другой отгрузке?');
    if (!ok) { reselectShipmentRow(shipmentHeader.value!.id); return; }
  }
  loadShipmentDetail(row);
};

// ---------- правки: шапка синхронизируется в список, items — в итог и вес строки ----------
const recomputeShipmentItems = (): void => {
  shipmentItemsTotalsRow.value = computeShipmentItemTotals(shipmentItems.value);
  const h = shipmentHeader.value;
  if (!h) return;
  const idx = shipments.value.findIndex(r => r.id === h.id);
  if (idx >= 0) {
    shipments.value = shipments.value.map((r, i) =>
      (i === idx ? { ...r, totalWeight: shipmentItemsTotalsRow.value.netWeight } : r));
  }
};

const onShipmentItemCellChanged = (e: CellValueChangedEvent): void => {
  const idx = shipmentItems.value.findIndex(r => r.id === e.data?.id);
  if (idx >= 0) shipmentItems.value[idx] = e.data;   // линкуем: массив = данные узла
  recomputeShipmentItems();
};


watch(shipmentHeader, () => {
  const h = shipmentHeader.value;
  if (!h) return;
  const idx = shipments.value.findIndex(r => r.id === h.id);
  if (idx >= 0) shipments.value = shipments.value.map((r, i) => (i === idx ? { ...h } : r));
});

// ---------- добавление / сохранение / удаление / отмена ----------
const addShipmentDoc = (): void => {
  if (shipmentDirty.value) {
    ElMessage.warning('Сохраните или отмените изменения текущей отгрузки');
    return;
  }
  const row: ShipmentDocRow = { ...emptyShipmentRow(), id: nextShipmentTempId-- };
  shipments.value = sortShipmentRows([...shipments.value, row]);
  shipmentItemsById.value.set(row.id, [emptyShipmentItemRow()]);
  void nextTick(() => {
    shipmentGridRef.value?.getApi()?.getRowNode(String(row.id))?.setSelected(true);
    void nextTick(() => shipmentItemsGridRef.value?.focusCell(0, 'nomenclatureId', true));
  });
};

const saveShipment = async (): Promise<void> => {
  shipmentItemsGridRef.value?.getApi()?.stopEditing();
  const h = shipmentHeader.value;
  if (!h || shipmentLocked.value || !props.contractDocId) return;
  if (!h.docNumber.trim()) { ElMessage.error('Укажите номер ТТН'); return; }

  const filled = shipmentItems.value.filter(isFilledShipmentItemRow);
  if (!filled.length) {
    ElMessage.error('Добавьте хотя бы одну позицию номенклатуры с весом');
    return;
  }
  const bad = filled.find(r => r.nomenclatureId === null || !((r.netWeight ?? 0) > 0));
  if (bad) { ElMessage.error('В отгрузке есть позиция без номенклатуры или с нулевым весом'); return; }

  savingShipment.value = true;
  try {
    const payload = shipmentStateToPayload(h, filled, props.contractDocId);
    const result = await api.saveReceiptContractShipmentDoc(payload);
    const newId = result.doc_id;
    const oldId = h.id;

    const items = filled.map(r => ({ ...r }));
    shipmentItemsById.value.delete(oldId);
    shipmentItemsById.value.set(newId, items);

    const totals = computeShipmentItemTotals(items);
    const header: ShipmentDocRow = { ...h, id: newId, totalWeight: totals.netWeight };
    shipmentHeader.value = header;
    shipmentPristine.value = { header: { ...header }, items: items.map(r => ({ ...r })) };
    shipmentBaseline.value = serializeShipmentState(header, items);

    // строка списка: временную (если была) убираем, серверную вставляем по сортировке
    shipments.value = sortShipmentRows(
      shipments.value.filter(r => r.id !== oldId).concat(header));

    reselectShipmentRow(newId);
    recomputeShipmentItems();
    emit('changed');
    ElMessage.success('Отгрузка сохранена');
  } catch (e) {
    console.error('Ошибка сохранения отгрузки:', e);
    ElMessage.error((e as Error)?.message ?? 'Не удалось сохранить отгрузку');
  } finally {
    savingShipment.value = false;
  }
};

const removeShipmentDoc = async (): Promise<void> => {
  const h = shipmentHeader.value;
  if (!h || shipmentLocked.value) return;
  const label = h.docNumber.trim() || 'без номера';
  if (!(await confirmRemove(`Удалить отгрузку по ТТН №${label}?`))) return;

  try {
    // временный (несохранённый) документ удаляем локально, без API
    if (h.id > 0) {
      await api.deleteReceiptContractShipmentDoc({ doc_id: h.id });
    }
    shipments.value = sortShipmentRows(shipments.value.filter(r => r.id !== h.id));
    shipmentItemsById.value.delete(h.id);
    suppressSelection = true;
    shipmentGridRef.value?.getApi()?.deselectAll();
    shipmentHeader.value = null;
    shipmentItems.value = [];
    shipmentPristine.value = null;
    void nextTick(() => { suppressSelection = false; });
    emit('changed');
    ElMessage.success('Отгрузка удалена');
  } catch (e) {
    console.error('Ошибка удаления отгрузки:', e);
    ElMessage.error((e as Error)?.message ?? 'Не удалось удалить отгрузку');
  }
};

const revertShipment = (): void => {
  const p = shipmentPristine.value;
  if (!p) return;
  shipmentHeader.value = { ...(p.header as ShipmentDocRow) };
  shipmentItems.value = p.items.map(r => ({ ...r }));
  recomputeShipmentItems();
};

const addShipmentItem = (): void => {
  if (!canEditItems.value) return;
  shipmentItemsGridRef.value?.appendRows([emptyShipmentItemRow()]);
  void nextTick(() =>
    shipmentItemsGridRef.value?.focusCell(shipmentItems.value.length - 1, 'nomenclatureId', true));
};

const addShipmentItems = (count = 1): void => {
  if (!canEditItems.value) return;
  shipmentItemsGridRef.value?.appendRows(Array.from({ length: count }, () => emptyShipmentItemRow()));
  void nextTick(() =>
    shipmentItemsGridRef.value?.focusCell(shipmentItems.value.length - 1, 'nomenclatureId', true));
};

const removeShipmentItems = async (): Promise<void> => {
  if (!canEditItems.value) return;
  if (!(await confirmRemove('Удалить выбранные позиции отгрузки?'))) return;
  shipmentItemsGridRef.value?.removeSelectedRows();
};

const fillDownShipmentItems = (): void => {
  if (!canEditItems.value) return;
  if (!shipmentItemsGridRef.value?.fillDown()) {
    ElMessage.info('Сначала отредактируйте ячейку — она станет источником');
  }
};

watch(shipmentItems, recomputeShipmentItems);


// подстраховка от ухода с грязным документом: подсказка, не блокировка
// (грид-выбор уже гейтится confirm'ом; здесь — на случай закрытия вкладки,
//  если в карточке появится beforeunload-механизм, подключить сюда)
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

.fact-layout {
  display: flex;
  flex-direction: column;      /* список над панелью, обе на всю ширину */
  gap: 16px;
}

.fact-list {
  height: 240px;               /* компактно: 6–7 строк видно без скролла */
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.fact-detail {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

/* шапка документа: сетка 3×2 вместо squeeze-флекса */
.fact-head {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px 16px;
}
.fact-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }

.field-label { font-size: 13px; color: var(--el-text-color-secondary); }

.fact-grid-box {
  height: 280px;               /* точная высота — как .grid-box в карточке */
  display: flex;
  flex-direction: column;
}

.fact-actions { display: flex; align-items: center; gap: 8px; }
.locked-note { font-size: 13px; color: var(--el-text-color-secondary); margin-right: auto; }

/* статус-подсветка в списке документов (cellClassRules из makeShipmentColumns) */
.fact-list :deep(.pill-received) { color: var(--el-color-success); font-weight: 600; }
.fact-list :deep(.pill-transit) { color: var(--el-text-color-secondary); }

.empty-text {
  color: var(--el-text-color-secondary);
  padding: 24px 0;
  text-align: center;
}

@media (max-width: 1200px) {
  .fact-head { grid-template-columns: minmax(0, 1fr); }
}

</style>
