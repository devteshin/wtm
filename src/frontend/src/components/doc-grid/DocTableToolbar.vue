<!-- src/components/doc-grid/DocTableToolbar.vue -->
<script setup lang="ts">
import { ref, computed, useSlots } from 'vue';
import { Plus, Delete, BottomRight, MagicStick } from '@element-plus/icons-vue';

const props = defineProps<{
  /** число выделенных строк: 0 — кнопка удаления неактивна */
  selectedCount: number;
}>();

const emit = defineEmits<{
  (e: 'add-row'): void;
  (e: 'remove-selected'): void;
  (e: 'fill-down'): void;
}>();

// слот fill-panel передаёт только документ с серией тар.
// Без слота кнопка «Заполнить…» рисовала бы пустой drawer — скрываем.
const slots = useSlots();
const hasFillPanel = computed(() => !!slots['fill-panel']);

const fillVisible = ref(false);
</script>

<template>
  <div class="doc-toolbar">
    <el-tooltip content="Добавить строку" placement="top">
      <el-button :icon="Plus" circle text @click="emit('add-row')" />
    </el-tooltip>

    <el-tooltip content="Удалить выбранные" placement="top">
      <el-button
        :icon="Delete"
        circle
        text
        type="danger"
        :disabled="props.selectedCount === 0"
        @click="emit('remove-selected')"
      />
    </el-tooltip>

    <el-tooltip content="Заполнить вниз" placement="top">
      <el-button :icon="BottomRight" circle text @click="emit('fill-down')" />
    </el-tooltip>

    <span class="doc-toolbar__separator" />

    <template v-if="hasFillPanel">
      <span class="doc-toolbar__separator" />
      <el-tooltip content="Заполнение по правилам документа" placement="top">
        <el-button :icon="MagicStick" @click="fillVisible = true">
          Заполнить…
        </el-button>
      </el-tooltip>
    </template>

    <el-drawer
      v-model="hasFillPanel"
      direction="btt"
      size="160px"
      :with-header="true"
      title="Заполнение таблицы"
      append-to-body
    >
      <slot name="fill-panel" :close="() => (fillVisible = false)" />
    </el-drawer>
  </div>
</template>

<style scoped>
.doc-toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
}

.doc-toolbar__separator {
  width: 1px;
  height: 24px;
  background: var(--el-border-color, #dcdfe6);
  margin: 0 8px;
}
</style>
