<!-- src/components/doc/DocHeaderForm.vue -->
<script setup lang="ts">
import { computed, ref } from 'vue';
import type { FormInstance } from 'element-plus';
import DocField from './DocField.vue';
import type { HeaderFieldDef } from './types';

const model = defineModel<Record<string, any>>({ required: true });
const props = defineProps<{ fields: HeaderFieldDef[] }>();

const formRef = ref<FormInstance | null>(null);

defineExpose({
  validate: (): Promise<boolean> =>
    formRef.value
      ? formRef.value.validate().then(() => true).catch(() => false)
      : Promise.resolve(true),
  resetFields: (): void => formRef.value?.resetFields(),
});

const visibleFields = computed(() => props.fields.filter(f => f.hidden !== true))

</script>

<template>
  <el-form ref="formRef" :model="model" label-position="top" class="doc-form">
    <el-row :gutter="12">
      <el-col v-for="f in visibleFields" :key="f.prop" :span="f.span ?? 24">
        <el-form-item :label="f.label" :prop="f.prop" :rules="f.rules">
          <DocField v-model="model[f.prop]" :field="f" class="field-full" />
        </el-form-item>
      </el-col>
    </el-row>

    <!-- кнопки документа: предметная часть, форме не принадлежат -->
    <slot name="actions" />
  </el-form>
</template>

<style scoped>
.doc-form {
  height: 100%;
  overflow-y: auto;
  padding: 16px;
  box-sizing: border-box;
}

.field-full {
  width: 100%;
}
</style>
