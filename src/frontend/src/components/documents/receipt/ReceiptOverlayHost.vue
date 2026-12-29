<!-- src/components/documents/receipt/ReceiptOverlayHost.vue -->
<template>
  <div v-if="ov.open" class="doc-overlay">

    <ReceiptDoc
      :key="overlayKey"
      :kind="ov.kind!"
      :doc-id="ov.docId"
      :lock-type="ov.state?.lockType"
      :preset-operation-id="ov.state?.presetOperationId"
      :preset-warehouse-id="ov.state?.presetWarehouseId"
      @closed="onClosed"
      @saved="ov.markSaved"
    />

  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useReceiptDocOverlay } from '@/stores/receiptDocOverlay';
import ReceiptDoc from '@/components/documents/receipt/ReceiptDoc.vue';
import { useRouter } from 'vue-router';
import type { ReceiptKind } from '@/components/documents/journal/journal.types.js';


const ov = useReceiptDocOverlay();
const router = useRouter();

// ремоунт на каждый новый «экран»: новый документ/другой документ —
// компонент всегда стартует с чистым состоянием
const overlayKey = computed(() =>
  ov.state ? `${ov.state.kind}:${ov.state.docId ?? 'new'}` : 'closed',
);

function onClosed(targetKind?: ReceiptKind): void {
  ov.close();
  if (targetKind) {
    void router.push({ name: 'receipt-journal', params: { kind: targetKind } });
  }
}

</script>

<style scoped>
.doc-overlay {
  position: absolute;
  inset: 0;
  z-index: 10;              /* выше содержимого страницы, ниже диалогов EP (2000+) */
  display: flex;
  flex-direction: column;
  background: var(--el-bg-color);
}
</style>
