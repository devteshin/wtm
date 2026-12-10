<!-- src/components/ReceiptContractCard.vue -->
<template>
  <div class="contract-card" v-loading="loading">
    <!-- шапка -->
    <header class="card-head">
      <div class="head-caption">Паспорт контракта</div>

      <div class="head-row">
        <el-input v-model="form.doc_number" class="doc-number" placeholder="Номер контракта" />
        <el-select v-model="form.status_id" class="status-select" placeholder="Статус">
          <el-option v-for="s in meta?.contract_status_list ?? []" :key="s.id" :label="s.name" :value="s.id" />
        </el-select>
        <!-- действия: всегда на виду, состояние то же, что было в футере -->
        <div class="head-actions">
          <el-button type="primary" :disabled="!isDirty" :loading="saving" @click="save">Сохранить</el-button>
          <el-button :disabled="!isDirty" @click="revert">Отменить</el-button>
        </div>
      </div>

      <div class="parties">
        <div class="party">
          <span class="field-label">Поставщик</span>
          <el-select v-model="form.supplier_id" filterable placeholder="Поставщик">
            <el-option v-for="s in meta?.supplier_list ?? []" :key="s.id" :label="s.name" :value="s.id" />
          </el-select>
        </div>
        <div class="party">
          <span class="field-label">Производитель</span>
          <el-select v-model="form.manufacturer_id" filterable placeholder="Производитель">
            <el-option v-for="s in meta?.manufacturer_list ?? []" :key="s.id" :label="s.name" :value="s.id" />
          </el-select>
        </div>
        <div class="party party-date">
          <span class="field-label">Дата документа</span>
          <el-date-picker v-model="form.doc_date" type="date" :clearable="false"
                          format="DD.MM.YYYY" value-format="YYYY-MM-DD" placeholder="—" />
        </div>
      </div>
    </header>

    <!-- ключевые цифры: карточка с вертикальными разделителями, как в демо -->
    <div class="kpis">
      <div class="kpi">
        <span class="kpi-label">Сумма контракта</span>
        <span class="kpi-value">{{ formatCell(totalAmount, 'money') }} <small>₽</small></span>
      </div>
      <div class="kpi">
        <span class="kpi-label">Позиций</span>
        <span class="kpi-value">{{ form.doc_items.length }}</span>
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
        <el-button v-if="editable" :icon="Plus" @click="addItem">Добавить строку</el-button>
      </div>
      <div class="table-wrapper">
        <el-table ref="tableRef" :data="form.doc_items" show-summary :summary-method="getSummary"
                  max-height="480" scrollbar-always-on empty-text="Строки не добавлены">
            <el-table-column label="Материал" prop="contract_nomenclature_id" min-width="260" show-overflow-tooltip>
            <template #default="{ row }">
                <el-select v-if="editable" v-model="row.contract_nomenclature_id" placeholder="—" filterable style="width: 100%">
                <el-option v-for="m in meta?.contract_nomenclature_list ?? []" :key="m.id" :label="m.name" :value="m.id" />
                </el-select>
                <span v-else>{{ materialName(row.contract_nomenclature_id) }}</span>
            </template>
            </el-table-column>

            <el-table-column label="Показатель" prop="indicator_id" width="140">
            <template #default="{ row }">
                <el-select v-if="editable" v-model="row.indicator_id" placeholder="—" filterable
                            style="width: 100%" @change="onIndicatorChanged(row as EditableItem)">
                <el-option v-for="ind in indicatorList" :key="ind.id" :label="ind.code" :value="ind.id" />
                </el-select>
                <span v-else>{{ indicatorCode(row.indicator_id) }}</span>
            </template>
            </el-table-column>

            <el-table-column label="Значение" prop="indicator_value" width="140" align="right">
            <template #default="{ row }">
                <div v-if="editable" class="value-cell">
                <el-input-number v-model="row.indicator_value" class="value-input"
                                :controls="false"
                                :precision="precisionOf(row.indicator_id)"
                                :step="stepOf(row.indicator_id)"
                                :min="minOf(row.indicator_id)" :max="maxOf(row.indicator_id)" />
                <span class="value-unit">{{ unitOf(row.indicator_id) }}</span>
                </div>
                <span v-else class="cell-value">{{ formatCell(row.indicator_value, 'value') }} {{ unitOf(row.indicator_id) }}</span>
            </template>
            </el-table-column>

            <el-table-column label="Количество, кг" prop="net_weight" width="140" align="right">
            <template #default="{ row }">
                <el-input-number v-if="editable" v-model="row.net_weight" class="num-input"
                                :controls="false" :precision="WEIGHT_PRECISION" :min="0" />
                <span v-else class="cell-value">{{ formatCell(row.net_weight, 'weight') }}</span>
            </template>
            </el-table-column>

            <el-table-column label="Цена, ₽/кг" prop="price" width="130" align="right">
            <template #default="{ row }">
                <el-input-number v-if="editable" v-model="row.price" class="num-input"
                                :controls="false" :precision="PRICE_PRECISION" :min="0" :step="0.01" />
                <span v-else class="cell-value">{{ formatCell(row.price, 'money') }}</span>
            </template>
            </el-table-column>

            <el-table-column label="Стоимость, ₽" prop="amount" width="140" align="right">
            <template #default="{ row }">
                <span class="cell-value strong">{{ formatCell(amountOf(row as EditableItem), 'money') }}</span>
            </template>
            </el-table-column>

            <el-table-column v-if="editable" label="" width="60" align="center" fixed="right">
            <template #default="{ row }">
                <el-tooltip content="Удалить строку" placement="top">
                <el-button :icon="Delete" circle type="danger" plain tabindex="-1"
                            @click="removeItem(row as EditableItem)" />
                </el-tooltip>
            </template>
            </el-table-column>
        </el-table>
      </div>
    </section>

    <!-- график поставок: таблица партий вместо двух дат -->
    <section class="card-section">
      <div class="section-head">
        <span class="section-title">График поставок</span>
        <el-button v-if="editable" :icon="Plus" @click="addScheduleItem">Добавить отгрузку</el-button>
      </div>
      <div class="table-wrapper">
        <el-table ref="scheduleTableRef" :data="form.schedule" show-summary
                  :summary-method="getScheduleSummary" scrollbar-always-on max-height="320"
                  empty-text="Отгрузки не запланированы">
          <el-table-column label="Отгрузка" prop="shipment_date" min-width="160">
            <template #default="{ row }">
              <el-date-picker v-if="editable" v-model="row.shipment_date" type="date"
                              :clearable="false" format="DD.MM.YYYY" value-format="YYYY-MM-DD"
                              placeholder="—" style="width: 100%" />
              <span v-else>{{ formatDateShort(row.shipment_date) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="Вес, кг" prop="net_weight" width="140" align="right">
            <template #default="{ row }">
              <el-input-number v-if="editable" v-model="row.net_weight" class="num-input"
                              :controls="false" :precision="WEIGHT_PRECISION" :min="0" />
              <span v-else class="cell-value">{{ formatCell(row.net_weight, 'weight') }}</span>
            </template>
          </el-table-column>
          <el-table-column label="Приход" prop="receipt_date" min-width="160">
            <template #default="{ row }">
              <el-date-picker v-if="editable" v-model="row.receipt_date" type="date"
                              :clearable="false" format="DD.MM.YYYY" value-format="YYYY-MM-DD"
                              placeholder="—" style="width: 100%" />
              <span v-else>{{ formatDateShort(row.receipt_date) }}</span>
            </template>
          </el-table-column>
          <el-table-column v-if="editable" label="" width="60" align="center" fixed="right">
            <template #default="{ row }">
              <el-tooltip content="Удалить отгрузку" placement="top">
                <el-button :icon="Delete" circle type="danger" plain tabindex="-1"
                          @click="removeScheduleItem(row as EditableScheduleItem)" />
              </el-tooltip>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </section>

  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { ElMessage, ElMessageBox, type TableInstance } from 'element-plus';
import { Plus, Delete } from '@element-plus/icons-vue';
import { formatTwoDecimal, formatInteger, formatHighPrecision  } from '@/utils/numberFormat';
import { formatDateShort } from '@/utils/dateFormat';
import useApplicationStore from '@/store';

const appStore = useApplicationStore();
const api = appStore.api;


/* import {
  fetchReceiptContractMeta,
  fetchReceiptContractDoc,
  saveReceiptContractDoc,
} from '@/apiReceiptContract';
 */
// docId опционален: страницу паспорта можно открыть без выбора контракта
const props = withDefaults(
  defineProps<{ docId?: number; editable?: boolean }>(),
  { docId: 0, editable: true },
);
const emit = defineEmits<{ (e: 'saved', docId: number): void }>();

const WEIGHT_PRECISION = 0; // кг
const PRICE_PRECISION = 2;
const SUMMARY_PROPS = ['net_weight', 'amount'];
const SCHEDULE_SUMMARY_PROPS = ['net_weight'];

const formatters: Record<string, (v: unknown) => string> = {
  money: (v) => (v == null || v === '' ? '—' : formatTwoDecimal(Number(v))),
  weight: (v) => (v == null || v === '' ? '—' : formatInteger(Number(v))),
  value: (v) => (v == null || v === '' ? '—' : formatHighPrecision(Number(v))),
};

// шаг ввода = цене последнего разряда значения показателя
const stepOf = (id: number | null): number => 10 ** -(indicatorById(id)?.value_precision ?? 2);

const getSummary = ({ columns }: { columns: Array<{ property?: string }> }): string[] =>
  columns.map((column, index) => {
    if (index === 0) return 'Итого';
    const prop = column.property;
    if (!prop || !SUMMARY_PROPS.includes(prop)) return '';

    const values = form.value.doc_items.map(r =>
      Number(prop === 'amount' ? amountOf(r) : (r as Record<string, unknown>)[prop] ?? 0));
    if (values.some((v: number) => Number.isNaN(v))) return '';

    const total = values.reduce((acc: number, v: number) => acc + v, 0);
    return formatCell(total, prop === 'net_weight' ? 'weight' : 'money');
});

const getScheduleSummary = ({ columns }: { columns: Array<{ property?: string }> }): string[] =>
  columns.map((column, index) => {
    if (index === 0) return 'Итого';
    const prop = column.property;
    if (!prop || !SCHEDULE_SUMMARY_PROPS.includes(prop)) return '';
    const values = form.value.schedule.map(r => Number(r.net_weight ?? 0));
    if (values.some((v: number) => Number.isNaN(v))) return '';
    return formatCell(values.reduce((acc: number, v: number) => acc + v, 0), 'weight');
  });

const formatCell = (value: unknown, type?: string): string =>
  type ? (formatters[type]?.(value) ?? String(value ?? '—')) : String(value ?? '—');


type EditableItem = {
  rowKey: string;
  contract_nomenclature_id: number | null;
  indicator_id: number | null;
  indicator_value: number | null;
  net_weight: number | null;
  price: number | null;
};

type EditableScheduleItem = {
  rowKey: string;
  shipment_date: string | null;
  net_weight: number | null;
  receipt_date: string | null;
};

type EditableDoc = {
  id: number;
  doc_number: string;
  doc_date: string | null;
  supplier_id: number | null;
  manufacturer_id: number | null;
  status_id: number | null;
  doc_items: EditableItem[];
  schedule: EditableScheduleItem[];
};

const meta = ref<frontend.IReceiptContratMeta | null>(null);
const loadedDoc = ref<frontend.IReceiptContractDoc | null>(null);
const loading = ref(false);
const saving = ref(false);
const tableRef = ref<TableInstance>();
const scheduleTableRef = ref<TableInstance>();  
let rowSeq = 0;

const form = ref<EditableDoc>({
  id: 0, doc_number: '', doc_date: null,
  supplier_id: null, manufacturer_id: null, status_id: null,
  doc_items: [], schedule: [],
});
const snapshot = ref('');

// ---------- справочники ----------
const indicatorList = computed<frontend.IIndicator[]>(() =>
  meta.value?.indicator_list ?? []);
  
const indicatorById = (id: number | null) =>
  indicatorList.value.find(i => i.id === id) ?? null;

const unitOf = (id: number | null): string => indicatorById(id)?.measurement_unit ?? '';
const precisionOf = (id: number | null): number | undefined => indicatorById(id)?.value_precision;
const minOf = (id: number | null): number | undefined => indicatorById(id)?.min_value;
const maxOf = (id: number | null): number | undefined => indicatorById(id)?.max_value;
const indicatorCode = (id: number | null): string => indicatorById(id)?.code ?? '—';
const materialName = (id: number | null): string =>
  meta.value?.contract_nomenclature_list.find(m => m.id === id)?.name ?? '—';

// смена показателя: значение приводим к границам и точности нового показателя
const onIndicatorChanged = (row: EditableItem): void => {
  const ind = indicatorById(row.indicator_id);
  if (!ind || row.indicator_value === null) return;
  let v = row.indicator_value;
  if (v < ind.min_value) v = ind.min_value;
  if (v > ind.max_value) v = ind.max_value;
  row.indicator_value = Number(v.toFixed(ind.value_precision));
};

// ---------- расчетные значения ----------
const amountOf = (row: EditableItem): number =>
  (row.net_weight ?? 0) * (row.price ?? 0);

const totalWeight = computed(() =>
  form.value.doc_items.reduce((s, r) => s + (r.net_weight ?? 0), 0));
const totalAmount = computed(() =>
  form.value.doc_items.reduce((s, r) => s + amountOf(r), 0));


// ---------- dirty-состояние ----------
// сериализуем без rowKey: он технический и в сравнении не участвует
const serialize = (f: EditableDoc): string => JSON.stringify([
  f.doc_number, f.doc_date,
  f.supplier_id, f.manufacturer_id, f.status_id,
  f.doc_items.map(i => [i.contract_nomenclature_id, i.indicator_id, i.indicator_value, i.net_weight, i.price]),
  f.schedule.map(i => [i.shipment_date, i.net_weight, i.receipt_date]),
]);

const isDirty = computed(() => serialize(form.value) !== snapshot.value);

// ---------- загрузка ----------
const mapFromDoc = (doc: frontend.IReceiptContractDoc): void => {
  form.value = {
    id: doc.id,
    doc_number: doc.doc_number,
    doc_date: doc.doc_date,
    supplier_id: doc.supplier_id,
    manufacturer_id: doc.manufacturer_id,
    status_id: doc.status_id,
    doc_items: doc.doc_items.map(it => ({ rowKey: `db-${rowSeq++}`, ...it })),
    schedule: doc.schedule.map(it => ({ rowKey: `sch-${rowSeq++}`, ...it })),
  };
  snapshot.value = serialize(form.value);
};

const load = async (): Promise<void> => {
  const id = props.docId;
  if (!id) return;
  loading.value = true;
  try {
    const doc = await api.fetchReceiptContractDoc({ doc_id: id });
    if (id !== props.docId) return;   // контракт сменился — ответ не применяем
    loadedDoc.value = doc;
    mapFromDoc(doc);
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
  await nextTick();
  relayout();
});

watch(() => props.docId, () => void load());

// ---------- строки ----------
const addItem = (): void => {
  form.value.doc_items.push({
    rowKey: `new-${++rowSeq}`,
    contract_nomenclature_id: null, indicator_id: null,
    indicator_value: null, net_weight: null, price: null,
  });
  nextTick(relayout);
};
const addScheduleItem = (): void => {
  form.value.schedule.push({
    rowKey: `sch-${++rowSeq}`, shipment_date: null, net_weight: null, receipt_date: null,
  });
  nextTick(relayout);
};

// общий confirm для двух таблиц
const confirmRemove = async (text: string): Promise<boolean> => {
  try {
    await ElMessageBox.confirm(text, 'Подтверждение', {
      type: 'warning', confirmButtonText: 'Удалить', cancelButtonText: 'Отмена',
    });
    return true;
  } catch { return false; }
};

const removeItem = async (row: EditableItem): Promise<void> => {
  if (!(await confirmRemove('Удалить строку номенклатуры?'))) return;
  form.value.doc_items = form.value.doc_items.filter(r => r.rowKey !== row.rowKey);
  nextTick(relayout);
};

const removeScheduleItem = async (row: EditableScheduleItem): Promise<void> => {
  if (!(await confirmRemove('Удалить отгрузку?'))) return;
  form.value.schedule = form.value.schedule.filter(r => r.rowKey !== row.rowKey);
  nextTick(relayout);
};

// ---------- сохранение ----------
const toPayload = (): frontend.IReceiptContractSavePayload => ({
  id: form.value.id,
  doc_number: form.value.doc_number,
  doc_date: form.value.doc_date ?? '',
  supplier_id: form.value.supplier_id ?? 0,
  manufacturer_id: form.value.manufacturer_id ?? 0,
  status_id: form.value.status_id ?? 0,
  doc_items: form.value.doc_items.map(i => ({
    contract_nomenclature_id: i.contract_nomenclature_id ?? 0,
    indicator_id: i.indicator_id ?? 0,
    indicator_value: i.indicator_value ?? 0,
    net_weight: i.net_weight ?? 0,
    price: i.price ?? 0,
  })),
  schedule: form.value.schedule.map(i => ({
    shipment_date: i.shipment_date,
    net_weight: i.net_weight ?? 0,
    receipt_date: i.receipt_date,
  })),
});

const save = async (): Promise<void> => {
  saving.value = true;
  try {
    const result = await api.saveReceiptContractDoc(toPayload());
    // фиксируем назначенный id в обоих местах:
    // loadedDoc — чтобы refetch/сверки видели актуальный документ,
    // form.id — чтобы следующий save пошёл как PUT, а не POST-дубль
    if (loadedDoc.value) loadedDoc.value.id = result.doc_id;
    form.value.id = result.doc_id;
    snapshot.value = serialize(form.value);
    ElMessage.success('Контракт сохранён');
    emit('saved', result.doc_id);
  } catch (e) {
    console.error('Ошибка сохранения контракта:', e);
    ElMessage.error((e as Error)?.message ?? 'Не удалось сохранить контракт');
  } finally {
    saving.value = false;
  }
};

const revert = (): void => {
  if (loadedDoc.value) mapFromDoc(loadedDoc.value);
};

// ---------- layout таблицы (раздел 3 гайда) ----------
const relayout = (): void => {
  tableRef.value?.doLayout();
  scheduleTableRef.value?.doLayout();
};

let resizeTimer: ReturnType<typeof setTimeout>;
const onResize = (): void => { clearTimeout(resizeTimer); resizeTimer = setTimeout(relayout, 150); };
window.addEventListener('resize', onResize);
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize);
  clearTimeout(resizeTimer);
});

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

/* секции — белые карточки на бежевой панели, как в демо */
.card-section {
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  padding: 20px;
}
.section-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.section-title { font-weight: 600; color: var(--el-text-color-primary); }
.table-wrapper { min-width: 0; }

/* таблица: эталон borderless из раздела 4, высоты — только через переменную */
:deep(.el-table) {
  --el-input-height: 36px;
  --el-table-border-color: var(--el-border-color-lighter);
}
:deep(.el-table .el-table__cell) { padding: 4px 8px; }
:deep(.el-table .el-input__wrapper) { box-shadow: none; background: transparent; }
:deep(.el-table .el-input:not(.is-disabled) .el-input__wrapper:hover) {
  box-shadow: 0 0 0 1px var(--el-border-color) inset; background: #fff;
}
:deep(.el-table .el-input:not(.is-disabled) .el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1.5px var(--el-color-primary) inset; background: #fff;
}
:deep(.el-table .el-select__wrapper) {
  box-shadow: none; background: transparent;
  min-height: var(--el-input-height, 36px);
}
:deep(.el-table .el-select__wrapper.is-hovering:not(.is-disabled)) {
  box-shadow: 0 0 0 1px var(--el-border-color) inset; background: #fff;
}
:deep(.el-table .el-select__wrapper.is-focused) {
  box-shadow: 0 0 0 1.5px var(--el-color-primary) inset; background: #fff;
}
/* числа в ячейках — вправо; выравнивание по краю колонки с сохранением «воздуха»:
   обёртка растягивается на паддинг ячейки, внутри неё остаётся 8px */
:deep(.el-table .num-input .el-input__inner) { text-align: right; }
:deep(.el-table .num-input .el-input__wrapper) {
  padding: 0 8px;
  margin: 0 -8px;
}
:deep(.el-table .value-input .el-input__inner) { text-align: right; }
:deep(.el-table .value-input .el-input__wrapper) {
  padding: 0 8px;
  margin-right: -8px;
}

.num-input, .value-input { width: 100%; }

/* значение показателя: число + единица измерения из IIndicator */
.value-cell { display: flex; align-items: center; gap: 6px; min-width: 0; }
.value-unit { color: var(--el-text-color-secondary); font-size: 12px; white-space: nowrap; }

.cell-value { display: block; width: 100%; text-align: right; }
.strong { font-weight: 600; }

.card-actions { display: flex; gap: 8px; }
</style>
