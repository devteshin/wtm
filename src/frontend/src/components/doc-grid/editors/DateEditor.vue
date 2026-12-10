<!-- src/components/doc-grid/editors/DateEditor.vue -->
<script setup lang="ts">
import { ref, onMounted } from 'vue';
import type { ICellEditorParams } from 'ag-grid-community';

const props = defineProps<{
  params: ICellEditorParams & { /** нижняя граница дат, ISO */ min?: string };
}>();

const value = ref<string | null>(null);
const original = ref<string | null>(null);

// при обрыве правки — прежнее значение, а не null
function getValue(): string | null { return value.value ?? original.value ?? null; }
function commit(): void { props.params.stopEditing(); }
defineExpose({ getValue });

const popupOpen = ref(false);

function onVisibleChange(v: boolean): void {
  popupOpen.value = v;
  if (!v) commit(); // выбор даты закрывает панель — коммит здесь
}

function onEsc(e: KeyboardEvent): void {
  // EP уже отработал свой Esc (закрыл панель); не даём событию дойти до AG Grid
  e.stopPropagation();
  if (!popupOpen.value) commit();
}

onMounted(() => {
  original.value = (props.params.value as string) ?? null;
  value.value = original.value; // иначе открытие на заполненной ячейке стирает дату
});
</script>

<template>
  <el-date-picker
    v-model="value"
    type="date"
    :teleported="false"
    :clearable="false"
    format="DD.MM.YYYY"
    value-format="YYYY-MM-DD"
    size="small"
    @visible-change="onVisibleChange"
    @keydown.esc="onEsc"
  />
</template>

<style scoped>
:deep(.el-date-editor) {
  width: 100%;
  height: 100%;
  --el-input-height: 100%;
}
</style>
