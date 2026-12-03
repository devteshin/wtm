<script setup lang="ts">
import { ref } from 'vue';

const props = defineProps<{
  options: frontend.IMetaOption[];
  initial: number[] | null;
}>();
const emit = defineEmits<{ done: [value: number[] | null] }>();

const value = ref<number[]>(props.initial ?? []);

function commit(): void {
  emit('done', value.value.length ? value.value : null);
}
</script>

<template>
  <el-select
    v-model="value"
    multiple
    filterable
    default-first-option
    :teleported="false"
    size="small"
    class="multi-editor"
    @change="commit"
    @visible-change="(v: boolean) => !v && commit()"
  >
    <el-option v-for="o in options" :key="o.id" :label="o.name" :value="o.id" />
  </el-select>
</template>
