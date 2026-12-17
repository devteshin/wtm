<!-- src/components/documents/receipt-contract/ReceiptContractCard.vue -->
<template>
  <div class="contract-card" v-loading="loading">
    <!-- шапка: без изменений, кроме привязок к header.* -->
    <header class="card-head">
      <div class="head-caption">Паспорт контракта</div>

      <div class="head-row">
        <el-input v-model="header.docNumber" class="doc-number" placeholder="Номер контракта" />
        <el-select v-model="header.statusId" class="status-select" placeholder="Статус">
          <el-option v-for="s in meta?.contract_status_list ?? []" :key="s.id" :label="s.name" :value="s.id" />
        </el-select>
        <div class="head-actions">
          <el-button v-if="canDelete" type="danger" plain
                     :loading="deleting" @click="removeDoc">Удалить</el-button>
          <el-button type="primary" :disabled="!isDirty" :loading="saving" @click="save">Сохранить</el-button>
          <el-button :disabled="!isDirty" @click="revert">Отменить</el-button>
        </div>
      </div>

      <div class="parties">
        <div class="party">
          <span class="field-label">Поставщик</span>
          <el-select v-model="header.supplierId" filterable placeholder="Поставщик">
            <el-option v-for="s in meta?.supplier_list ?? []" :key="s.id" :label="s.name" :value="s.id" />
          </el-select>
        </div>
        <div class="party">
          <span class="field-label">Производитель</span>
          <el-select v-model="header.manufacturerId" filterable placeholder="Производитель">
            <el-option v-for="s in meta?.manufacturer_list ?? []" :key="s.id" :label="s.name" :value="s.id" />
          </el-select>
        </div>
        <div class="party party-date">
          <span class="field-label">Дата документа</span>
          <el-date-picker v-model="header.docDate" type="date" :clearable="false"
                          format="DD.MM.YYYY" value-format="YYYY-MM-DD" placeholder="—" />
        </div>
      </div>
    </header>

    <div class="kpis">
      <div class="kpi">
        <span class="kpi-label">Сумма контракта</span>
        <span class="kpi-value">{{ formatCell(totalAmount, 'money') }} <small>₽</small></span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Позиций</span>
        <span class="kpi-value">{{ items.length }}</span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Вес итого</span>
        <span class="kpi-value">{{ formatCell(totalWeight, 'weight') }} <small>кг</small></span>
      </div>
    </div>

    <!-- номенклатура -->
    <section class="card-section">
      <div class="section-head">
        <span class="section-title">Номенклатура</span>
        <DocTableToolbar v-if="editable"
                         :selected-count="itemsGridRef?.selectedCount ?? 0"
                         @add-rows="addItems" @add-row="addItem" @remove-selected="removeItems" @fill-down="fillDownItems" />
      </div>
      <div class="grid-box">
        <DocGrid ref="itemsGridRef" v-model:rows="items" :columns="itemColumns"
                 :totals-row="itemsTotalsRow" :create-row="emptyItemRow"
                 :on-create-option="editable ? createOption : undefined"
                 @cell-changed="onItemCellChanged" />
      </div>
    </section>

    <!-- график поставок -->
    <section class="card-section">
      <div class="section-head">
        <span class="section-title">График поставок</span>
        <div class="section-tools">
          <el-button v-if="editable" type="primary" plain @click="fillOpen = true">
            Заполнить график
          </el-button>
          <DocTableToolbar v-if="editable"
                           :selected-count="scheduleGridRef?.selectedCount ?? 0"
                           @add-rows="addScheduleItems" @add-row="addScheduleItem" @remove-selected="removeScheduleItems"
                           @fill-down="fillDownSchedule" />
        </div>
      </div>
      <div class="grid-box grid-box-schedule">
        <DocGrid ref="scheduleGridRef" v-model:rows="schedule" :columns="scheduleColumns"
                 :totals-row="scheduleTotalsRow" :create-row="emptyScheduleRow"
                 :can-append="canAppendScheduleRow"
                 @cell-changed="onScheduleCellChanged" />
      </div>
    </section>

    <ContractShipmentList
      :contract-doc-id="loadedDoc?.id ?? 0"
      :initial-shipments="loadedDoc?.shipments ?? []"
      :editable="editable"
      @open-document="(id: number) => emit('open-shipment-document', id)"
      @open-new-document="emit('open-new-shipment-document')"
      @changed="onFactChanged" />

    <!-- мастер заполнения и сдвига: ScheduleFillPanel — следующий файл, контракт ниже -->
     <ScheduleFillPanel v-model:open="fillOpen"
                       :items="items" :schedule="schedule"
                       @apply="onFillApplied" @shift="onScheduleShift" />
 
    <!-- создание номенклатуры из редактора ячейки (вариант Б) -->
    <el-dialog v-model="createOpen" title="Новая номенклатура" width="420px">
      <el-input v-model="createName" placeholder="Наименование" @keyup.enter="confirmCreate" />
      <template #footer>
        <el-button @click="createOpen = false">Отмена</el-button>
        <el-button type="primary" :loading="creating" @click="confirmCreate">Создать</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { CellValueChangedEvent } from 'ag-grid-community';
import DocGrid from '@/components/doc-grid/DocGrid.vue';
import DocTableToolbar from '@/components/doc-grid/DocTableToolbar.vue';
import type { DocGridApi, CreateOptionContext, CreateOptionFn } from '@/components/doc-grid/types';
import useApplicationStore from '@/store';
import {
  emptyContractDoc, emptyItemRow, emptyScheduleRow,
  canAppendScheduleRow, sortScheduleRows, shiftScheduleRows,
  computeItemTotals, computeScheduleTotals,
  makeItemColumns, scheduleColumns,
  type ContractDocData, type ContractItemRow, type ScheduleRow,
} from './contract.config';
import {
  docToState, stateToPayload, serializeContractState,
  isFilledItemRow, hasIncompleteSchedule,
} from './receipt-contract.mapping';
import { formatTwoDecimal, formatInteger, formatHighPrecision } from '@/utils/numberFormat';
import ScheduleFillPanel from './fill/ScheduleFillPanel.vue';
import ContractShipmentList from '@/components/documents/contract-shipment/ContractShipmentList.vue';

const appStore = useApplicationStore();
const api = appStore.api;

const props = withDefaults(
  defineProps<{ docId?: number; editable?: boolean }>(),
  { docId: 0, editable: true },
);
const emit = defineEmits<{
  (e: 'saved', docId: number): void;
  (e: 'deleted', docId: number): void;
  (e: 'open-shipment-document', docId: number): void;  // dblclick в списке отгрузок
  (e: 'open-new-shipment-document'): void;             // «Добавить отгрузку»
}>();


// ---------- форматтеры (реестр локального уровня, как в текущей версии) ----------
const formatters: Record<string, (v: unknown) => string> = {
  money: (v) => (v == null || v === '' ? '—' : formatTwoDecimal(Number(v))),
  weight: (v) => (v == null || v === '' ? '—' : formatTwoDecimal(Number(v))),
  value: (v) => (v == null || v === '' ? '—' : formatHighPrecision(Number(v))),
};
const formatCell = (value: unknown, type?: string): string =>
  type ? (formatters[type]?.(value) ?? String(value ?? '—')) : String(value ?? '—');

// ---------- состояние: типы из конфига, граница — в маппинге ----------
const meta = ref<frontend.IReceiptContratMeta | null>(null);
const loadedDoc = ref<frontend.IReceiptContractDoc | null>(null);
const loading = ref(false);
const saving = ref(false);

const header = ref<ContractDocData>(emptyContractDoc());
const items = ref<ContractItemRow[]>([]);
const schedule = ref<ScheduleRow[]>([]);
const snapshot = ref('');

// ---------- справочники ----------
const indicatorList = computed<frontend.IIndicator[]>(() => meta.value?.indicator_list ?? []);
const indicatorById = (id: number | null) => indicatorList.value.find(i => i.id === id) ?? null;

// ---------- колонки ----------
const itemColumns = computed(() => makeItemColumns({
  nomenclature: () => meta.value?.contract_nomenclature_list ?? [],
  indicators: () => meta.value?.indicator_list ?? [],   // без indicatorsDetail
  editable: props.editable,
}));

// ---------- итоги и KPI: как в эталоне — ref + пересчёт по cell-changed ----------
const itemsTotalsRow = ref(computeItemTotals(items.value));
const scheduleTotalsRow = ref(computeScheduleTotals(schedule.value));
const totalWeight = ref(0);
const totalAmount = ref(0);

const recomputeItems = (): void => {
  itemsTotalsRow.value = computeItemTotals(items.value);
  totalWeight.value = itemsTotalsRow.value.netWeight;
  totalAmount.value = itemsTotalsRow.value.amount;
};
const recomputeSchedule = (): void => {
  scheduleTotalsRow.value = computeScheduleTotals(schedule.value);
};

watch(items, recomputeItems);
watch(schedule, recomputeSchedule);

// ---------- dirty ----------
const isDirty = computed(() =>
  serializeContractState(header.value, items.value, schedule.value) !== snapshot.value);

// ---------- загрузка ----------
const applyDoc = (doc: frontend.IReceiptContractDoc): void => {
  const st = docToState(doc);
  header.value = st.header;
  items.value = st.items;
  schedule.value = st.schedule;
  loadedDoc.value = doc;
  snapshot.value = serializeContractState(header.value, items.value, schedule.value);
};

const load = async (): Promise<void> => {
  const id = props.docId;
  if (!id) return;
  loading.value = true;
  try {
    const doc = await api.fetchReceiptContractDoc({ doc_id: id });
    if (id !== props.docId) return;   // контракт сменился — ответ не применяем
    applyDoc(doc);
  } catch (e) {
    console.error('Ошибка загрузки контракта:', e);
    ElMessage.error('Не удалось загрузить контракт');
  } finally {
    if (id === props.docId) loading.value = false;  // гасит только актуальный вызов
  }
};

onMounted(async () => {
  try {
    meta.value = await api.fetchReceiptContractMeta();
  } catch (e) {
    console.error('Ошибка загрузки справочников:', e);
    ElMessage.error('Не удалось загрузить справочники');
  }
  await load();
});

watch(() => props.docId, () => void load());

// ---------- строки ----------
const itemsGridRef = ref<DocGridApi<ContractItemRow> | null>(null);
const scheduleGridRef = ref<DocGridApi<ScheduleRow> | null>(null);

const addItem = (): void => {
  itemsGridRef.value?.appendRows([emptyItemRow()]);
  void nextTick(() => itemsGridRef.value?.focusCell(items.value.length - 1, 'nomenclatureId', true));
};

const addItems = (count = 1): void => {
  itemsGridRef.value?.appendRows(Array.from({ length: count }, () => emptyItemRow()));
  if (count === 1) {
    void nextTick(() => itemsGridRef.value?.focusCell(items.value.length - 1, 'nomenclatureId', true));
  }
};

const addScheduleItem = (): void => {
  // гейт: Enter и кнопка не добавляют строку поверх неполной (согласовано)
  if (!canAppendScheduleRow(schedule.value)) {
    ElMessage.warning('Заполните строки графика: дата отгрузки, вес и дата приёмки');
    return;
  }
  scheduleGridRef.value?.appendRows([emptyScheduleRow()]);
  void nextTick(() => scheduleGridRef.value?.focusCell(schedule.value.length - 1, 'shipmentDate', true));
};

const addScheduleItems = (count = 1): void => {
  if (!canAppendScheduleRow(schedule.value)) {
    ElMessage.warning('Заполните строки графика: дата отгрузки, вес и дата приёмки');
    return;
  }
  scheduleGridRef.value?.appendRows(Array.from({ length: count }, () => emptyScheduleRow()));
  if (count === 1) {
    void nextTick(() => scheduleGridRef.value?.focusCell(schedule.value.length - 1, 'shipmentDate', true));
  }
};


const confirmRemove = async (text: string): Promise<boolean> => {
  try {
    await ElMessageBox.confirm(text, 'Подтверждение', {
      type: 'warning', confirmButtonText: 'Удалить', cancelButtonText: 'Отмена',
    });
    return true;
  } catch { return false; }
};

const removeItems = async (): Promise<void> => {
  if (!(await confirmRemove('Удалить выбранные строки номенклатуры?'))) return;
  itemsGridRef.value?.removeSelectedRows();
};

const removeScheduleItems = async (): Promise<void> => {
  if (!(await confirmRemove('Удалить выбранные отгрузки?'))) return;
  scheduleGridRef.value?.removeSelectedRows();
};

const fillDownItems = (): void => {
  if (!itemsGridRef.value?.fillDown()) {
    ElMessage.info('Сначала отредактируйте ячейку — она станет источником');
  }
};
const fillDownSchedule = fillDownItems; // тот же механизм, другой грид

// ---------- правки ячеек ----------
const onItemCellChanged = (e: CellValueChangedEvent): void => {
  // смена показателя: значение приводим к границам и точности нового показателя
  if (e.colDef.field === 'indicatorId') {
    const row = e.data as ContractItemRow;
    const ind = indicatorById(row.indicatorId);
    if (ind && row.indicatorValue !== null) {
      let v = row.indicatorValue;
      if (v < ind.min_value) v = ind.min_value;
      if (v > ind.max_value) v = ind.max_value;
      row.indicatorValue = Number(v.toFixed(ind.value_precision));
      itemsGridRef.value?.getApi()?.refreshCells({ force: true, rowNodes: [e.node ?? undefined] });
    }
  }
  recomputeItems();
};

const onScheduleCellChanged = (e: CellValueChangedEvent): void => {
  // инвариант домена: правка даты отгрузки переставляет строку в календарном плане
  if (e.colDef.field === 'shipmentDate') {
    void nextTick(() => { schedule.value = sortScheduleRows([...schedule.value]); });
  }
  recomputeSchedule();
};

// ---------- создание номенклатуры из селекта (вариант Б) ----------
const createOpen = ref(false);
const creating = ref(false);
const createName = ref('');
let createCtx: CreateOptionContext | null = null;

const normalizeName = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

const createOption: CreateOptionFn = (name, ctx) => {
  const existing = (meta.value?.contract_nomenclature_list ?? [])
    .find(m => normalizeName(m.name) === normalizeName(name));
  if (existing) {
    ElMessage.info(`«${existing.name}» уже есть в справочнике — подставлено`);
    itemsGridRef.value?.setCellValue(ctx.rowId, ctx.colId, existing.id);
    return;
  }
  createName.value = name.trim();
  createCtx = ctx;
  createOpen.value = true;
};

const confirmCreate = async (): Promise<void> => {
  const name = createName.value.trim();
  if (!name) { ElMessage.warning('Укажите наименование'); return; }
  creating.value = true;
  try {
    const opt = await api.createReceiptContractNomenclature({ name });
    meta.value?.contract_nomenclature_list.push(opt);
    if (createCtx) {
      itemsGridRef.value?.setCellValue(createCtx.rowId, createCtx.colId, opt.id);
    }
    createOpen.value = false;
  } catch (e) {
    console.error('Ошибка создания номенклатуры:', e);
    ElMessage.error((e as Error)?.message ?? 'Не удалось создать номенклатуру');
  } finally {
    creating.value = false;
  }
};

// ---------- мастер заполнения и сдвига ----------
const fillOpen = ref(false);

const onFillApplied = ({ mode, rows: newRows }: { mode: 'append' | 'replace'; rows: ScheduleRow[] }): void => {
  schedule.value = sortScheduleRows(mode === 'replace' ? newRows : [...schedule.value, ...newRows]);
};

const onScheduleShift = ({ fromDate, days }: { fromDate: string; days: number }): void => {
  schedule.value = sortScheduleRows(shiftScheduleRows(schedule.value, fromDate, days));
};

// ---------- сохранение ----------
const save = async (): Promise<void> => {
  if (!header.value.docNumber.trim()) {
    ElMessage.error('Укажите номер контракта');
    return;
  }
  if (!header.value.docDate) {
    ElMessage.error('Укажите дату контракта');
    return;
  }
  if (hasIncompleteSchedule(schedule.value)) {
    ElMessage.error('В графике есть незаполненные строки — заполните дату отгрузки, вес и дату приёмки');
    return;
  }
  const bad = items.value.find(r => isFilledItemRow(r) && r.nomenclatureId === null);
  if (bad) {
    ElMessage.error('В номенклатуре есть строки без выбранной позиции');
    return;
  }
  saving.value = true;
  try {
    const payload = stateToPayload(header.value, items.value, schedule.value);
    const result = await api.saveReceiptContractDoc(payload);
    // фиксируем id в обоих местах — иначе повторный save пойдёт POST-дублем
    if (loadedDoc.value) loadedDoc.value.id = result.doc_id;
    header.value = { ...header.value, id: result.doc_id };
    snapshot.value = serializeContractState(header.value, items.value, schedule.value);
    ElMessage.success('Контракт сохранён');
    emit('saved', result.doc_id);
  } catch (e) {
    console.error('Ошибка сохранения контракта:', e);
    ElMessage.error((e as Error)?.message ?? 'Не удалось сохранить контракт');
  } finally {
    saving.value = false;
  }
};

// ---------- удаление документа ----------
const deleting = ref(false);

// удалять можно только сохранённый документ: у нового (props.docId = 0)
// удалять нечего, а после первого сохранения id живёт в loadedDoc
const canDelete = computed(() => Boolean(loadedDoc.value));

const removeDoc = async (): Promise<void> => {
  const id = loadedDoc.value?.id ?? 0;
  if (!id) return;

  // при несохранённых правках предупреждаем явно: откат их не вернёт
  const msg = isDirty.value
    ? 'В документе есть несохранённые изменения — они будут потеряны. Удалить документ?'
    : `Удалить документ контракта №${header.value.docNumber.trim() || id}?`;
  if (!(await confirmRemove(msg))) return;

  deleting.value = true;
  try {
    await api.deleteReceiptContractDoc({ doc_id: id });
    ElMessage.success('Документ удалён');
    emit('deleted', id);
  } catch (e) {
    console.error('Ошибка удаления документа:', e);
    ElMessage.error((e as Error)?.message ?? 'Не удалось удалить документ');
  } finally {
    deleting.value = false;
  }
};

// ---------- реакция на факт отгрузки ----------
// Пока факт живёт в собственном компоненте, карточке от него ничего не нужно.
// Якорь для будущего KPI «Получено, кг» / «В пути, кг» в шапке: компонент
// сообщает о сохранении/удалении отгрузки — здесь пересчитать KPI.
const onFactChanged = (): void => {
  // placeholder: KPI факта появится следующей итерацией
};


const revert = (): void => {
  if (loadedDoc.value) applyDoc(loadedDoc.value);
};

defineExpose({ reload: load });
</script>

<style scoped>
.contract-card {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
  background: #faf7f2;               /* фирменный фон панели */
  border-radius: 12px;
  padding: 24px 28px;
}

/* шапка */
.head-caption {
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--el-text-color-secondary);
}
.head-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 4px;
}
.doc-number { max-width: 380px; }
.doc-number :deep(.el-input__inner) { font-size: 26px; font-weight: 700; }
.status-select { width: 180px; }
.head-actions { margin-left: auto; display: flex; gap: 8px; align-items: center; }

.parties { display: flex; flex-wrap: wrap; gap: 16px 24px; margin-top: 8px; }
.party { display: flex; flex-direction: column; gap: 4px; flex: 1; min-width: 220px; }
.party-date { flex: 0 0 auto; }
.field-label { font-size: 12px; color: var(--el-text-color-secondary); }

/* ключевые цифры: белая карточка, разделители между колонками */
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
.kpi-value small { font-size: 14px; font-weight: 500; color: var(--el-text-color-secondary); }

/* секции — белые карточки на бежевой панели, как в эталоне */
.card-section {
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  padding: 20px;
}
.section-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.section-title { font-weight: 600; color: var(--el-text-color-primary); }
.section-tools { display: flex; align-items: center; gap: 10px; }

/* гриды: высоты вместо el-table max-height, flex-контейнер под DocGrid */
.grid-box {
  height: 480px;                     /* как max-height таблицы номенклатуры */
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.grid-box-schedule { height: 320px; } /* как max-height графика */
</style>
