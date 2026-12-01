<!-- src/components/doc/DocHeaderForm.vue -->
<template>
  <el-form ref="formRef" :model="model" label-position="top" class="doc-form">
    <el-row :gutter="12">
      <el-col v-for="f in fields" :key="f.prop" :span="f.span ?? 24">
        <el-form-item :label="f.label" :prop="f.prop" :rules="f.rules">
          <el-input v-if="f.type === 'text'"
                    v-model="model[f.prop]" :placeholder="f.placeholder" />
          <el-input-number v-else-if="f.type === 'number'"
                           v-model="model[f.prop]" :controls="false" class="field-full" />
          <el-date-picker v-else-if="f.type === 'date'"
                          v-model="model[f.prop]" type="date" :clearable="false"
                          format="DD.MM.YYYY" value-format="YYYY-MM-DD" class="field-full" />
          <el-select v-else
                     v-model="model[f.prop]" :placeholder="f.label" filterable
                     :clearable="f.clearable ?? true" class="field-full">
            <el-option v-for="o in meta.options(f.meta ?? '')" :key="o.id"
                       :label="o.name" :value="o.id" />
          </el-select>
        </el-form-item>
      </el-col>
    </el-row>

    <!-- кнопки документа: предметная часть, форме не принадлежат -->
    <slot name="actions" />
  </el-form>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { FormInstance } from 'element-plus';
import { useMetaStore } from '@/composables/useMetaStore';
import type { HeaderFieldDef } from '../doc/types';

const model = defineModel<Record<string, any>>({ required: true });
defineProps<{ fields: HeaderFieldDef[] }>();

const meta = useMetaStore();
const formRef = ref<FormInstance | null>(null);

defineExpose({
  validate: (): Promise<boolean> =>
    formRef.value
      ? formRef.value.validate().then(() => true).catch(() => false)
      : Promise.resolve(true),
  resetFields: (): void => formRef.value?.resetFields(),
});
</script>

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
