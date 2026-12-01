<!-- src/components/doc/DocField.vue -->
<script setup lang="ts">
import { computed } from 'vue';
import { useMetaStore } from '@/composables/useMetaStore';
import type { HeaderFieldDef } from './types';

// классы/пропсы, навешанные снаружи, пробрасываем на контрол
defineOptions({ inheritAttrs: false });

const props = defineProps<{ field: HeaderFieldDef }>();
const value = defineModel<any>({ required: true });

const meta = useMetaStore();
const options = computed(() => meta.options(props.field.meta ?? ''));
</script>

<template>
  <el-input
    v-if="field.type === 'text'"
    v-model="value"
    v-bind="$attrs"
    :placeholder="field.placeholder"
  />
  <el-input-number
    v-else-if="field.type === 'number'"
    v-model="value"
    v-bind="$attrs"
    :controls="false"
  />
  <el-date-picker
    v-else-if="field.type === 'date'"
    v-model="value"
    v-bind="$attrs"
    type="date"
    :clearable="false"
    format="DD.MM.YYYY"
    value-format="YYYY-MM-DD"
  />
  <el-select
    v-else
    v-model="value"
    v-bind="$attrs"
    filterable
    :clearable="field.clearable ?? true"
    :placeholder="field.label"
  >
    <el-option v-for="o in options" :key="o.id" :label="o.name" :value="o.id" />
  </el-select>
</template>
