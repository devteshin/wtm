// src/components/documents/journal/ReceiptJournalPage.vue
<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import JournalGrid from '@/components/doc-grid/JournalGrid.vue'
import { receiptJournals, type ReceiptJournalRow } from '../receipt/receipt.journal'
import type { JournalQuery, ReceiptKind } from './journal.types'
import { useReceiptDocOverlay } from '@/stores/receiptDocOverlay'
import { useReceiptMetaStore } from '@/storeReceiptMeta'
import type { OverlayPresets } from '@/stores/receiptDocOverlay';

const ov = useReceiptDocOverlay()
const meta = useReceiptMetaStore()
void meta.load()   // идемпотентно: если уже загружена, вернётся сразу

function openDoc(row: ReceiptJournalRow) {
  ov.openDoc(kind.value, row.docId, operatorPresets.value)
}

function createDoc() {
  ov.openNew(kind.value, operatorPresets.value)
}

const route = useRoute()
const router = useRouter()

const rows = shallowRef<ReceiptJournalRow[]>([]);
const total = ref(0)
const loading = ref(false)
let requestId = 0

// --- параметры из URL ---
const operatorOpId = computed<number | null>(() => {
  const v = Number(route.query.op)
  return Number.isInteger(v) && v > 0 ? v : null
})

const whIdFromQuery = computed<number | null>(() => {
  const v = Number(route.query.wh)
  return Number.isInteger(v) && v > 0 ? v : null
})

const operatorWhId = whIdFromQuery      // контекст оператора
const warehouseId = whIdFromQuery       // фильтр склада-получателя

const isOperatorMode = computed(() => operatorOpId.value != null && operatorWhId.value != null)

const kind = computed<ReceiptKind>(() =>
  isOperatorMode.value
    ? 'production'
    : route.params.kind === 'production' ? 'production' : 'supplier',
)

const operatorPresets = computed<OverlayPresets | undefined>(() => {
  if (operatorOpId.value == null || operatorWhId.value == null) return undefined;
  return {
    presetOperationId: operatorOpId.value,
    presetWarehouseId: operatorWhId.value,
    lockType: true,
  };
})

// --- имена для тулбара (читают мету, объявляются после id) ---
const whName = computed(() =>
  meta.options('warehouses').find((w) => w.id === operatorWhId.value)?.name ?? `#${operatorWhId.value}`,
)
const operationName = computed(() =>
  meta.options('operations').find((o) => o.id === operatorOpId.value)?.name ?? `#${operatorOpId.value}`,
)

// --- журнал ---
const journal = computed(() => receiptJournals[kind.value])
const searchPlaceholder = computed(() => journal.value.searchPlaceholder)


const operationId = computed<number | undefined>(() =>
  isOperatorMode.value ? (operatorOpId.value ?? undefined) : undefined,
);

const page = computed(() => Math.max(1, Number(route.query.page) || 1))
const pageSize = 100
const search = computed(() => String(route.query.search ?? ''))
const dateFrom = computed(() => String(route.query.from ?? ''))
const dateTo = computed(() => String(route.query.to ?? ''))

// el-date-picker эмитит update:modelValue как string[] | null, а не кортежем,
// поэтому v-model на writable computed не проходит проверку vue-tsc —
// значение пишем через явный хендлер
const dateRange = computed<[string, string] | null>(() =>
  dateFrom.value && dateTo.value ? [dateFrom.value, dateTo.value] : null,
)

function onDateRangeChange(value: string[] | null) {
  updateQuery({ from: value?.[0], to: value?.[1], page: undefined })
}

const searchInput = ref(search.value)

function updateQuery(patch: Record<string, string | undefined>) {
  const query = { ...route.query }

  for (const [key, value] of Object.entries(patch)) {
    if (value) query[key] = value
    else delete query[key]
  }

  void router.push({
    name: 'receipt-journal',
    params: { kind: kind.value },
    query,
  })
}

function setKind(next: ReceiptKind) {
  void router.push({ name: 'receipt-journal', params: { kind: next } })
}

function applySearch() {
  updateQuery({ search: searchInput.value.trim() || undefined, page: undefined })
}

async function load() {
  const currentRequest = ++requestId
  loading.value = true

  const query: JournalQuery = {
    kind: kind.value,
    page: page.value,
    pageSize,
    search: search.value || undefined,
    dateFrom: dateFrom.value || undefined,
    dateTo: dateTo.value || undefined,
    warehouseId: warehouseId.value ?? undefined,          // склад-получатель
    operationId: operationId.value,         // только в операторском режиме    
  }

  try {
    const result = await journal.value.fetchPage(query)
    if (currentRequest !== requestId) return // ответ устарел

    rows.value = result.items
    total.value = result.total

    // После удаления последней строки страницы или слишком широкого фильтра.
    if (!result.items.length && result.total > 0 && page.value > 1) {
      updateQuery({ page: String(Math.ceil(result.total / pageSize)) })
    }
  } catch (error) {
    if (currentRequest !== requestId) return
    rows.value = []
    total.value = 0
    ElMessage.error('Не удалось загрузить журнал')
    console.error(error)
  } finally {
    if (currentRequest === requestId) loading.value = false
  }
}

watch(
  () => [route.fullPath],
  () => {
    searchInput.value = search.value
    void load()
  },
  { immediate: true },
)

/** журнал под оверлеем: перечитать данные, если документ сохраняли */
watch(
  () => ov.open,
  (o, was) => {
    if (was && !o) {
      if (ov.savedKind === kind.value) void load()
      ov.resetSaved()
    }
  },
)


</script>

<template>
  <div class="journal-page">
    <div class="journal-toolbar">
      <el-select
        v-if="!isOperatorMode"
        :model-value="kind"
        class="kind-select"
        @update:model-value="setKind"
      >
        <el-option
          v-for="item in Object.values(receiptJournals)"
          :key="item.kind"
          :value="item.kind"
          :label="item.title"
        />
      </el-select>

      <el-select
        v-if="!isOperatorMode"
        :model-value="warehouseId"
        clearable
        placeholder="Все склады"
        class="wh-select"
        @update:model-value="(v: number | null) => updateQuery({ wh: v ? String(v) : undefined, page: undefined })"
      >
        <el-option v-for="w in meta.options('warehouses')" :key="w.id" :value="w.id" :label="w.name" />
      </el-select>

      <template v-if="isOperatorMode">
        <el-input :model-value="`Операция: ${operationName}`" disabled class="kind-select" />
        <el-input :model-value="`Склад: ${whName}`" disabled class="wh-select" />
      </template>

      <div class="date-range-wrap">
        <el-date-picker
          :model-value="dateRange"
          type="daterange"
          format="DD.MM.YYYY"
          value-format="YYYY-MM-DD"
          range-separator="—"
          start-placeholder="С"
          end-placeholder="По"
          @update:model-value="onDateRangeChange"
        />
      </div>

      <el-input
        v-model="searchInput"
        clearable
        :placeholder="searchPlaceholder"
        class="journal-search"
        @keyup.enter="applySearch"
        @clear="applySearch"
      >
        <template #append>
          <el-button @click="applySearch">Найти</el-button>
        </template>
      </el-input>
      <el-button type="primary" @click="createDoc">Создать</el-button>


    </div>

    <div class="journal-body">
      <JournalGrid
        :rows="rows"
        :columns="journal.columns"
        :loading="loading"
        @open="openDoc"
      />
    </div>

    <div class="journal-footer">
      <el-pagination
        background
        layout="total, prev, pager, next"
        :total="total"
        :page-size="pageSize"
        :current-page="page"
        @current-change="(value: number) => updateQuery({ page: String(value) })"
      />
    </div>
  </div>
</template>

<style scoped>
.journal-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: 12px;
}

.journal-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center; 
  gap: 8px;
}

.kind-select {
  width: 240px;
}

.wh-select { width: 200px; }

.journal-search {
  flex: 1;
  min-width: 260px;
  max-width: 520px;
}

.journal-body {
  flex: 1;
  min-height: 0;
}

.journal-footer {
  display: flex;
  justify-content: flex-end;
}

.date-range-wrap {
  width: 300px;
  flex: 0 0 auto;
}

.date-range-wrap :deep(.el-date-editor) {
  width: 100% !important;
  box-sizing: border-box;
}

</style>
