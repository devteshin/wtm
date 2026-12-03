console.log('SelectEditor: module loaded');

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import type { ICellEditorParams } from 'ag-grid-community';

const props = defineProps<{
  params: ICellEditorParams & { options: frontend.IMetaOption[] };
}>();
console.log('SelectEditor: setup run');


const v2Options = computed(() =>
  (props.params.options ?? []).map((o) => ({ label: o.name, value: o.id })),
);

const value = ref<number | null>(null);

function getValue(): number | null { return value.value ?? null; }
function commit(): void { props.params.stopEditing(); }
defineExpose({ getValue });

onMounted(() => {
  console.log('SelectEditor: mounted, options:', Array.isArray(props.params.options)
    ? props.params.options.length : props.params.options);
});

</script>

<template>
  <el-select-v2
    v-model="value"
    :options="v2Options"
    :teleported="false"
    filterable
    default-first-option
    size="small"
    @change="commit"
    @visible-change="(v: boolean) => !v && commit()"
  >
  </el-select-v2>
</template>
