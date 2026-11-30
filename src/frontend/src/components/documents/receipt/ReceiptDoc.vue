<!-- src/documents/receipt/ReceiptDoc.vue -->
<template>
  <div class="receipt-doc">
    <el-splitter class="doc-split">
      <el-splitter-panel class="left-panel" min-size="30">
        <div class="series-toolbar">
          <div class="field">
            <span class="lbl">Начальный номер</span>
            <el-input-number v-model="series.startNum" :controls="false" :min="1"
                             :precision="0" class="num-input" />
          </div>
          <div class="field">
            <span class="lbl">Кол-во элементов</span>
            <el-input-number v-model="series.count" :controls="false" :min="1"
                             :precision="0" class="num-input" />
          </div>
          <el-button type="primary" plain @click="addSeries">Добавить серию</el-button>
          <el-divider direction="vertical" />
          <el-button @click="fillDown">Заполнить вниз</el-button>
          <el-button @click="addRowAndFocus">Добавить строку</el-button>
          <el-button type="danger" plain :disabled="selectedCount === 0"
                     @click="removeSelected">
            Удалить выбранные<template v-if="selectedCount"> ({{ selectedCount }})</template>
          </el-button>
        </div>

        <DocGrid ref="gridRef" v-model:rows="rows" :columns="columns"
                 :totals-row="totalsRow" :create-row="emptyRow"
                 @cell-changed="recomputeTotals" />
      </el-splitter-panel>

      <el-splitter-panel class="right-panel" size="600px" min-size="30">
        <DocHeaderForm v-model="doc" :fields="headerFields">
          <template #actions>
            <div class="form-actions">
              <el-button @click="onOpen">Открыть</el-button>
              <el-button type="primary" @click="onSave">Сохранить</el-button>
              <el-button @click="onClear">Очистить</el-button>
              <el-button type="danger" plain @click="onDeleteDoc">Удалить</el-button>
            </div>
          </template>
        </DocHeaderForm>
      </el-splitter-panel>
    </el-splitter>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';
import { ElMessage } from 'element-plus';
import DocGrid from '@/components/grid/DocGrid.vue';
import DocHeaderForm from '@/components/doc/DocHeaderForm.vue';
import {
  columns, headerFields, emptyRow, createDoc, validateDoc,
  type ReceiptRow, type ReceiptDocData,
} from './receipt.config';
import type { DocGridApi } from '@/components/grid/types';

// ---------- шапка ----------
const doc = ref<ReceiptDocData>(createDoc());

// ---------- табличная часть: зеркало DocGrid через v-model ----------
const rows = ref<ReceiptRow[]>([]);
const gridRef = ref<DocGridApi<ReceiptRow> | null>(null);
const selectedCount = computed(() => gridRef.value?.selectedCount ?? 0);

// ---------- итоги: предметная часть, DocGrid только рисует ----------
const totalsRow = ref({ materialKind: 'Количество: 0', gross: 0, net: 0 });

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

// ---------- серии ----------
const series = ref({ startNum: 201, count: 1 });

const addSeries = (): void => {
  const firstIdx = rows.value.length;
  const newRows = Array.from({ length: series.value.count }, (_, i) => ({
    ...emptyRow(),
    tareNum: series.value.startNum + i,
  }));
  gridRef.value?.appendRows(newRows);
  // сразу в ввод весов: курсор в первой строке серии
  void nextTick(() => gridRef.value?.focusCell(firstIdx, 'gross', true));
};

const addRowAndFocus = (): void => {
  gridRef.value?.appendRows([emptyRow()]);
  void nextTick(() => gridRef.value?.focusCell(rows.value.length - 1, 'gross', true));
};

const fillDown = (): void => {
  if (!gridRef.value?.fillDown()) {
    ElMessage.info('Сначала отредактируйте ячейку — она станет источником');
  }
};

const removeSelected = (): void => {
  gridRef.value?.removeSelectedRows();
};

// ---------- кнопки документа (пакетная модель: серверные вызовы — заглушки) ----------
const onOpen = (): void => {
  // позже: проверка блокировки → захват → загрузка шапки;
  // строки: из staging, если сессия жива, иначе из основной таблицы
  ElMessage.info('Загрузка документа — заглушка');
};

const onSave = (): void => {
  const errors = validateDoc(doc.value, rows.value);
  if (errors.length) {
    ElMessage.error(errors[0]);
    return;
  }
  // позже: эндпоинт проведения — одна серверная транзакция:
  // DELETE старых строк + INSERT новых + шапка; staging очищается
  const filled = rows.value.filter((r) =>
    r.tareNum !== null || r.gross !== null || r.net !== null);
  console.log('Сохранение документа:', doc.value, filled);
  ElMessage.success(`К сохранению строк: ${filled.length} (заглушка)`);
};

const onClear = (): void => {
  // пакетная модель: серверу ничего не уходит — только локальный сброс
  gridRef.value?.clearAll();
  doc.value = createDoc();
};

const onDeleteDoc = (): void => {
  // позже: подтверждение + мягкое удаление документа
  ElMessage.info('Удаление документа — заглушка');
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

.series-toolbar {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.num-input {
  width: 110px;
}

.lbl {
  font-size: 12px;
  color: var(--el-text-color-secondary);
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
