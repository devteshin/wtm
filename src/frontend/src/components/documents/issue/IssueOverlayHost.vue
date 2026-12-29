<!-- src/components/documents/issue/IssueOverlayHost.vue -->
<template>
  <div v-if="ov.open" class="doc-overlay">
    <IssueDoc
      :key="overlayKey"
      :kind="ov.kind!"
      :doc-id="ov.docId"
      :preset-operation-id="ov.presets?.presetOperationId"
      :preset-warehouse-id="ov.presets?.presetWarehouseId"
      @closed="ov.close()"
      @saved="ov.markSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useIssueDocOverlay } from '@/stores/issueDocOverlay';
import IssueDoc from './IssueDoc.vue';

const ov = useIssueDocOverlay();

// ремоунт на каждый новый «экран»: новый документ/другой документ —
// компонент всегда стартует с чистым состоянием
const overlayKey = computed(() =>
  ov.state ? `${ov.state.kind}:${ov.state.docId ?? 'new'}` : 'closed',
);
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
