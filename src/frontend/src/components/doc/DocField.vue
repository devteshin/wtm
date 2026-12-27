<!-- src/components/doc/DocField.vue -->
<script setup lang="ts">
import { computed } from 'vue';
import type { HeaderFieldDef } from './types';
import { useDocOptions } from './options';
import CreatableSelect from '@/components/shared/CreatableSelect.vue';

defineOptions({ inheritAttrs: false });

const props = defineProps<{ field: HeaderFieldDef }>();
const value = defineModel<any>({ required: true });

const optionsFn = useDocOptions();

// Статичные options приоритетны (docType); иначе — мета-справочник по ключу
const options = computed(() =>
  props.field.options ?? optionsFn(props.field.meta ?? ''),
);

// классы/пропсы, навешанные снаружи, пробрасываем на контрол
</script>

<template>
  <el-input
    v-if="field.type === 'text'"
    v-model="value"
    v-bind="$attrs"
    :placeholder="field.placeholder"
    :disabled="field.disabled === true"
  />
  <el-input-number
    v-else-if="field.type === 'number'"
    v-model="value"
    v-bind="$attrs"
    :controls="false"
    :disabled="field.disabled === true"
  />
  <el-date-picker
    v-else-if="field.type === 'date'"
    v-model="value"
    v-bind="$attrs"
    type="date"
    :clearable="false"
    format="DD.MM.YYYY"
    value-format="YYYY-MM-DD"
    :disabled="field.disabled === true"
  />

  <CreatableSelect
    v-else-if="field.onCreate"
    :model-value="value"
    :options="options"
    :on-create="field.onCreate"
    :placeholder="field.label"
    :clearable="field.clearable ?? true"
    :disabled="field.disabled === true"
    @update:model-value="value = $event"
  />
  
  <el-select 
    v-else
    v-model="value"
    v-bind="$attrs"
    filterable
    :clearable="field.clearable ?? true"
    :placeholder="field.label"
    :disabled="field.disabled === true"
  >
    <el-option v-for="o in options" :key="o.id" :label="o.name" :value="o.id" />
  </el-select>
</template>
