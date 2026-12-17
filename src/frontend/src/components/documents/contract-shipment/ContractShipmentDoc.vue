<!-- src/components/documents/contract-shipment/ContractShipmentDoc.vue -->
<!-- Документ «Отгрузка от поставщика по контракту» (ContractShipment).
     Архитектура — по образцу документа приёмки: splitter, DocHeaderForm справа,
     DocGrid табличной части слева, DOC_OPTIONS provide, dirty/baseline/pristine.
     Отличия от приёмки:
     - гейт контракта: сохранение только при contractDocId > 0;
     - locked-режим: arrivalDocId заполнен → шапка и таблица read-only (история);
     - диалог подбора не нужен: вход из карточки по двойному клику (или журнал позже). -->
<template>
  <div class="cs-doc" v-loading="loading">
    <el-splitter class="doc-split">
      <el-splitter-panel class="left-panel" min-size="30">
        <DocTableToolbar v-if="canEditItems"
          :selected-count="itemsGridRef?.selectedCount ?? 0"
          @add-row="addItem" @add-rows="addItems"
          @remove-selected="removeItems" @fill-down="fillDownItems" />
        <DocGrid ref="itemsGridRef" v-model:rows="items" :columns="itemColumns"
                 :totals-row="totalsRow" :create-row="emptyContractShipmentItemRow"
                 :can-append="canAppendContractShipmentItemRow"
                 @cell-changed="onItemCellChanged" />
      </el-splitter-panel>

      <el-splitter-panel class="right-panel" size="600px" min-size="30">
        <!-- форма монтируется только при загруженном документе: модель DocHeaderForm
            не допускает null, а сужение через v-if это честно фиксирует в типах -->
        <template v-if="header">
          <DocHeaderForm ref="headerFormRef" v-model="header" :fields="headerFields"
                        :disabled="locked || !editable">
            <template #actions>
              <div class="form-actions">
                <el-button @click="closeDoc">Закрыть</el-button>
                <el-button v-if="!locked" type="primary" :disabled="!dirty"
                          :loading="saving" @click="save">Сохранить</el-button>
                <el-button v-if="!locked" :disabled="!dirty" @click="revert">Отменить</el-button>
              </div>
              <div v-if="locked" class="locked-note">
                Поступило: приход №{{ header.arrivalNumber }} — правка закрыта
              </div>
            </template>
          </DocHeaderForm>
        </template>
      </el-splitter-panel>


    </el-splitter>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, provide, nextTick, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { CellValueChangedEvent } from 'ag-grid-community';
import DocGrid from '@/components/doc-grid/DocGrid.vue';
import type { DocGridApi } from '@/components/doc-grid/types';
import DocHeaderForm from '@/components/doc/DocHeaderForm.vue';
import DocTableToolbar from '@/components/doc-grid/DocTableToolbar.vue';
import { DOC_OPTIONS } from '@/components/doc/options';
import useApplicationStore from '@/store';
import {
  headerFields, emptyContractShipmentItemRow, canAppendContractShipmentItemRow,
  isFilledContractShipmentItemRow, computeContractShipmentItemTotals,
  validateContractShipmentDoc, makeContractShipmentItemColumns,
  type ContractShipmentDocRow, type ContractShipmentItemRow,
} from './contract-shipment.config';
import {
  contractShipmentDocToState, contractShipmentItemToState,
  contractShipmentStateToPayload, serializeContractShipmentState,
} from './contract-shipment.mapping';
import { startOfToday, formatIsoDate } from '@/utils/dateFormat';

const appStore = useApplicationStore();
const api = appStore.api;

// в шапке ContractShipment select-полей нет, но провайдер обязателен:
// useDocOptions бросает исключение при отсутствии (задел под журнал/справочники)
provide(DOC_OPTIONS, () => []);

const props = withDefaults(
  defineProps<{
    contractDocId: number;   // гейт: сохранять можно только при > 0
    docId?: number;          // 0 — новый документ
    editable?: boolean;
  }>(),
  { docId: 0, editable: true },
);

const emit = defineEmits<{
  (e: 'saved', docId: number): void;  // карточка перезагружает список отгрузок
  (e: 'close'): void;
}>();

const meta = ref<frontend.IContractShipmentMeta | null>(null);

// ---------- состояние ----------
const header = ref<ContractShipmentDocRow | null>(null);
const items = ref<ContractShipmentItemRow[]>([]);
const baseline = ref('');
const pristine = ref<{ header: ContractShipmentDocRow; items: ContractShipmentItemRow[] } | null>(null);
const loading = ref(false);
const saving = ref(false);

const itemsGridRef = ref<DocGridApi<ContractShipmentItemRow> | null>(null);
const headerFormRef = ref<InstanceType<typeof DocHeaderForm> | null>(null);

// ---------- гейты и computed ----------
// заполнен arrivalDocId → документ история: правится только в приходе
const locked = computed(() => Boolean(header.value?.arrivalDocId));
const canEditItems = computed(() => props.editable && !locked.value);

const itemColumns = computed(() => makeContractShipmentItemColumns({
  nomenclature: () => meta.value?.contract_nomenclature_list ?? [],
  editable: canEditItems.value,
}));

const serializeDoc = (): string =>
  serializeContractShipmentState(header.value, items.value);

const dirty = computed(() =>
  Boolean(header.value) && serializeDoc() !== baseline.value);

const totalsRow = ref(computeContractShipmentItemTotals([]));

const recomputeTotals = (): void => {
  totalsRow.value = computeContractShipmentItemTotals(items.value);
};

watch(items, recomputeTotals);   // структурные изменения; правки ячеек — через onItemCellChanged

// ---------- подтверждения ----------
const confirmLoseChanges = (message: string): Promise<boolean> =>
  ElMessageBox.confirm(message, 'Подтверждение',
    { type: 'warning', confirmButtonText: 'Продолжить', cancelButtonText: 'Отмена' })
    .then(() => true)
    .catch(() => false);

// ---------- инициализация ----------
const applyDoc = (doc: frontend.IContractShipmentDoc): void => {
  const row = contractShipmentDocToState(doc);
  const its = [...doc.items].sort((a, b) => a.id - b.id).map(contractShipmentItemToState);
  header.value = { ...row };
  items.value = its;
  pristine.value = { header: { ...row }, items: its.map(r => ({ ...r })) };
  baseline.value = serializeContractShipmentState(header.value, items.value);
  recomputeTotals();
};

const newDoc = (): void => {
  const row: ContractShipmentDocRow = {
    id: 0,
    docNumber: '',
    shipmentDate: formatIsoDate(startOfToday()),
    plannedReceiptDate: null,
    truckNumber: null,
    truckBrand: null,
    driver: null,
    arrivalDocId: null,
    arrivalNumber: null,
    totalWeight: 0,
  };
  header.value = row;
  items.value = [emptyContractShipmentItemRow()];
  pristine.value = { header: { ...row }, items: items.value.map(r => ({ ...r })) };
  baseline.value = serializeContractShipmentState(header.value, items.value);
  recomputeTotals();
};

// docId меняется только при открытии экрана из карточки (карточка скрыта,
// пока открыт документ) — dirty-гейт здесь не нужен, он в closeDoc
const loadDoc = async (): Promise<void> => {
  await ensureMeta();          // мета всегда раньше применения строк
  if (!props.docId) { newDoc(); return; }
  loading.value = true;
  try {
    const doc = await api.fetchReceiptContractShipmentDoc({ doc_id: props.docId });
    applyDoc(doc);
  } catch (e) {
    console.error('Ошибка загрузки отгрузки:', e);
    ElMessage.error((e as Error)?.message ?? 'Не удалось загрузить отгрузку');
    newDoc();
  } finally {
    loading.value = false;
  }
};

// ---------- правки табличной части: массив = данные узла (линковка) ----------
const onItemCellChanged = (e: CellValueChangedEvent): void => {
  const idx = items.value.findIndex(r => r.id === e.data?.id);
  if (idx >= 0) items.value[idx] = e.data;
  recomputeTotals();
};

// ---------- добавление / удаление строк ----------
const focusNewItem = (): void => {
  void nextTick(() =>
    itemsGridRef.value?.focusCell(items.value.length - 1, 'nomenclatureId', true));
};

const addItem = (): void => {
  if (!canEditItems.value) return;
  itemsGridRef.value?.appendRows([emptyContractShipmentItemRow()]);
  focusNewItem();
};

const addItems = (count = 1): void => {
  if (!canEditItems.value) return;
  itemsGridRef.value?.appendRows(
    Array.from({ length: count }, () => emptyContractShipmentItemRow()));
  if (count === 1) {
    focusNewItem();
  }
};

const removeItems = (): void => {
  if (!canEditItems.value) return;
  itemsGridRef.value?.removeSelectedRows();
};

const fillDownItems = (): void => {
  if (!canEditItems.value) return;
  if (!itemsGridRef.value?.fillDown()) {
    ElMessage.info('Сначала отредактируйте ячейку — она станет источником');
  }
};

// ---------- сохранение / отмена / закрытие ----------
const save = async (): Promise<void> => {
  const h = header.value;
  if (!h || locked.value) return;
  if (!props.contractDocId) {
    ElMessage.error('Документ не привязан к контракту — сохранение невозможно');
    return;
  }

  itemsGridRef.value?.getApi()?.stopEditing();

  const formOk = await headerFormRef.value?.validate();
  if (!formOk) { ElMessage.error('Проверьте шапку документа'); return; }

  const errors = validateContractShipmentDoc(h, items.value);
  if (errors.length) { ElMessage.error(errors[0]); return; }

  saving.value = true;
  try {
    const filled = items.value.filter(isFilledContractShipmentItemRow);
    const payload = contractShipmentStateToPayload(h, filled, props.contractDocId);
    const result = await api.saveReceiptContractShipmentDoc(payload);

    // перечитываем с сервера: серверные id позиций и total_weight — единый источник правды
    const doc = await api.fetchReceiptContractShipmentDoc({ doc_id: result.doc_id });
    applyDoc(doc);

    emit('saved', result.doc_id);
    ElMessage.success('Отгрузка сохранена');
  } catch (e) {
    console.error('Ошибка сохранения отгрузки:', e);
    ElMessage.error((e as Error)?.message ?? 'Не удалось сохранить отгрузку');
  } finally {
    saving.value = false;
  }
};

const revert = (): void => {
  const p = pristine.value;
  if (!p) return;
  header.value = { ...p.header };
  items.value = p.items.map(r => ({ ...r }));
  recomputeTotals();
};

const closeDoc = async (): Promise<void> => {
  if (dirty.value) {
    const ok = await confirmLoseChanges(
      'В документе есть несохранённые изменения — они будут потеряны. Закрыть документ?');
    if (!ok) return;
  }
  emit('close');
};

// ---------- мета: единая точка загрузки, промис мемоизирован ----------
// valueFormatter ячеек читает опции в момент рендера строки: если документ
// применён раньше меты, ячейка рисуется пустой и ag-grid её не перерисует.
// Поэтому любой путь загрузки сначала гарантирует мету (паттерн карточки).
let metaPromise: Promise<void> | null = null;

const ensureMeta = (): Promise<void> => {
  metaPromise ??= (async (): Promise<void> => {
    try {
      meta.value = await api.fetchReceiptContractShipmentMeta();
    } catch (e) {
      console.error('Ошибка загрузки справочников отгрузки:', e);
      ElMessage.error('Не удалось загрузить справочники');
    }
  })();
  return metaPromise;
};

onMounted(loadDoc)

watch(() => props.docId, loadDoc);


</script>

<style scoped>
.cs-doc {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.doc-split {
  height: 100%;
}

/* панель — корень компонента EP: scoped-селектор на неё не попадает,
   пробиваем через :deep от .doc-split (паттерн приёмки, не отступать) */
.doc-split :deep(.left-panel) {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.doc-split :deep(.right-panel) {
  min-width: 0;
  min-height: 0;
  background: var(--el-fill-color-light);
}

.form-actions { display: flex; gap: 8px; margin-top: 8px; }
.locked-note { font-size: 13px; color: var(--el-text-color-secondary); margin-top: 8px; }

</style>
