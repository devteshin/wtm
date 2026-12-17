<!-- src/components/documents/receipt-contract/ReceiptContracts.vue -->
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
<ReceiptContractSchedule v-else-if="view === 'schedule'" />

    <!-- карточка на v-show: состояние переживает открытие отгрузки;
        документ — оверлей того же вида экрана -->
    <ReceiptContractCard
      ref="cardRef"
      v-show="view === 'card' && !shipmentDocOpen"
      :doc-id="cardDocId"
      @saved="onSaved" @deleted="onDeleted"
      @open-shipment-document="openShipmentDocument"
      @open-new-shipment-document="openNewShipmentDoc" />

      <div v-if="view === 'card' && shipmentDocOpen" class="shipment-doc-layer">

        <ContractShipmentDoc :key="shipmentDocId"
          :contract-doc-id="cardDocId" :doc-id="shipmentDocId"
          @saved="onShipmentDocSaved" @close="closeShipmentDoc" />

      </div>

  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue';
import ReceiptContractPortfolio from '@/components/documents/receipt-contract/ReceiptContractPortfolio.vue';
import ReceiptContractCard from '@/components/documents/receipt-contract/ReceiptContractCard.vue';
import ReceiptContractSchedule from '@/components/documents/receipt-contract/ReceiptContractSchedule.vue';
import ContractShipmentDoc from '@/components/documents/contract-shipment/ContractShipmentDoc.vue';

type ScreenView = 'portfolio' | 'card' | 'schedule';

const tabs: Array<{ id: ScreenView; num: string; label: string }> = [
  { id: 'portfolio', num: '01', label: 'Портфель' },
  { id: 'card', num: '02', label: 'Паспорт контракта' },
  { id: 'schedule', num: '03', label: 'График поставок' },
];

const view = ref<ScreenView>('portfolio');
const cardDocId = ref(0);
const cardRef = ref<InstanceType<typeof ReceiptContractCard> | null>(null);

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

// ---------- документ фактической отгрузки ----------
const shipmentDocOpen = ref(false);
const shipmentDocId = ref(0);

// скроллер страницы — el-main (см. правку скролла); позицию карточки
// запоминаем перед уходом в документ и возвращаем на место при закрытии
const mainEl = (): HTMLElement | null =>
  document.querySelector('.el-main');

let savedScrollTop = 0;

const openShipmentDoc = (id: number): void => {
  savedScrollTop = mainEl()?.scrollTop ?? 0;
  shipmentDocId.value = id;
  shipmentDocOpen.value = true;
  // документ всегда открывается сверху, возврат — к списку отгрузок
  void nextTick(() => mainEl()?.scrollTo({ top: 0 }));
};

const closeShipmentDoc = (): void => {
  shipmentDocOpen.value = false;
  void nextTick(() => mainEl()?.scrollTo({ top: savedScrollTop }));
};

const openShipmentDocument = (id: number): void => openShipmentDoc(id);
const openNewShipmentDoc = (): void => openShipmentDoc(0);

// отгрузка сохранена: перечитываем контракт, пока карточка скрыта, —
// к возврату список отгрузок и сводки уже свежие
const onShipmentDocSaved = (): void => {
  void cardRef.value?.reload();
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
.page-card {
  width: 100%;          /* flex-родитель + margin auto гасят stretch — ширина уйдёт в fit-content */
  max-width: 1440px;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
}

.shipment-doc-layer {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;   /* столбец: ширина flex-item растягивается на всю строку */
}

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
