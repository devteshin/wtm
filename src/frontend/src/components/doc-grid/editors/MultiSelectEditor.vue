<!-- src/components/doc-grid/editors/MultiSelectEditor.vue -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import type { ICellEditorParams } from 'ag-grid-community';

const props = defineProps<{
  params: ICellEditorParams & { options: frontend.IMetaOption[] };
}>();

// обёртка — для поиска внутреннего инпута селекта (паттерн SelectEditor)
const shellRef = ref<HTMLElement | null>(null);
const selectRef = ref<{ focus: () => void } | null>(null);

const v2Options = computed(() =>
  (props.params.options ?? []).map((o) => ({ label: o.name, value: o.id })),
);

const value = ref<number[]>([]);
const dropdownOpen = ref(false);

function getValue(): number[] | null {
  return value.value.length ? value.value : null;
}

function commit(): void {
  props.params.stopEditing();
}

function onVisibleChange(v: boolean): void {
  dropdownOpen.value = v;
  if (!v) commit();
}

function onEsc(e: KeyboardEvent): void {
  // EP уже отработал свой Esc (он слушает глубже, на инпуте).
  // Не даём событию дойти до AG Grid — иначе грид отменит правку целиком.
  e.stopPropagation();
  if (!dropdownOpen.value) commit();
}

defineExpose({ getValue });

onMounted(() => {
  const initial = props.params.value;
  value.value = Array.isArray(initial) ? initial : [];

  // ag-grid после монтирования сам ставит фокус на контейнер редактора
  // и перебивает синхронный focus() — действуем кадром позже
  requestAnimationFrame(() => {
    const input = shellRef.value?.querySelector<HTMLInputElement>('input');
    if (!input) return;

    input.focus();

    // клик от двойного клика доходит до общего предка ячейки и селекта,
    // а не до самого селекта — панель открываем синтетическим кликом
    input.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    // правка по клавише: ag-grid глотает первый символ и отдаёт его
    // редактору через eventKey — вводим в инпут, встроенный фильтр сработает
    const key = props.params.eventKey;
    if (key && key.length === 1) {
      input.value = key;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
});
</script>

<template>
  <div ref="shellRef" class="multi-editor-shell">
    <el-select-v2
      ref="selectRef"
      v-model="value"
      :options="v2Options"
      multiple
      filterable
      default-first-option
      collapse-tags
      :teleported="false"
      size="small"
      class="multi-editor"
      @visible-change="onVisibleChange"
      @keydown.esc="onEsc"
    />
  </div>
</template>

<style scoped>
.multi-editor-shell {
  width: 100%;
}
</style>
