<!-- .../contract-shipment/TestContractShipmentDoc.vue -->
<!-- Тестовый стенд документа ContractShipment: изолированный запуск без карточки.
     В прод не идёт — только для отладки (по аналогии с /test_receipt_contracts). -->
<template>
  <div class="test-page">
    <div class="test-bar">
      <span class="test-caption">contract_doc_id</span>
      <el-input-number v-model="contractDocId" :min="0" :step="1"
                       controls-position="right" style="width: 140px" />
      <span class="test-caption">doc_id</span>
      <el-input-number v-model="docIdInput" :min="0" :step="1"
                       controls-position="right" style="width: 140px" />
      <el-button type="primary" plain @click="openDoc">Открыть документ</el-button>
      <el-button plain @click="openNew">Новый документ</el-button>
      <el-tag v-if="lastSaved" type="success">saved doc_id = {{ lastSaved }}</el-tag>
      <el-tag v-if="closed" type="info">событие close</el-tag>
    </div>

    <div class="test-doc">
      <ContractShipmentDoc :key="mountKey" :contract-doc-id="contractDocId" :doc-id="docId"
                           :nomenclature="nomenclature"
                           @saved="onSaved" @close="onClose" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import ContractShipmentDoc from './ContractShipmentDoc.vue';

// contract_doc_id = 0 блокирует сохранение (гейт) — для полного прогона
// поставь реальный id контракта из БД
const contractDocId = ref(0);
const docIdInput = ref(0);
const docId = ref(0);
const mountKey = ref(0);
const lastSaved = ref<number | null>(null);
const closed = ref(false);

const openDoc = (): void => {
  docId.value = docIdInput.value;
  mountKey.value += 1;   // remount: watch(docId) не сработает при том же значении
  lastSaved.value = null;
  closed.value = false;
};

const openNew = (): void => {
  docId.value = 0;
  mountKey.value += 1;
};

const onSaved = (id: number): void => { lastSaved.value = id; };
const onClose = (): void => { closed.value = true; };

// ЗАГЛУШКА: подставь реальный источник справочника contract_nomenclature —
// тот же массив, который карточка передаёт в props.nomenclature.
// id обязательно реальные: они уйдут в payload и упрутся в внешний ключ.
const nomenclature = (): frontend.IMetaOption[] => [
  { id: 1, name: '(дробь+пыль) NiСП24IRN1202 4%' },
  { id: 2, name: 'Тестовая позиция 2' },
];
</script>

<style scoped>
.test-page {
  height: 100vh;
  display: flex;
  flex-direction: column;
}

.test-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.test-caption {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

/* документ построен на height:100% — стенд обязан дать ему контейнер полной высоты */
.test-doc {
  flex: 1 1 auto;
  min-height: 0;
}
</style>
