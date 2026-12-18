<!-- src/components/doc-grid/editors/DateEditor.vue -->
<script setup lang="ts">
import { ref, onMounted, nextTick } from 'vue';
import type { ICellEditorParams } from 'ag-grid-community';

const props = defineProps<{
  params: ICellEditorParams & { /** нижняя граница дат, ISO */ min?: string };
}>();

// обёртка — для поиска внутреннего инпута пикера (паттерн SelectEditor)
const shellRef = ref<HTMLElement | null>(null);
// ref на сам пикер — запасной путь открытия, если клик не открыл панель
const pickerRef = ref<{ handleOpen?: () => void } | null>(null);

const value = ref<string | null>(null);
const original = ref<string | null>(null);

// при обрыве правки — прежнее значение, а не null
function getValue(): string | null { return value.value ?? original.value ?? null; }
function commit(): void { props.params.stopEditing(); }
defineExpose({ getValue });

const popupOpen = ref(false);

function onVisibleChange(v: boolean): void {
  popupOpen.value = v;
  if (!v) commit(); // выбор даты закрывает панель — коммит здесь
}

function onEsc(e: KeyboardEvent): void {
  // EP уже отработал свой Esc (закрыл панель); не даём событию дойти до AG Grid
  e.stopPropagation();
  if (!popupOpen.value) commit();
}

onMounted(() => {
  original.value = (props.params.value as string) ?? null;
  value.value = original.value;

  requestAnimationFrame(() => {
    const input = shellRef.value?.querySelector<HTMLInputElement>('input');
    if (!input) return;

    input.focus();

    // у одиночного пикера панель открывает mousedown, а не click:
    // в picker.vue на инпуте @mousedown="onMouseDownInput", click лишь
    // останавливает всплытие — поэтому синтетический click не работал
    input.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));

    const key = props.params.eventKey;
    if (key && key.length === 1) {
      input.value = key;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    // диагностика: открылась ли панель; убрать после починки
    void nextTick(() => {
      console.log('[DateEditor] popupOpen =', popupOpen.value,
        'handleOpen =', typeof pickerRef.value?.handleOpen);
    });
  });
});
</script>

<template>
  <div ref="shellRef" class="date-editor-shell">
    <el-date-picker
      ref="pickerRef"
      v-model="value"
      type="date"
      popper-class="ag-custom-component-popup"
      :clearable="false"
      format="DD.MM.YYYY"
      value-format="YYYY-MM-DD"
      size="small"
      automatic-dropdown
      @visible-change="onVisibleChange"
      @keydown.esc="onEsc"
    />
  </div>
</template>

<style scoped>
.date-editor-shell {
  width: 100%;
  height: 100%;
}
:deep(.el-date-editor) {
  width: 100%;
  height: 100%;
  --el-input-height: 100%;
}
</style>
