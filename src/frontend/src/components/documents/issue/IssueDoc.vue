<!-- src/components/documents/issue/IssueDoc.vue -->
<template>
  <div class="issue-doc">
    <el-splitter class="doc-split">

      <el-splitter-panel class="left-panel" min-size="30">
        <div class="rows-toolbar">
          <el-button
            class="remove-selected-btn"
            type="danger"
            plain
            size="small"
            :disabled="!gridRef?.selectedCount"
            @click="removeSelected"
          >
            Удалить выбранные
          </el-button>

          <span
            v-if="gridRef?.selectedCount"
            class="selection-count"
          >
            Выбрано: {{ gridRef.selectedCount }}
          </span>
        </div>

        <DocGrid
          ref="gridRef"
          v-model:rows="rows"
          :columns="cols"
          :totals-row="totalsRow"
          :create-row="emptyRow"
          @cell-changed="onCellChanged"
        />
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
            <template #default="{ row }">{{ nameOf('operations', row.operation_id) }}</template>
          </el-table-column>
        </template>
        <template v-else>
          <el-table-column label="Покупатель">
            <template #default="{ row }">{{ nameOf('customers', row.customer_id) }}</template>
          </el-table-column>
        </template>
        <el-table-column label="Склад-получатель">
          <template #default="{ row }">{{ nameOf('warehouses', row.stock_to) }}</template>
        </el-table-column>
        
      </el-table>
    </el-dialog>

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
import type { DocGridApi } from '@/components/doc-grid/types';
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
  (e: 'closed'): void;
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
  lockStock: props.presetWarehouseId != null || rows.value.length > 0,
  onCreateOperation: (name) => runCreate('operation', name, () => {}),
}));

const cols = computed(() => columns(doc.value.docType));

provide(DOC_OPTIONS, (key) => meta.options(key as IssueMetaKey));

// ---------- табличная часть: зеркало DocGrid через v-model ----------
const rows = ref<IssueRow[]>([]);
const gridRef = ref<DocGridApi<IssueRow> | null>(null);

const onCellChanged = (info: CellValueChangedEvent): void => {
  if (info.node.rowPinned) return;

  const field = info.colDef.field ?? info.colDef.colId;
  const row = info.data as IssueRow;

  if (docType === DOC_TYPE_ISSUE_PRODUCTION) {
    if (field === 'net') {
      const wasFull = row.qty === 1;

      // Любое изменение нетто переводит позицию
      // из полного списания в частичное.
      row.qty = null;

      if (wasFull) {
        // Служебный 0 полного списания больше не нужен.
        // Для новой частичной строки пользователь введёт фактический остаток.
        row.grossRemain = null;
        row.grossRemainEditable = true;
      }
    }

    if (field === 'grossRemain') {
      row.qty = null;
    }

    // grossBefore вычисляется через valueGetter.
    // Обновляем отображение после прямых изменений объекта строки.
    info.api.refreshCells({
      rowNodes: [info.node],
      columns: ['qty', 'grossBefore', 'net', 'grossRemain'],
      force: true,
    });
  }

  recomputeTotals();
};

const totalsRow = ref({
  materialKind: 'Количество: 0',
  qty: 0,
  gross: 0,
  net: 0,
});

const recomputeTotals = (): void => {
  let qty = 0;
  let gross = 0;
  let net = 0;

  for (const row of rows.value) {
    qty += row.qty === 1 ? 1 : 0;
    gross += row.gross ?? 0;
    net += row.net ?? 0;
  }

  totalsRow.value = {
    materialKind: `Количество: ${rows.value.length}`,
    qty,
    gross,
    net,
  };
};

watch(rows, recomputeTotals);   // структурные изменения (update:rows)
                                // правки ячеек (в т.ч. протягивание) приходят @cell-changed

// --- создание материала из редактора ячейки: перенос из приёмки ---

type CreateKind = 'operation';

const createKinds: Record<CreateKind, {
  title: string;
  options: () => { id: number; name: string }[];
  add: (id: number, name: string) => void;
  create: (name: string) => Promise<number>;
}> = {
  operation: {
    title: 'Новая операция',
    options: () => meta.options('operations'),
    add: (id, name) => meta.addOperation({ id, name }),
    create: (name) => api.createOperation({ name }),
  },
};

const createDialogOpen = ref(false);
const creating = ref(false);
const createKind = ref<CreateKind>('operation');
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


const removeSelected = (): void => {
  gridRef.value?.removeSelectedRows();
};

// ---------- загрузка / сохранение ----------
const opening = ref(false);
const pickDocs = ref<frontend.IIssueDoc[] | null>(null); // null = диалог закрыт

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
    const res = await api.fetchIssueDoc({ doc_number: docNumber, doc_type: docType });

    const matched = res.docs.filter((d) => d.doc_type === docType);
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

const pickOpen = computed({
  get: () => pickDocs.value !== null,
  set: (v: boolean) => { if (!v) pickDocs.value = null; },
});

function applyDoc(d: frontend.IIssueDoc): void {
  if (d.doc_type !== docType) {
    ElMessage.warning('Документ другого вида — откройте его в соответствующем журнале');
    return;
  }
  const { header, rows: loadedRows } = docToState(d);
  doc.value = header;
  gridRef.value?.clearAll();
  gridRef.value?.appendRows(loadedRows);
  void nextTick(() => markSaved());
}

async function loadById(docId: number): Promise<void> {
  opening.value = true;
  try {
    const res = await api.fetchIssueDoc({ doc_id: docId, doc_type: docType });
    console.log(res)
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

async function onPickRow(d: frontend.IIssueDoc): Promise<void> {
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


async function applyDocNumberByFormat(): Promise<void> {
  if (doc.value.docType !== DOC_TYPE_ISSUE_PRODUCTION) return;
  const opId = props.presetOperationId;
  if (opId == null) return;           // не операторский режим — номер вводят руками
  if (doc.value.id != null) return;   // существующий документ — номер уже есть
  try {
    const num = await api.fetchDNMDocNumber(opId);
    // пока летел запрос, номер мог появиться (не перезатираем пользовательский ввод)
    if (!doc.value.docNum.trim()) doc.value.docNum = num;
  } catch (e) {
    // формат — удобство, а не блокер: не показываем error, номер можно ввести руками
    console.warn('Не удалось получить номер по формату:', e);
  } finally {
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

// XOR: заполнили одно — второе очищается (только в новом документе)
watch(() => doc.value.customerId,   (v) => {
  if (doc.value.id != null) return;
  if (v != null) doc.value.stockToId = null;
});
watch(() => doc.value.stockToId, (v) => {
  if (doc.value.id != null) return;
  if (v != null) doc.value.customerId = null;
});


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
    await loadById(props.docId);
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

.rows-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
  min-height: 42px;
  padding: 6px 10px;
  box-sizing: border-box;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.rows-toolbar .el-button {
  margin: 0;
}

.remove-selected-btn {
  flex-shrink: 0;
}

.selection-count {
  color: var(--el-text-color-secondary);
  font-size: 13px;
  white-space: nowrap;
}

</style>
