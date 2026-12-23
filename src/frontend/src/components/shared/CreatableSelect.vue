<!-- src/components/shared/CreatableSelect.vue -->
<script setup lang="ts">
import { ref, computed } from 'vue';

type Opt = { id: number; name: string };
const CREATE_TOKEN = '__create__';

const props = withDefaults(defineProps<{
  modelValue: number | null;
  options: Opt[];
  placeholder?: string;
  clearable?: boolean;
  loading?: boolean;
  /** создатель: id или null (отмена/ошибка); нет — опции «Создать» не будет */
  onCreate?: (name: string) => Promise<number | null>;
}>(), {
  placeholder: 'не задан',
  clearable: true,
  loading: false,
  onCreate: undefined,
});

const emit = defineEmits<{
  (e: 'update:modelValue', v: number | null): void;
  (e: 'change', v: number | null): void;
}>();

const query = ref('');
const prev = ref<number | null>(null);

const normalize = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase();

const shownOptions = computed(() => {
  const q = query.value.trim().toLowerCase();
  const filtered = q
    ? props.options.filter((o) => o.name.toLowerCase().includes(q))
    : props.options;
  const list = filtered.map((o) => ({ value: o.id as number | string, label: o.name }));
  if (props.onCreate && q && !props.options.some((o) => normalize(o.name) === normalize(q))) {
    list.push({ value: CREATE_TOKEN, label: `Создать «${query.value.trim()}»` });
  }
  return list;
});

// свой filter-method отключает встроенную фильтрацию — фильтруем в shownOptions
const onFilter = (q: string): void => { query.value = q; };

const onSelect = (raw: number | string | null): void => {
  const v = raw === '' ? null : raw;          // clearable отдаёт ''
  if (v === CREATE_TOKEN) {
    const name = query.value.trim();
    emit('update:modelValue', prev.value);    // токен в поле не попадает
    query.value = '';
    void props.onCreate?.(name).then((id) => {
      if (id != null) {
        emit('update:modelValue', id);
        emit('change', id);
      }
    });
    return;
  }
  emit('update:modelValue', v as number | null);
  emit('change', v as number | null);
};

const onVisibleChange = (v: boolean): void => {
  if (v) { prev.value = props.modelValue; query.value = ''; }
};
</script>

<template>
  <el-select-v2
    :model-value="modelValue"
    :options="shownOptions"
    :teleported="false"
    filterable
    :filter-method="onFilter"
    :loading="loading"
    :clearable="clearable"
    :placeholder="placeholder"
    @change="onSelect"
    @visible-change="onVisibleChange"
  />
</template>
