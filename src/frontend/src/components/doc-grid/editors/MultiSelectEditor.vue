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
    @visible-change="(v: boolean) => !v && commit()"
  >
  </el-select-v2>
</template>
