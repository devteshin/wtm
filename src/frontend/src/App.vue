//src/App.vue
<template>
  <el-container class="app-shell">
    <el-header v-if="isAuth"><HeaderApp /></el-header>
    <div class="workspace">
      <el-main>
        <router-view v-slot="{ Component }"><component :is="Component" /></router-view>
      </el-main>
      <ReceiptOverlayHost />
      <IssueOverlayHost />
    </div>
  </el-container>
</template>

<script setup lang="ts">
import HeaderApp from "@/components/HeaderApp.vue";
import useApplicationStore from "@/store";
import { storeToRefs} from "pinia";
import ReceiptOverlayHost from '@/components/documents/receipt/ReceiptOverlayHost.vue';
import IssueOverlayHost from '@/components/documents/issue/IssueOverlayHost.vue';

const { isAuth } = storeToRefs(useApplicationStore());
</script>
<style lang="scss">
@import "element-plus/dist/index.css";
@import "@/styles.css";
@import "@/assets/theme.css";

.workspace {
  position: relative;      /* якорь для оверлея */
  flex: 1 1 auto;          /* забирает роль el-main в цепочке */
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
}


</style>
