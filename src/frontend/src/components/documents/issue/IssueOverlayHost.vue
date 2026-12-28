<!-- src/components/documents/issue/IssueOverlayHost.vue -->
<template>
  <el-drawer v-if="ov.kind" :model-value="true" size="95%" destroy-on-close
             @closed="onDrawerClosed">
    <IssueDoc
      :kind="ov.kind"
      :doc-id="ov.docId"
      :lock-type="ov.presets?.lockType"
      :preset-operation-id="ov.presets?.presetOperationId"
      :preset-warehouse-id="ov.presets?.presetWarehouseId"
      @saved="ov.markSaved"
      @closed="ov.close()" />
  </el-drawer>
</template>

<script setup lang="ts">
import { useIssueDocOverlay } from '@/stores/issueDocOverlay';
import IssueDoc from './IssueDoc.vue';

const ov = useIssueDocOverlay();
const onDrawerClosed = (): void => { if (ov.kind) ov.close(); };
</script>
