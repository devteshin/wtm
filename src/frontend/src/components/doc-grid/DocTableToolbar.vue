<!-- src/components/doc-grid/DocTableToolbar.vue -->
<script setup lang="ts">
import { ref, computed, useSlots } from 'vue';
import { Plus, Delete, BottomRight, MagicStick, ArrowDown } from '@element-plus/icons-vue';
import { ElMessageBox } from 'element-plus';

const props = defineProps<{
  /** число выделенных строк: 0 — кнопка удаления неактивна */
  selectedCount: number;
  /** высота drawer мастера заполнения; контент панели варьируется — решает документ */
  fillDrawerSize?: string;
}>();

const emit = defineEmits<{
  (e: 'add-row'): void;
  (e: 'add-rows', count: number): void;
  (e: 'remove-selected'): void;
  (e: 'fill-down'): void;
}>();

// слот fill-panel передаёт только документ с серией тар.
// Без слота кнопка «Заполнить…» рисовала бы пустой drawer — скрываем.
const slots = useSlots();
const hasFillPanel = computed(() => !!slots['fill-panel']);

const fillVisible = ref(false);

function onAddCommand(cmd: string | number | object): void {
  if (cmd === 'custom') { void askCustomCount(); return; }
  const n = Number(cmd);
  if (Number.isInteger(n) && n > 0) emit('add-rows', n);
}

// произвольное количество: промпт с проверкой на целое число и разумный потолок
async function askCustomCount(): Promise<void> {
  try {
    const { value } = await ElMessageBox.prompt(
      'Сколько строк добавить?', 'Добавить строки',
      {
        inputValue: '5',
        inputPattern: /^\d{1,3}$/,
        inputErrorMessage: 'Введите целое число от 1 до 999',
        confirmButtonText: 'Добавить',
        cancelButtonText: 'Отмена',
      },
    );
    const n = Number(value);
    if (n > 0) emit('add-rows', n);
  } catch { /* пользователь отменил — ничего не делаем */ }
}

</script>

<template>
  <div class="doc-toolbar">
    <el-tooltip content="Добавить строку" placement="top">
      <el-button :icon="Plus" circle text @click="emit('add-row')" />
    </el-tooltip>

    <el-dropdown trigger="click" @command="onAddCommand">
      <el-button :icon="ArrowDown" circle text title="Добавить несколько строк" />
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item :command="5">5 строк</el-dropdown-item>
          <el-dropdown-item :command="10">10 строк</el-dropdown-item>
          <el-dropdown-item :command="20">20 строк</el-dropdown-item>
          <el-dropdown-item command="custom" divided>Другое количество…</el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>

    <el-tooltip content="Удалить выбранные" placement="top">
      <el-button
        :icon="Delete"
        circle
        text
        type="danger"
        :disabled="props.selectedCount === 0"
        @click="emit('remove-selected')"
      />
    </el-tooltip>

    <el-tooltip content="Заполнить вниз" placement="top">
      <el-button :icon="BottomRight" circle text @click="emit('fill-down')" />
    </el-tooltip>

    <span class="doc-toolbar__separator" />

    <template v-if="hasFillPanel">
      <span class="doc-toolbar__separator" />
      <el-tooltip content="Заполнение по правилам документа" placement="top">
        <el-button :icon="MagicStick" @click="fillVisible = true">
          Заполнить…
        </el-button>
      </el-tooltip>
    </template>

    <el-drawer
      v-model="fillVisible"
      direction="btt"
      :size="props.fillDrawerSize ?? '340px'"
      :with-header="true"
      title="Заполнение таблицы"
      append-to-body
      destroy-on-close
    >
      <slot name="fill-panel" :close="() => (fillVisible = false)" />
    </el-drawer>
    
  </div>
</template>

<style scoped>
.doc-toolbar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
}

.doc-toolbar__separator {
  width: 1px;
  height: 24px;
  background: var(--el-border-color, #dcdfe6);
  margin: 0 8px;
}

:deep(.el-drawer__header) {
  margin-bottom: 8px;
  padding-bottom: 4px;
}

:deep(.el-drawer__body) {
  padding-top: 8px;
  overflow: auto;
}

:deep(.el-drawer__body) {
  overflow: auto;
}

:deep(.el-drawer__header) {
  margin-bottom: 8px;
  padding-bottom: 4px;
}

:deep(.el-drawer__body) {
  padding-top: 8px;
  overflow: auto;
}

</style>
