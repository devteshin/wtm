<!-- src/components/doc-grid/editors/MultiSelectEditor.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import type { ICellEditorParams } from 'ag-grid-community';

const props = defineProps<{
  params: ICellEditorParams & { options: frontend.IMetaOption[] };
}>();

const v2Options = computed(() =>
  (props.params.options ?? []).map((o) => ({ label: o.name, value: o.id })),
);

const value = ref<number[]>([]);
const dropdownOpen = ref(false);

onMounted(() => {
  const initial = props.params.value;
  value.value = Array.isArray(initial) ? initial : [];
});

function getValue(): number[] | null {
  return value.value.length ? value.value : null;
}

function commit(): void {
  props.params.stopEditing();
}

function onVisibleChange(v: boolean): void {
  dropdownOpen.value = v;
  if (!v) commit();
}

function onEsc(e: KeyboardEvent): void {
  // EP уже отработал свой Esc (он слушает глубже, на инпуте).
  // Не даём событию дойти до AG Grid — иначе грид отменит правку целиком.
  e.stopPropagation();
  if (!dropdownOpen.value) commit();
}

defineExpose({ getValue });
</script>

<template>
  <el-select-v2
    v-model="value"
    :options="v2Options"
    multiple
    filterable
    default-first-option
    collapse-tags
    :teleported="false"
    size="small"
    class="multi-editor"
    @visible-change="onVisibleChange"
    @keydown.esc="onEsc"
  >
  </el-select-v2>
</template>
