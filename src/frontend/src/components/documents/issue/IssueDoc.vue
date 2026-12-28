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
        <!-- колонки зависят от вида — см. issueJournalColumns ниже -->
      </el-table>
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
  columns, headerFields, emptyRow, createDoc, validateDoc,
  kindToType, kindOfType, DOC_TYPE_ISSUE_PRODUCTION,
  type IssueDocType,
} from './issue.config';
import { docToState, stateToPayload } from './issue.mapping';
import type { IssueRow, IssueDocData } from './issue.config';
import type { IssueKind } from './issue.config';
import type { DocGridApi, CreateOptionFn } from '@/components/doc-grid/types';
import { provide } from 'vue';
import { DOC_OPTIONS } from '@/components/doc/options';
import { useReceiptMetaStore, type MetaKey } from '@/storeReceiptMeta.js';
import useApplicationStore from '@/store';
import type { ApiRequestError } from '@/api';

const meta = useReceiptMetaStore();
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
  lockType: props.lockType,
  // в операторском режиме обе реквизиты — пресет; в обычном поле живо
  lockOperation: props.presetOperationId != null,
  lockStock: props.presetWarehouseId != null,
}));
const cols = computed(() => columns(doc.value.docType));

provide(DOC_OPTIONS, (key) => meta.options(key as MetaKey));

// ---------- табличная часть ----------
const rows = ref<IssueRow[]>([]);
const gridRef = ref<DocGridApi<IssueRow> | null>(null);

const totalsRow = ref({ materialKind: 'Количество: 0', gross: 0, net: 0 });

const recomputeTotals = (): void => {
  let gross = 0, net = 0, count = 0;
  for (const r of rows.value) {
    count += 1;
    gross += r.gross ?? 0;
    net += r.net ?? 0;
  }
  totalsRow.value = {
    materialKind: `Количество: ${count}`,
    gross: doc.value.docType === DOC_TYPE_ISSUE_PRODUCTION ? 0 : gross,
    net,
  };
};

const onCellChanged = (_info: CellValueChangedEvent): void => recomputeTotals();

watch(rows, recomputeTotals);

// ---------- создание материала из редактора ячейки: переносится из приёмки как есть ----------
const createOption: CreateOptionFn = (name, ctx) => {
  // тело — копия createOption из ReceiptDoc (runCreate → диалог → api.createMaterial)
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

const removeSelected = (): void => gridRef.value?.removeSelectedRows();

// ---------- загрузка / сохранение ----------
const opening = ref(false);
const pickDocs = ref<frontend.IIssueJournalRow[] | null>(null);

const onOpen = async (): Promise<void> => {
  const num = doc.value.docNum.trim();
  if (!num) {
    ElMessage.info('Введите номер документа');
    return;
  }
  try {
    const page = await api.fetchIssueJournal({
      doc_type: docType,
      search: num,
      page: 1,
      page_size: 20,
    });
    const exact = page.items.filter((r) => r.doc_number === num);
    if (exact.length === 1) {
      await loadById(exact[0].doc_id);
      return;
    }
    pickDocs.value = exact.length ? exact : page.items;   // точных нет — покажем похожие
    pickOpen.value = true;
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : 'Ошибка поиска документа');
  }
};

const onPickRow = async (row: frontend.IIssueJournalRow): Promise<void> => {
  pickOpen.value = false;
  await loadById(row.doc_id);
};

// ---------- Очистить: новый документ, с защитой несохранённых правок ----------
const onClear = async (): Promise<void> => {
  if (isDirty.value && !(await confirmDiscard())) return;
  startNewDoc(docType);
};

// ---------- Удалить: подтверждение + DELETE ----------
const deleting = ref(false);

const onDeleteDoc = async (): Promise<void> => {
  if (doc.value.id == null) return;   // черновик нечего удалять — кнопка и так спрятана (см. ниже)
  try {
    await ElMessageBox.confirm(
      `Удалить документ № ${doc.value.docNum}?`,
      'Удаление документа',
      { confirmButtonText: 'Удалить', cancelButtonText: 'Отмена', type: 'warning' },
    );
  } catch {
    return;
  }
  deleting.value = true;
  try {
    await api.deleteIssueDoc({ doc_id: doc.value.id });
    ElMessage.success('Документ удалён');
    emit('saved', kindOfType[doc.value.docType]);   // журнал перечитает данные
    onBackToJournal();
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : 'Не удалось удалить документ');
  } finally {
    deleting.value = false;
  }
};



function applyDoc(d: frontend.IIssueDoc): void {
  const { header, rows: loadedRows } = docToState(d);
  doc.value = header;
  gridRef.value?.clearAll();
  gridRef.value?.appendRows(loadedRows);
  void nextTick(() => markSaved());
}

async function loadById(docId: number): Promise<void> {
  opening.value = true;
  try {
    const d = await api.fetchIssueDoc({ doc_id: docId });
    if (!d.id) { ElMessage.warning('Документ не найден'); return; }
    applyDoc(d);
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : 'Ошибка загрузки документа');
  } finally {
    opening.value = false;
  }
}

const saving = ref(false);

const onSave = async (): Promise<void> => {
  if (saving.value) return;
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
    // 409 от бэкенда = «тара не в остатках / уже списана» — показываем как есть
    ElMessage.error(e instanceof Error ? e.message : 'Ошибка сохранения документа');
  } finally {
    saving.value = false;
  }
};

// ---------- новый документ + номер по DNM-формату (только production) ----------
function startNewDoc(type: IssueDocType): void {
  doc.value = {
    ...createDoc(type),
    operationId: props.presetOperationId ?? null,
    stockId: props.presetWarehouseId ?? null,
  };
  void nextTick(() => markSaved());
  void applyDocNumberByFormat();
}

const docNumLoading = ref(false);

async function applyDocNumberByFormat(): Promise<void> {
  // DNM — только для списания на операцию; отгрузка набирает номер руками
  if (doc.value.docType !== DOC_TYPE_ISSUE_PRODUCTION) return;
  const opId = props.presetOperationId;
  if (opId == null) return;
  if (doc.value.id != null) return;
  docNumLoading.value = true;
  try {
    const num = await api.fetchDNMDocNumber(opId);
    if (!doc.value.docNum.trim()) doc.value.docNum = num;
  } catch (e) {
    console.warn('Не удалось получить номер по формату:', e);   // формат — удобство, не блокер
  } finally {
    docNumLoading.value = false;
  }
}

// ---------- защита несохранённых правок: 1:1 переносится из приёмки ----------
function buildSnapshot(): string { return JSON.stringify({ doc: doc.value, rows: rows.value }); }
let savedSnapshot = buildSnapshot();
let savedDocType: IssueDocType = docType;
const isDirty = computed(() => buildSnapshot() !== savedSnapshot);
function markSaved(): void { savedSnapshot = buildSnapshot(); savedDocType = doc.value.docType; }
async function confirmDiscard(): Promise<boolean> { /* копия из ReceiptDoc */ return true; }

const beforeUnload = (e: BeforeUnloadEvent): void => {
  if (isDirty.value) {
    e.preventDefault();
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

const onBackToJournal = (): void => emit('closed');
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
