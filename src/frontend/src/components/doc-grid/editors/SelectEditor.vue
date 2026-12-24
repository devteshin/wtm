<!-- src/components/doc-grid/editors/SelectEditor.vue -->

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import type { ICellEditorParams } from 'ag-grid-community';

type SelectOption = { id: number; name: string };

// ref на компонент селекта — для программной фокусировки при старте правки
const selectRef = ref<{ focus: () => void } | null>(null);

/** токен служебной опции «Создать …» — не пересекается с реальными id */
const CREATE_TOKEN = '__create__';

const props = defineProps<{
  params: ICellEditorParams & {
    options: SelectOption[];
    onCreate?: (name: string, ctx: { rowId: string; colId: string }) => void;
  };
}>();

const editorWidth = computed(() => `${props.params.column.getActualWidth()}px`);

/** опция списка: значение — реальный id (number) или служебный токен (string) */
type V2Option = { label: string; value: number | string };

const v2Options = computed<V2Option[]>(() => {
  const all: V2Option[] = (props.params.options ?? [])
    .map((o) => ({ label: o.name, value: o.id }));
  const q = query.value.trim().toLowerCase();
  const filtered = q ? all.filter((o) => o.label.toLowerCase().includes(q)) : all;
  // «Создать» — только когда родитель умеет обрабатывать создание
  if (
    props.params.onCreate != null && q &&
    !all.some((o) => o.label.trim().replace(/\s+/g, ' ').toLowerCase() === q)
  ) {
    filtered.push({ label: `Создать «${query.value.trim()}»`, value: CREATE_TOKEN });
  }

  return filtered;
});

// union-модель: select-v2 может временно держать токен —
// getValue отфильтрует его по typeof, токен в ячейку не уйдёт
const value = ref<number | string | null>(null);
const original = ref<number | null>(null);
const query = ref('');
const dropdownOpen = ref(false);

// при обрыве правки — прежнее значение, а не токен
function getValue(): number | null {
  return typeof value.value === 'number' ? value.value : (original.value ?? null);
}
function commit(): void { props.params.stopEditing(); }
defineExpose({ getValue });

function onSelect(v: number | string | null): void {
  if (v === CREATE_TOKEN) {
    const text = query.value.trim();
    value.value = original.value;          // правку не коммитим
    props.params.stopEditing();            // редактор закрывается ДО диалога
    query.value = '';
    props.params.onCreate?.(text, {
      rowId: String(props.params.node?.id ?? ''),
      colId: String(props.params.colDef.field ?? ''),
    });
    return;
  }
  commit();
}

function onFilter(q: string): void { query.value = q; }

function onVisibleChange(v: boolean): void {
  dropdownOpen.value = v;
  if (v) query.value = '';                 // новое открытие — без прежнего фильтра
  if (!v) commit();
}

function onEsc(e: KeyboardEvent): void {
  // EP уже отработал свой Esc (он слушает глубже, на инпуте).
  // Не даём событию дойти до AG Grid — иначе грид отменит правку целиком.
  e.stopPropagation();
  if (!dropdownOpen.value) commit();
}

// оболочка нужна, чтобы найти внутренний инпут селекта
const shellRef = ref<HTMLElement | null>(null);

// имя текущего значения ячейки — источник подстановки
const selectedLabel = computed(() =>
  (props.params.options ?? []).find((o) => o.id === props.params.value)?.name ?? '');

onMounted(() => {
  original.value = (props.params.value as number) ?? null;
  value.value = original.value;

  requestAnimationFrame(() => {
    const input = shellRef.value?.querySelector<HTMLInputElement>('input');
    if (!input) return;

    input.focus();
    input.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    const key = props.params.eventKey;
    if (key && key.length === 1) {
      // правка с клавиатуры — как раньше, пишем с чистого листа
      input.value = key;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (selectedLabel.value) {
      // вход в ячейку без ввода — подставляем имя, курсор в конец:
      // можно дописать « 4%» и уйти в «Создать …»
      const label = selectedLabel.value;
      input.value = label;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.setSelectionRange(label.length, label.length);
    }
  });
});

</script>

<template>
  <div ref="shellRef" class="select-editor-shell">
    <el-select-v2
      ref="selectRef"
      v-model="value"
      :options="v2Options"
      :teleported="false"
      filterable
      :filter-method="onFilter"
      default-first-option
      :fit-input-width="true"
      :style="{ width: editorWidth }"
      size="small"
      @change="onSelect"
      @visible-change="onVisibleChange"
      @keydown.esc="onEsc"
    />
  </div>
</template>

<style scoped>
.select-editor-shell {
  width: 100%;
}

</style>  