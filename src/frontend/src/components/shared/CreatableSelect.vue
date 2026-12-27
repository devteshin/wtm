<!-- src/components/shared/CreatableSelect.vue -->
<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';

type Opt = { id: number; name: string };
const CREATE_TOKEN = '__create__';


const props = withDefaults(defineProps<{
  modelValue: number | null;
  options: Opt[];
  placeholder?: string;
  clearable?: boolean;
  loading?: boolean;
  disabled?: boolean;
  onCreate?: (name: string) => Promise<number | null>;
}>(), {
  placeholder: 'не задан',
  clearable: true,
  loading: false,
  disabled: false,
  onCreate: undefined,
});

const emit = defineEmits<{
  (e: 'update:modelValue', v: number | null): void;
  (e: 'change', v: number | null): void;
}>();

const query = ref('');
const prev = ref<number | null>(null);

const selectKey = ref(0);


/** значение владеет сам компонент: EP обновляется синхронно, родителю — эхо */
const inner = ref<number | null>(props.modelValue);
watch(() => props.modelValue, (v) => {
  if (v !== inner.value) inner.value = v;
});

const shellRef = ref<HTMLElement | null>(null);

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

const selectedLabel = computed(() =>
  props.options.find((o) => o.id === inner.value)?.name ?? '');

/** подставить имя выбранного в инпут — сценарий «дописать к существующему» */
function prefillQuery(): void {
  if (!selectedLabel.value) return;
  const input = shellRef.value?.querySelector<HTMLInputElement>('input');
  if (!input) return;
  input.value = selectedLabel.value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

const onFilter = (q: string): void => { query.value = q; };

const onSelect = (raw: number | string | null): void => {
  const v = raw === '' ? null : raw;
  if (v === CREATE_TOKEN) {
    const name = query.value.trim();
    const restore = prev.value;
    query.value = '';
    inner.value = null;      // токен и правка не коммитятся в модель
    selectKey.value++;       // чистый внутренний стейт вместо битого кэша подписей
    void nextTick(() => { inner.value = restore; });
    void props.onCreate?.(name).then((id) => {
      if (id != null) {
        inner.value = id;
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
  if (v) {
    prev.value = inner.value;
    void nextTick(prefillQuery);
  }
};
</script>

<template>
  <div ref="shellRef" class = "creatable-select">
    <el-select-v2
      :key="selectKey"
      v-model="inner"
      :options="shownOptions"
      :teleported="false"
      filterable
      :filter-method="onFilter"
      :loading="loading"
      :clearable="clearable"
      :placeholder="placeholder"
      :disabled="props.disabled === true"
      @change="onSelect"
      @visible-change="onVisibleChange"
    />
  </div>
</template>

<style scoped>
  .creatable-select {
    width: 100%;
  }
</style>