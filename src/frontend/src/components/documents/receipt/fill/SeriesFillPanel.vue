// src/documents/receipt/fill/SeriesFillPanel.vue
<script setup lang="ts">
import { ref } from 'vue';
import type { SeriesFillPayload } from '@/components/documents/shared/fill-panel';

const props = withDefaults(
  defineProps<{
    /** стартовое значение начального номера */
    initialStartNumber?: number;
    /** стартовое количество элементов */
    initialCount?: number;
  }>(),
  {
    initialStartNumber: 201,
    initialCount: 1,
  },
);

const emit = defineEmits<{
  (e: 'fill', payload: SeriesFillPayload): void;
}>();

const form = ref({
  startNumber: props.initialStartNumber,
  count: props.initialCount,
});

const onSubmit = (): void => {
  if (form.value.count < 1) return;
  emit('fill', { ...form.value });
};

</script>

<template>
  <el-form :inline="true" @submit.prevent="onSubmit">
    <el-form-item label="Начальный номер">
      <el-input-number v-model="form.startNumber" :min="1" :step="1" :controls="false" />
    </el-form-item>
    <el-form-item label="Кол-во элементов">
      <el-input-number v-model="form.count" :min="1" :step="1" :controls="false" />
    </el-form-item>
    <el-form-item>
      <el-button type="primary" native-type="submit">Добавить серию</el-button>
    </el-form-item>
  </el-form>
</template>
