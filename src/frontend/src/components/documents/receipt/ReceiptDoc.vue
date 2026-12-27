<!-- src/components/documents/receipt/ReceiptDoc.vue -->
<template>
  <div class="receipt-doc">
    <el-splitter class="doc-split">
      <el-splitter-panel class="left-panel" min-size="30">
        <DocTableToolbar
          :selected-count="gridRef?.selectedCount ?? 0"
          :fill-drawer-size="fillDrawerSize"
          @add-row="addRowAndFocus"
          @add-rows="addRowsAndFocus"
          @remove-selected="removeSelected"
          @fill-down="fillDown"
        >
          <template #fill-panel="{ close }">
            <SeriesFillPanel
              :material-options="fillMaterialOptions"
              :material-options-loading="materialsLoading"
              :materials-limited="opMaterials != null && !useAllMaterials"
              :operation-id="doc.operationId"
              :occupied-ranges="occupiedRanges"
              :show-operation-hint="doc.docType === DOC_TYPE_PRODUCTION"
              :create-material="(name) => runCreate('material', name, () => {})"
              @fill="onFillSeries($event); close()"
              @use-all-materials="useAllMaterials = true"
              @material-picked="onMaterialPicked"
              @refresh-occupied="refreshOccupied"
            />
          </template>

        </DocTableToolbar>

          <DocGrid ref="gridRef" v-model:rows="rows" :columns="cols"
                  :totals-row="totalsRow" :create-row="emptyRow"
                   :on-create-option="createOption"
                  @cell-changed="onCellChanged" />

      </el-splitter-panel>

      <el-splitter-panel class="right-panel" size="600px" min-size="30">
        <DocHeaderForm v-model="doc" :fields="fields">
          <template #actions>
            <div class="form-actions">
              <el-button @click="onBackToJournal">К журналу</el-button>
              <el-button @click="onOpen">Открыть</el-button>
              <el-button type="primary" :loading="saving" @click="onSave">Сохранить</el-button>
              <el-button @click="onClear">Очистить</el-button>
              <el-button type="danger" plain @click="onDeleteDoc">Удалить</el-button>
            </div>

            <el-checkbox v-if="doc.docType === DOC_TYPE_PRODUCTION" v-model="useNextOpFlag" class="next-op-flag">
              Управлять передачей на следующий этап
            </el-checkbox>

          </template>
        </DocHeaderForm>
      </el-splitter-panel>
    </el-splitter>

    <el-dialog v-model="pickOpen" title="Выберите документ" width="660px">
      <el-table
        :data="pickDocs ?? []"
        @row-click="onPickRow"
        highlight-current-row
        style="cursor: pointer"
      >
        <el-table-column prop="doc_number" label="Номер" width="140" />
        <el-table-column label="Дата" width="100">
          <template #default="{ row }">{{ new Date(row.doc_date).toLocaleDateString('ru-RU') }}</template>
        </el-table-column>
        <el-table-column label="Поставщик">
          <template #default="{ row }">{{ nameOf('suppliers', row.supplier_id) }}</template>
        </el-table-column>
        <el-table-column label="Склад-поставщик">
          <template #default="{ row }">{{ nameOf('supplierWhs', row.stock_from) }}</template>
        </el-table-column>
        <el-table-column label="Операция">
          <template #default="{ row }">{{ nameOf('operations', row.operation_id) }}</template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <!-- создание материала из редактора ячейки -->
    <el-dialog :model-value="createDialogOpen" :title="createKinds[createKind].title" width="420px"
              @update:model-value="(v: boolean) => { if (!v) finishCreate(null); }">
      <el-input v-model="createName" placeholder="Наименование" @keyup.enter="onConfirmCreate" />
      <template #footer>
        <el-button @click="finishCreate(null)">Отмена</el-button>
        <el-button type="primary" :loading="creating" @click="onConfirmCreate">Создать</el-button>
      </template>
    </el-dialog>


  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import type { CellValueChangedEvent } from 'ag-grid-community';
import DocGrid from '@/components/doc-grid/DocGrid.vue';
import DocHeaderForm from '@/components/doc/DocHeaderForm.vue';
import DocTableToolbar from '@/components/doc-grid/DocTableToolbar.vue';
import SeriesFillPanel from './fill/SeriesFillPanel.vue';
import {
  columns, headerFields, emptyRow, createDoc, validateDoc,
  type ReceiptRow, type ReceiptDocData, nameOf,
  ReceiptDocType, DOC_TYPE_SUPPLIER, DOC_TYPE_PRODUCTION
} from './receipt.config';
import type { DocGridApi, CreateOptionContext, CreateOptionFn } from '@/components/doc-grid/types';
import {
  type SeriesFillPayload, type NumRange,
  mergeRanges,
  rangesFromRows,
} from '@/components/documents/shared/fill-panel';
import { provide } from 'vue';
import { DOC_OPTIONS } from '@/components/doc/options';
import { useReceiptMetaStore, type MetaKey } from '@/storeReceiptMeta.js';
import { docToState, stateToPayload } from './receipt.mapping';
import useApplicationStore from '@/store';
import { ApiRequestError } from "@/api";
import type { ReceiptKind } from '@/components/documents/journal/journal.types.js';

const meta = useReceiptMetaStore();
const appStore = useApplicationStore();
const api = appStore.api;

const props = defineProps<{
  kind: ReceiptKind;
  docId: number | null;    // null = новый документ
  lockType?: boolean;
  presetWarehouseId?: number;
  presetOperationId?: number;
}>();

const emit = defineEmits<{
  (e: 'closed', targetKind?: ReceiptKind): void;
  (e: 'saved', kind: ReceiptKind): void;
}>();

const kindToType: Record<ReceiptKind, ReceiptDocType> = {
  supplier: DOC_TYPE_SUPPLIER,
  production: DOC_TYPE_PRODUCTION,
};

const kindOfType: Record<ReceiptDocType, ReceiptKind> = {
  [DOC_TYPE_SUPPLIER]: 'supplier',
  [DOC_TYPE_PRODUCTION]: 'production',
};


const docType = kindToType[props.kind];   // константа, kind фиксирован ремоунтом

const useNextOpFlag = ref(false);

const doc = ref<ReceiptDocData>({
  ...createDoc(docType),
  warehouseId: props.presetWarehouseId ?? null,
  operationId: props.presetOperationId ?? null,
});

const fields = computed(() => headerFields(doc.value, {
  lockType: props.lockType,
  lockOperation: props.presetOperationId != null,
  lockWarehouse: props.presetWarehouseId != null,
  onCreateOperation: (name) => runCreate('operation', name, () => {}),
}));
const cols = computed(() => columns(doc.value.docType));

provide(DOC_OPTIONS, (key) => meta.options(key as MetaKey));

// ---------- табличная часть: зеркало DocGrid через v-model ----------
const rows = ref<ReceiptRow[]>([]);
const gridRef = ref<DocGridApi<ReceiptRow> | null>(null);

// ---------- итоги: предметная часть, DocGrid только рисует ----------
const totalsRow = ref({ materialKind: 'Количество: 0', gross: 0, net: 0 });

const onFillSeries = (p: SeriesFillPayload): void => {
  const firstIdx = rows.value.length;
  const newRows = Array.from({ length: p.count }, (_, i) => ({
    ...emptyRow(),
    tareNum: p.startNumber + i,
    material: p.material,
    materialKind: p.materialKind ? [...p.materialKind] : null,
    materialGroup: p.materialGroup,
    tareKind: p.tareKind,
  }));
  gridRef.value?.appendRows(newRows);
  void nextTick(() => gridRef.value?.focusCell(firstIdx, 'gross', true));
};

/** нетто — расчётное: брутто минус вес тары вида тары строки */
function recomputeNet(r: ReceiptRow): void {
  const tw = r.tareKind != null ? (tareWeightById.value.get(r.tareKind) ?? null) : null;
  r.net = r.gross != null && tw != null
    ? r.gross - tw
    : null;
}

const onCellChanged = (info: CellValueChangedEvent): void => {
  const field = info.colDef.field ?? info.colDef.colId;
  const weightTouched = field === 'gross' || field === 'tareKind' || field === 'net';
  if (weightTouched) recomputeNet(info.data as ReceiptRow);
  recomputeTotals();
  if (weightTouched) {
    gridRef.value?.getApi()?.refreshCells({
      rowNodes: info.node ? [info.node] : undefined,
      columns: ['net'],
      force: true,
    });
  }
};

const recomputeTotals = (): void => {
  let gross = 0, net = 0;
  for (const r of rows.value) {
    gross += r.gross ?? 0;
    net += r.net ?? 0;
  }
  totalsRow.value = {
    materialKind: `Количество: ${rows.value.length}`,
    gross, net,
  };
};

watch(rows, recomputeTotals);   // структурные изменения (update:rows)
                                // правки ячеек (в т.ч. протягивание) приходят @cell-changed

/** docType меняется программно (загрузка/очистка документа) — watch не реагирует */
let applyingDoc = false;
let revertingType = false;

watch(() => doc.value.docType, async (newType, oldType) => {
  if (applyingDoc || revertingType) return;
  if (newType === oldType) return;

  // новый документ — тихая чистка чужих реквизитов, как было
  if (doc.value.id == null) {
    cleanupRequisites(newType);
    return;
  }

  // существующий — подтверждение с честным предупреждением
  try {
    await ElMessageBox.confirm(
      'Тип документа изменён. Реквизиты прежнего типа (поставщик/операция и пр.) будут очищены при сохранении. Продолжить?',
      'Смена типа документа',
      { confirmButtonText: 'Изменить', cancelButtonText: 'Оставить прежний', type: 'warning' },
    );
  } catch {
    revertingType = true;
    doc.value.docType = oldType;   // отказ — откат селекта
    void nextTick(() => { revertingType = false; });
    return;
  }
  cleanupRequisites(newType);
});

/** чистка реквизитов, не относящихся к новому типу */
function cleanupRequisites(t: ReceiptDocType): void {
  if (t === DOC_TYPE_PRODUCTION) {
    doc.value.supplierId = null;
    doc.value.supplierWhId = null;
    doc.value.vehicle = ''; doc.value.brand = ''; doc.value.driver = '';
  } else {
    doc.value.operationId = null;
    useNextOpFlag.value = false;   // колонка запрета вне контекста типа «поставщик»
  }
}

// XOR: заполнили одно — второе очищается (только в новом документе)
watch(() => doc.value.supplierId,   (v) => {
  if (doc.value.id != null) return;
  if (v != null) doc.value.supplierWhId = null;
});
watch(() => doc.value.supplierWhId, (v) => {
  if (doc.value.id != null) return;
  if (v != null) doc.value.supplierId = null;
});

watch(useNextOpFlag, (v) => {
  gridRef.value?.getApi()?.setColumnsVisible(['nextOperationFlag'], v);
});

// --- создание материала из редактора ячейки ---

type CreateKind = 'material' | 'operation';

const createKinds: Record<CreateKind, {
  title: string;
  options: () => { id: number; name: string }[];
  add: (id: number, name: string) => void;
  create: (name: string) => Promise<number>;
}> = {
  material: {
    title: 'Новый материал',
    options: () => meta.options('materials'),
    add: (id, name) => meta.addMaterial({ id, name }),
    create: (name) => api.createMaterial({ name }),
  },
  operation: {
    title: 'Новая операция',
    options: () => meta.options('operations'),
    add: (id, name) => meta.addOperation({ id, name }),
    create: (name) => api.createOperation({ name }),   
  },
};

const createDialogOpen = ref(false);
const creating = ref(false);
const createKind = ref<CreateKind>('material');
const createName = ref('');
let createApply: ((id: number) => void) | null = null;
let createResolve: ((id: number | null) => void) | null = null;

const normalizeName = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** дубликат → подстановка; иначе диалог → API → справочник → поле. Резолвится id или null */
function runCreate(kind: CreateKind, name: string,
                   apply: (id: number) => void): Promise<number | null> {
  const clean = name.trim();
  if (!clean) return Promise.resolve(null);
  const cfg = createKinds[kind];
  const dup = cfg.options().find((o) => normalizeName(o.name) === normalizeName(clean));
  if (dup) {
    ElMessage.info(`«${dup.name}» уже есть в справочнике — подставлено`);
    apply(dup.id);
    return Promise.resolve(dup.id);
  }
  createKind.value = kind;
  createName.value = clean;
  createApply = apply;
  return new Promise((resolve) => {
    createResolve = resolve;
    createDialogOpen.value = true;
  });
}

async function onConfirmCreate(): Promise<void> {
  const name = createName.value.trim();
  if (!name) { ElMessage.warning('Укажите наименование'); return; }
  const cfg = createKinds[createKind.value];

  const dup = cfg.options().find((o) => normalizeName(o.name) === normalizeName(name));
  if (dup) {
    ElMessage.info(`«${dup.name}» уже есть в справочнике — подставлено`);
    createApply?.(dup.id);
    finishCreate(dup.id);
    return;
  }

  creating.value = true;
  try {
    const id = await cfg.create(name);
    cfg.add(id, name);
    createApply?.(id);
    finishCreate(id);
  } catch (e) {
      console.error('Ошибка создания:', e);
      if (e instanceof ApiRequestError && e.status === 409) {
          ElMessage.warning(e.message);   // имя занято «пробой» — остаёмся в диалоге
          return;
      }
      ElMessage.error(e instanceof Error ? e.message : 'Не удалось создать запись');
  } finally {
    creating.value = false;
  }
}

/** закрытие диалога в любом сценарии — отдаём результат ожидавшей стороне */
function finishCreate(id: number | null): void {
  const resolve = createResolve;
  createResolve = null;
  createApply = null;
  createDialogOpen.value = false;
  resolve?.(id);
}

const createOption: CreateOptionFn = (name, ctx) => {
  void runCreate('material', name, (id) => {
    const node = gridRef.value?.getApi()?.getRowNode(ctx.rowId);
    if (node) gridRef.value?.setCellValue(ctx.rowId, ctx.colId, id);
  });
};



const addRowAndFocus = (): void => {
  gridRef.value?.appendRows([emptyRow()]);
  void nextTick(() => gridRef.value?.focusCell(rows.value.length - 1, 'gross', true));
};

const addRowsAndFocus = (count = 1): void => {
  gridRef.value?.appendRows(Array.from({ length: count }, () => emptyRow()));
  if (count === 1) {
    void nextTick(() => gridRef.value?.focusCell(rows.value.length - 1, 'gross', true));
  }
};

const tareWeightById = computed(() => {
  const m = new Map<number, number>();
  for (const t of meta.lists.tareKinds) m.set(t.id, t.tare_weight);
  return m;
});


const fillDown = (): void => {
  if (!gridRef.value?.fillDown()) {
    ElMessage.info('Сначала отредактируйте ячейку — она станет источником');
  }
};

const removeSelected = (): void => {
  gridRef.value?.removeSelectedRows();
};

const opening = ref(false);
const pickDocs = ref<frontend.IReceiptDoc[] | null>(null); // null = диалог закрыт

const onOpen = async (): Promise<void> => {
  const docNumber = doc.value.docNum.trim();
  if (!docNumber) {
    ElMessage.warning('Укажите номер документа');
    return;
  }
  if (!meta.ready) await meta.load(); // мета нужна для имён в селектах
  if (!meta.ready) {
    ElMessage.error(meta.error ?? 'Справочники не загружены — документ открыть нельзя');
    return;
  }  
  opening.value = true;
  try {
    const res = await api.fetchReceiptDoc({ doc_number: docNumber });

    const expected = kindToType[props.kind];
    const matched = res.docs.filter(d => d.doc_type === expected);
    if (!matched.length) {
      ElMessage.warning('Документ не найден');
      return;
    }
    if (matched.length === 1) {
      if (!(await confirmDiscard())) return;
      applyDoc(matched[0]);
      return;
    }
    pickDocs.value = matched;
    
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : 'Ошибка загрузки документа');
  } finally {
    opening.value = false;
  }

};

function applyDoc(d: frontend.IReceiptDoc): void {
  const expected = kindToType[props.kind];
  if (d.doc_type !== expected) {        
    ElMessage.warning('Документ другого вида — откройте его в соответствующем журнале');
    return;
  }
  const { header, rows: loadedRows } = docToState(d);
  applyingDoc = true;
  doc.value = header;
  gridRef.value?.clearAll();
  gridRef.value?.appendRows(loadedRows);
  pickDocs.value = null;
  useNextOpFlag.value = loadedRows.some((r) => r.nextOperationFlag);
  void nextTick(() => { applyingDoc = false; markSaved(); });
}

const pickOpen = computed({
  get: () => pickDocs.value !== null,
  set: (v: boolean) => { if (!v) pickDocs.value = null; },
});

async function loadById(docId: number): Promise<void> {
  opening.value = true;
  try {
    const res = await api.fetchReceiptDoc({ doc_id: docId });
    if (!res.docs.length) {
      ElMessage.warning('Документ не найден');
      return;
    }
    applyDoc(res.docs[0]);
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : 'Ошибка загрузки документа');
  } finally {
    opening.value = false;
  }
}

async function onPickRow(d: frontend.IReceiptDoc): Promise<void> {
  if (opening.value) return;
  if (!(await confirmDiscard())) return;
  pickOpen.value = false;
  await loadById(d.id);
}

const saving = ref(false);

const onSave = async (): Promise<void> => {
  if (saving.value) return;                       // защита от двойного клика
  const errors = validateDoc(doc.value, rows.value);
  if (errors.length) {
    ElMessage.error(errors[0]);
    return;
  }
  saving.value = true;
  try {
    const res = await api.saveReceiptDoc(stateToPayload(doc.value, rows.value, nameOf));
    doc.value = { ...doc.value, id: res.doc_id };
    markSaved();
    emit('saved', kindOfType[doc.value.docType]);
    occupiedServer.value = null;
    lastMaterialId.value = null;
    ElMessage.success('Документ сохранён'); 
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : 'Ошибка сохранения документа');
  } finally {
    saving.value = false;
  }
};

// --- номер документа по формату операции ---
const docNumLoading = ref(false);

async function applyDocNumberByFormat(): Promise<void> {
  const opId = props.presetOperationId;
  if (opId == null) return;           // не операторский режим — номер вводят руками
  if (doc.value.id != null) return;   // существующий документ — номер уже есть
  docNumLoading.value = true;
  try {
    const num = await api.fetchDNMDocNumber(opId);
    // пока летел запрос, номер мог появиться (не перезатираем пользовательский ввод)
    if (!doc.value.docNum.trim()) doc.value.docNum = num;
  } catch (e) {
    // формат — удобство, а не блокер: не показываем error, номер можно ввести руками
    console.warn('Не удалось получить номер по формату:', e);
  } finally {
    docNumLoading.value = false;
  }
}

function startNewDoc(type: ReceiptDocType): void {
  applyingDoc = true;
  gridRef.value?.clearAll();
  doc.value = {
    ...createDoc(type),
    warehouseId: props.presetWarehouseId ?? null,
    operationId: props.presetOperationId ?? null,
  };
  useNextOpFlag.value = false;
  void nextTick(() => { applyingDoc = false; markSaved(); });
  void applyDocNumberByFormat();   // новый документ в операторском режиме — номер по формату
}

const onClear = async (): Promise<void> => {
  if (!(await confirmDiscard())) return;
  startNewDoc(doc.value.docType); // очищаем с сохранением текущего типа — как было
};

const onDeleteDoc = (): void => {
  // позже: подтверждение + мягкое удаление документа
  ElMessage.info('Удаление документа — заглушка');
};

// --- материалы операции для мастера ---
const useAllMaterials = ref(false);
const opMaterials = ref<{ id: number; name: string }[] | null>(null);
const materialsLoading = ref(false);

watch(() => doc.value.operationId, async (opId) => {
  useAllMaterials.value = false;
  opMaterials.value = null;
  if (opId == null) return;
  if (!meta.ready) await meta.load();   // страховка от раннего применения документа
  materialsLoading.value = true;
  try {
    const res = await api.fetchOperationMaterials({ operation_id: opId });
    const opts = meta.options('materials');
    const byId = new Map(opts.map((o) => [Number(o.id), o]));
    const matched: { id: number; name: string }[] = [];
    const missing: number[] = [];
    for (const id of res.material_ids) {
      const o = byId.get(Number(id));
      if (o) matched.push(o); else missing.push(id);
    }
    if (missing.length) {
      console.warn('Материалы операции отсутствуют в справочнике:', missing);
      opMaterials.value = matched.length ? matched : null;
    } else {
      opMaterials.value = matched;
    }
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : 'Не удалось загрузить материалы операции');
    opMaterials.value = null;
  } finally {
    materialsLoading.value = false;
  }
});

const fillMaterialOptions = computed(() =>
  useAllMaterials.value || opMaterials.value == null
    ? meta.options('materials')
    : opMaterials.value);

// --- занятые номера тары ---
// серверные занятые + строки текущего (несохранённого) документа — мержится на лету
const occupiedServer = ref<NumRange[] | null>(null);
const lastMaterialId = ref<number | null>(null);
let loadOccupiedSeq = 0;   // защита от гонки: ответ чужого материала не перезатирает

const occupiedRanges = computed<NumRange[] | null>(() => {
  if (lastMaterialId.value == null || occupiedServer.value == null) return null;
  return mergeRanges([
    ...occupiedServer.value,
    ...rangesFromRows(rows.value, lastMaterialId.value),
  ]);
});

const onMaterialPicked = async (materialId: number | null): Promise<void> => {
  lastMaterialId.value = materialId;
  if (materialId == null) { occupiedServer.value = null; return; }
  occupiedServer.value = null;   // на время загрузки блок скрыт
  const seq = ++loadOccupiedSeq;
  try {
    const res = await api.fetchTareNumberRanges({ material_id: materialId });
    if (seq === loadOccupiedSeq) occupiedServer.value = res.ranges;
  } catch {
    if (seq === loadOccupiedSeq) occupiedServer.value = null;
  }
};

/** мастер (пере)открылся — всегда берём свежие занятые с сервера */
function refreshOccupied(): void {
  const id = lastMaterialId.value;
  if (id == null) return;
  occupiedServer.value = null;
  void onMaterialPicked(id);
}

// --- размер дровера для заполнения в зависимости от того указана операция или нет ---
const fillDrawerSize = computed(() =>
  doc.value.docType === DOC_TYPE_PRODUCTION && doc.value.operationId == null
    ? '270px'
    : '225px'
);

// ---------- защита несохранённых правок ----------
function buildSnapshot(): string {
  return JSON.stringify({ doc: doc.value, rows: rows.value });
}

let savedSnapshot = buildSnapshot();
let savedDocType: ReceiptDocType = docType;   // тип в момент последнего markSaved

const isDirty = computed(() => buildSnapshot() !== savedSnapshot);

function markSaved(): void {
  savedSnapshot = buildSnapshot();
  savedDocType = doc.value.docType;
}

async function confirmDiscard(): Promise<boolean> {
  if (!isDirty.value) return true;
  try {
    await ElMessageBox.confirm(
      'В документе есть несохранённые изменения. Продолжить без сохранения?',
      'Несохранённые изменения',
      { confirmButtonText: 'Продолжить', cancelButtonText: 'Остаться', type: 'warning' },
    );
    return true;
  } catch {
    return false;
  }
}

const beforeUnload = (e: BeforeUnloadEvent): void => {
  if (isDirty.value) {
    e.preventDefault();
    // returnValue deprecated в lib.dom, но Firefox и старые Chromium
    // показывают диалог только по нему — оставляем намеренно
    (e as { returnValue?: string }).returnValue = '';
  }
};

onMounted(async () => {
  window.addEventListener('beforeunload', beforeUnload);

  await meta.load();
  if (!meta.ready) {
    ElMessage.error(meta.error ?? 'Справочники не загружены — документ открыть нельзя');
    return;
  }
  if (props.docId != null) {
    await loadById(props.docId);
  } else {
    startNewDoc(docType);
  }
  markSaved();
});

onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload));
const onBackToJournal = async (): Promise<void> => {
  if (!(await confirmDiscard())) return;

  const docKind = kindOfType[savedDocType];
  if (doc.value.id != null && docKind !== props.kind) {
    try {
      await ElMessageBox.confirm(
        'Документ относится к другому виду приёмки. Открыть журнал этого вида?',
        'Вид документа изменён',
        {
          confirmButtonText: 'Открыть нужный журнал',
          cancelButtonText: 'Остаться здесь',
          type: 'info',
        },
      );
      emit('closed', docKind);     // хост закроет оверлей и переключит журнал
    } catch {
      emit('closed');              // пользователь выбрал исходный журнал
    }
    return;
  }
  emit('closed');
};


</script>

<style scoped>
.receipt-doc {
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.doc-split {
  flex: 1;
  min-height: 0;
  min-width: 0;
}

/* панель — корень компонента EP: scoped-селектор на неё не попадает,
   пробиваем через :deep от .doc-split */
.doc-split :deep(.left-panel) {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

.doc-split :deep(.right-panel) {
  min-width: 0;
  min-height: 0;
}

.right-panel {
  background: var(--el-fill-color-light);
}

.form-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.next-op-flag {
  display: flex;          /* с блока — на всю ширину панели, не в строку к кнопкам */
  margin-top: 10px;
}


</style>
