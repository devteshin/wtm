<!-- src/components/ReceiptContracts.vue -->
<template>
  <div class="contracts-page" :class="`page-${view}`">
    <nav class="screen-tabs">
      <button v-for="tab in tabs" :key="tab.id" type="button" class="screen-tab"
              :class="{ active: view === tab.id }" @click="switchTo(tab.id)">
        {{ tab.label }}
      </button>
    </nav>

    <!-- v-if, а не v-show: экраны пересоздаются, портфель и график
         после возврата видят свежий список (в т.ч. новые контракты) -->
    <ReceiptContractPortfolio v-if="view === 'portfolio'" @open="openPassport" />
    <ReceiptContractCard v-else-if="view === 'card'" :doc-id="cardDocId"  @saved="onSaved"  @deleted="onDeleted"/>
    <ReceiptContractSchedule v-else />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import ReceiptContractPortfolio from '@/components/documents/receipt-contract/ReceiptContractPortfolio.vue';
import ReceiptContractCard from '@/components/documents/receipt-contract/ReceiptContractCard.vue';
import ReceiptContractSchedule from '@/components/documents/receipt-contract/ReceiptContractSchedule.vue';

type ScreenView = 'portfolio' | 'card' | 'schedule';

const tabs: Array<{ id: ScreenView; num: string; label: string }> = [
  { id: 'portfolio', num: '01', label: 'Портфель' },
  { id: 'card', num: '02', label: 'Паспорт контракта' },
  { id: 'schedule', num: '03', label: 'График поставок' },
];

const view = ref<ScreenView>('portfolio');
const cardDocId = ref(0);

const onSaved = (docId: number): void => { cardDocId.value = docId; };

// после удаления возвращаемся в портфель; сбрасываем docId,
// чтобы «Паспорт контракта» из таба открыл пустую форму, а не удалённый документ
const onDeleted = (docId: number): void => {
  if (cardDocId.value === docId) cardDocId.value = 0;
  view.value = 'portfolio';
};

const openPassport = (docId: number): void => {
  cardDocId.value = docId;
  view.value = 'card';
};

const switchTo = (id: ScreenView): void => {
  // повторный вход на паспорт из таба — без контракта, пустая форма
  if (id === 'card' && view.value !== 'card') cardDocId.value = 0;
  view.value = id;
};
</script>

<style scoped>
.contracts-page {
  min-width: 0;
  max-width: 1080px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.page-portfolio, .page-schedule { max-width: 1080px; }
.page-card { max-width: 1440px; }

.screen-tabs { display: flex; flex-wrap: wrap; gap: 10px; }
.screen-tab {
  appearance: none;
  margin: 0;
  font: inherit;
  font-size: 14px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 18px;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  background: #fff;
  color: var(--el-text-color-primary);
  cursor: pointer;
}
.screen-tab:hover { border-color: var(--el-color-primary); color: var(--el-color-primary); }
.screen-tab.active {
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
  color: #fff;
}
.tab-num { font-size: 12px; opacity: 0.7; }
</style>
