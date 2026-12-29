<!-- src/components/documents/issue/IssueDoc.vue -->
<template>
  <div class="issue-doc">
    <el-splitter class="doc-split">
      <el-splitter-panel class="left-panel" min-size="30">
        <DocTableToolbar
          :selected-count="gridRef?.selectedCount ?? 0"
          @add-row="addRowAndFocus"
          @add-rows="addRowsAndFocus"
          @remove-selected="removeSelected"
          @fill-down="fillDown" />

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
          </template>
        </DocHeaderForm>
      </el-splitter-panel>
    </el-splitter>

    <el-dialog v-model="pickOpen" title="Выберите документ" width="660px">
      <el-table :data="pickDocs ?? []" @row-click="onPickRow" highlight-current-row style="cursor: pointer">
        <el-table-column prop="doc_number" label="Номер" width="140" />
        <el-table-column label="Дата" width="100">
          <template #default="{ row }">{{ new Date(row.doc_date).toLocaleDateString('ru-RU') }}</template>
        </el-table-column>
        <template v-if="docType === DOC_TYPE_ISSUE_PRODUCTION">
          <el-table-column label="Операция">
            <template #default="{ row }">{{ row.operation_name ?? '' }}</template>
          </el-table-column>
        </template>
        <template v-else>
          <el-table-column label="Покупатель">
            <template #default="{ row }">{{ row.customer_name ?? '' }}</template>
          </el-table-column>
        </template>
        <el-table-column label="Склад">
          <template #default="{ row }">{{ row.stock_name ?? '' }}</template>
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
import {
  columns, headerFields, emptyRow, createDoc, validateDoc, nameOf,
  kindToType, kindOfType, DOC_TYPE_ISSUE_PRODUCTION,
  type IssueRow, type IssueDocData, type IssueDocType,
} from './issue.config';
import { docToState, stateToPayload } from './issue.mapping';
import type { DocGridApi, CreateOptionContext, CreateOptionFn } from '@/components/doc-grid/types';
import { provide } from 'vue';
import { DOC_OPTIONS } from '@/components/doc/options';
import { useIssueMetaStore, type IssueMetaKey } from '@/storeIssueMeta.js';
import useApplicationStore from '@/store';
import { ApiRequestError } from '@/api';
import type { IssueKind } from './issue.config';

const meta = useIssueMetaStore();
const appStore = useApplicationStore();
const api = appStore.api;

const props = defineProps<{
  kind: IssueKind;
  docId: number | null;         // null = новый документ
  lockType?: boolean;
  presetOperationId?: number;   // операторский режим: списание на операцию
  presetWarehouseId?: number;
}>();

const emit = defineEmits<{
  (e: 'closed', targetKind?: IssueKind): void;
  (e: 'saved', kind: IssueKind): void;
}>();

const docType: IssueDocType = kindToType[props.kind];   // kind фиксирован ремоунтом

const doc = ref<IssueDocData>({
  ...createDoc(docType),
  operationId: props.presetOperationId ?? null,
  stockId: props.presetWarehouseId ?? null,
});

const fields = computed(() => headerFields(doc.value, {
  lockOperation: props.presetOperationId != null,
  lockStock: props.presetWarehouseId != null,
  onCreateOperation: (name) => runCreate('operation', name, () => {}),
}));
const cols = computed(() => columns(doc.value.docType));

provide(DOC_OPTIONS, (key) => meta.options(key as IssueMetaKey));

// ---------- табличная часть: зеркало DocGrid через v-model ----------
const rows = ref<IssueRow[]>([]);
const gridRef = ref<DocGridApi<IssueRow> | null>(null);

// ---------- итоги: предметная часть, DocGrid только рисует ----------
const totalsRow = ref({ materialKind: 'Количество: 0', gross: 0, net: 0 });

const onCellChanged = (info: CellValueChangedEvent): void => {
  const field = info.colDef.field ?? info.colDef.colId;
  if (field === 'material') {
    const r = info.data as IssueRow;
    r.materialName = r.material != null ? nameOf('materials', r.material) : null;
  }
  recomputeTotals();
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

// --- создание материала из редактора ячейки: перенос из приёмки ---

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
          ElMessage.warning(e.message);   // имя занято — остаёмся в диалоге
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

const createOption: CreateOptionFn = (name, ctx: CreateOptionContext) => {
  void runCreate('material', name, (id) => {
    const node = gridRef.value?.getApi()?.getRowNode(ctx.rowId);
    if (node) gridRef.value?.setCellValue(ctx.rowId, ctx.colId, id);
  });
};

const addRowAndFocus = (): void => {
  gridRef.value?.appendRows([emptyRow()]);
  void nextTick(() => gridRef.value?.focusCell(rows.value.length - 1, 'net', true));
};

const addRowsAndFocus = (count = 1): void => {
  gridRef.value?.appendRows(Array.from({ length: count }, () => emptyRow()));
  if (count === 1) {
    void nextTick(() => gridRef.value?.focusCell(rows.value.length - 1, 'net', true));
  }
};

const fillDown = (): void => {
  if (!gridRef.value?.fillDown()) {
    ElMessage.info('Сначала отредактируйте ячейку — она станет источником');
  }
};

const removeSelected = (): void => {
  gridRef.value?.removeSelectedRows();
};

// ---------- загрузка / сохранение ----------
const opening = ref(false);
const pickDocs = ref<frontend.IIssueJournalRow[] | null>(null); // null = диалог закрыт

const onOpen = async (): Promise<void> => {
  const docNumber = doc.value.docNum.trim();
  if (!docNumber) {
    ElMessage.warning('Укажите номер документа');
    return;
  }
  if (!meta.ready) await meta.load();
  if (!meta.ready) {
    ElMessage.error(meta.error ?? 'Справочники не загружены — документ открыть нельзя');
    return;
  }
  opening.value = true;
  try {
    // отличие от приёмки: fetchIssueDoc ищет только по doc_id,
    // поэтому поиск по номеру идёт через журнал
    const page = await api.fetchIssueJournal({
      doc_type: docType,
      search: docNumber,
      page: 1,
      page_size: 20,
    });
    const exact = page.items.filter((r) => r.doc_number === docNumber);
    const matched = exact.length ? exact : page.items;
    if (!matched.length) {
      ElMessage.warning('Документ не найден');
      return;
    }
    if (matched.length === 1) {
      if (!(await confirmDiscard())) return;
      await loadById(matched[0].doc_id, docType);
      return;
    }
    pickDocs.value = matched;
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : 'Ошибка загрузки документа');
  } finally {
    opening.value = false;
  }
};

const pickOpen = computed({
  get: () => pickDocs.value !== null,
  set: (v: boolean) => { if (!v) pickDocs.value = null; },
});

function applyDoc(d: frontend.IIssueDoc): void {
  const { header, rows: loadedRows } = docToState(d);
  doc.value = header;
  gridRef.value?.clearAll();
  gridRef.value?.appendRows(loadedRows);
  pickDocs.value = null;
  void nextTick(() => markSaved());
}

async function loadById(docId: number, docType: number): Promise<void> {
  opening.value = true;
  try {
    const d = await api.fetchIssueDoc({ doc_id: docId, doc_type: docType });
    if (!d.id) {
      ElMessage.warning('Документ не найден');
      return;
    }
    applyDoc(d);
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : 'Ошибка загрузки документа');
  } finally {
    opening.value = false;
  }
}

async function onPickRow(row: frontend.IIssueJournalRow): Promise<void> {
  if (opening.value) return;
  if (!(await confirmDiscard())) return;
  pickOpen.value = false;
  await loadById(row.doc_id, row.doc_type);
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
    const res = await api.saveIssueDoc(stateToPayload(doc.value, rows.value));
    doc.value = { ...doc.value, id: res.doc_id };
    markSaved();
    emit('saved', kindOfType[doc.value.docType]);
    ElMessage.success('Документ сохранён');
  } catch (e) {
    // 409 от бэкенда = «тара не в остатках / уже списана» — покажем как есть
    ElMessage.error(e instanceof Error ? e.message : 'Ошибка сохранения документа');
  } finally {
    saving.value = false;
  }
};

// --- номер документа по формату операции: только списание на производство ---
const docNumLoading = ref(false);

async function applyDocNumberByFormat(): Promise<void> {
  if (doc.value.docType !== DOC_TYPE_ISSUE_PRODUCTION) return;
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

function startNewDoc(type: IssueDocType): void {
  gridRef.value?.clearAll();
  doc.value = {
    ...createDoc(type),
    operationId: props.presetOperationId ?? null,
    stockId: props.presetWarehouseId ?? null,
  };
  void nextTick(() => markSaved());
  void applyDocNumberByFormat();   // новый документ в операторском режиме — номер по формату
}

const onClear = async (): Promise<void> => {
  if (!(await confirmDiscard())) return;
  startNewDoc(docType);   // kind фиксирован ремоунтом — очищаем тем же видом
};

const onDeleteDoc = (): void => {
  // позже: подтверждение + мягкое удаление документа
  ElMessage.info('Удаление документа — заглушка');
};

// ---------- защита несохранённых правок: перенос из приёмки ----------
function buildSnapshot(): string {
  return JSON.stringify({ doc: doc.value, rows: rows.value });
}

let savedSnapshot = buildSnapshot();

const isDirty = computed(() => buildSnapshot() !== savedSnapshot);

function markSaved(): void {
  savedSnapshot = buildSnapshot();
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
    await loadById(props.docId, docType);
  } else {
    startNewDoc(docType);
  }
  markSaved();
});

onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload));

const onBackToJournal = async (): Promise<void> => {
  if (!(await confirmDiscard())) return;
  emit('closed');
};
</script>

<style scoped>
.issue-doc {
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
</style>
