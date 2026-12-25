// src/components/documents/journal/DocumentJournalPage.vue
<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import JournalGrid from '@/components/doc-grid/JournalGrid.vue'
import { receiptJournals, type ReceiptJournalRow } from '../receipt/receipt.journal'
import type { JournalQuery, ReceiptKind } from './journal.types'


const route = useRoute()
const router = useRouter()

const rows = shallowRef<ReceiptJournalRow[]>([]);
const total = ref(0)
const loading = ref(false)
let requestId = 0

const kind = computed<ReceiptKind>(() =>
  route.params.kind === 'production' ? 'production' : 'supplier',
)
const journal = computed(() => receiptJournals[kind.value])

const searchPlaceholder = computed(() => journal.value.searchPlaceholder)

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
  localStorage.setItem('receipt-journal-kind', next)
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

function openDoc(row: ReceiptJournalRow) {
  void router.push({
    name: 'receipt-doc',
    params: { kind: kind.value, docId: row.docId },
  })
}

function createDoc(next: ReceiptKind = kind.value) {
  void router.push({ name: 'receipt-doc-new', params: { kind: next } })
}
</script>

<template>
  <div class="journal-page">
    <div class="journal-toolbar">
      <el-select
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

      <el-dropdown
        split-button
        type="primary"
        @click="createDoc()"
        @command="createDoc"
      >
        Создать
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item
              v-for="item in Object.values(receiptJournals)"
              :key="item.kind"
              :command="item.kind"
            >
              {{ item.createLabel }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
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
  align-items: center;   /* ← добавить */
  gap: 8px;
}

.kind-select {
  width: 240px;
}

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
