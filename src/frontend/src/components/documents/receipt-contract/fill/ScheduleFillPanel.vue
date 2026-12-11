<!-- src/components/documents/receipt-contract/fill/ScheduleFillPanel.vue -->
<template>
  <el-dialog
    :model-value="open"
    title="Заполнить график поставок"
    width="560px"
    @update:model-value="(v: boolean) => emit('update:open', v)"
    @open="reset"
  >
    <el-form label-width="170px">
      <el-form-item label="Режим">
        <el-radio-group v-model="mode">
          <el-radio-button value="append">Добавить</el-radio-button>
          <el-radio-button value="replace">Заменить</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="Дата первой отгрузки">
        <el-date-picker v-model="startDate" type="date" :clearable="false"
                        format="DD.MM.YYYY" value-format="YYYY-MM-DD" />
      </el-form-item>
      <el-form-item label="Отгрузок">
        <el-input-number v-model="count" :min="1" :max="120" :precision="0"
                         placeholder="авто" class="count-input" />
      </el-form-item>
      <el-form-item label="Вес отгрузки, кг">
        <el-input-number v-model="perShipment" :min="0" :max="999999" :precision="2"
                         placeholder="авто" class="count-input" />
      </el-form-item>
      <el-form-item label="Интервал, дней">
        <el-input-number v-model="intervalDays" :min="1" :max="365" :precision="0" />
      </el-form-item>
      <el-form-item label="Приёмка через, дней">
        <el-input-number v-model="receiptOffset" :min="0" :max="90" :precision="0" />
      </el-form-item>

      <el-form-item label="Распределить вес">
        <span v-if="remaining > 0" class="weight-line">
          {{ formatInteger(remaining) }} кг
        </span>
        <span v-else class="weight-hint">— нечего распределять</span>
      </el-form-item>
      <el-form-item v-if="preview" label="">
        <span class="weight-hint">{{ preview }}</span>
      </el-form-item>
    </el-form>

    <el-divider />

    <el-form label-width="170px">
      <el-form-item label="Сдвиг с даты">
        <el-date-picker v-model="shiftFrom" type="date" :clearable="false"
                        format="DD.MM.YYYY" value-format="YYYY-MM-DD" />
      </el-form-item>
      <el-form-item label="Сдвинуть на, дней">
        <el-input-number v-model="shiftDays" :min="-365" :max="365" :precision="0" />
      </el-form-item>
      <el-form-item>
        <el-button :disabled="!shiftFrom" @click="onShift">Сдвинуть график</el-button>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="emit('update:open', false)">Отмена</el-button>
      <el-button type="primary" :disabled="!canApply" @click="onApply">Заполнить</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { ElMessage } from 'element-plus';
import { formatInteger } from '@/utils/numberFormat';
import {
  emptyScheduleRow, computeItemTotals, computeScheduleTotals,
  type ScheduleRow,
} from '../contract.config';

const props = defineProps<{
  open: boolean;
  items: { netWeight: number | null }[];   // ContractItemRow — только вес нужен
  schedule: ScheduleRow[];
}>();

const emit = defineEmits<{
  (e: 'update:open', v: boolean): void;
  (e: 'apply', payload: { mode: 'append' | 'replace'; rows: ScheduleRow[] }): void;
  (e: 'shift', payload: { fromDate: string; days: number }): void;
}>();

const mode = ref<'append' | 'replace'>('append');
const startDate = ref('');
const count = ref<number | null>(null);          // null = вычислить
const perShipment = ref<number | null>(null);    // null = вычислить
const intervalDays = ref(14);
const receiptOffset = ref(3);
const shiftFrom = ref('');
const shiftDays = ref(7);

/** сколько веса распределяем: при replace — весь контракт, при append — остаток */
const remaining = computed(() => {
  const total = computeItemTotals(props.items as never).netWeight ?? 0;
  if (mode.value === 'replace') return Math.max(total, 0);
  const scheduled = computeScheduleTotals(props.schedule).netWeight ?? 0;
  return Math.max(total - scheduled, 0);
});

const hasCount = computed(() => count.value != null && count.value > 0);
const hasWeight = computed(() => perShipment.value != null && perShipment.value > 0);

/**
 * Сценарий по заполненности полей:
 *  both      — прямое заполнение: count × вес, остаток не трогаем;
 *  onlyCount — остаток делится поровну (прежнее поведение);
 *  onlyWeight — count = ceil(остаток / вес), последняя забирает недовес.
 */
const effectiveCount = computed<number | null>(() => {
  if (!remaining.value) return null;
  if (hasCount.value) return count.value!;
  if (hasWeight.value) return Math.ceil(remaining.value / perShipment.value!);
  return null;
});

/** человекочитаемый прогноз будущего заполнения */
const preview = computed<string>(() => {
  const n = effectiveCount.value;
  if (!n) return hasWeight.value || hasCount.value
    ? '' : '— укажите количество и/или вес отгрузки';

  if (hasWeight.value) {
    const w = perShipment.value!;
    if (hasCount.value) {
      // оба указаны: ровно n полных отгрузок, превышение/недобор — по остатку
      const total = n * w;
      const tail = total > remaining.value
        ? `— превышение остатка на ${formatInteger(total - remaining.value)} кг`
        : total < remaining.value
          ? `— останется нераспределённым ${formatInteger(remaining.value - total)} кг`
          : '— точно по остатку';
      return `${n} отгрузок × ${formatInteger(w)} кг = ${formatInteger(total)} кг ${tail}`;
    }
    // только вес: сумма = остатку, последняя забирает недовес — та же
    // формула, что в onApply: Math.min(w, remaining − w × i)
    const last = remaining.value - w * (n - 1);
    return `${n} отгрузок × ${formatInteger(w)} кг = ${formatInteger(remaining.value)} кг — последняя ${formatInteger(last)} кг`;
  }
  return `${n} отгрузок — остаток делится поровну, дробный хвост в последней`;
});

/** превышение остатка — блокируем заполнение */
const overflow = computed<boolean>(() => {
  if (!hasWeight.value || !hasCount.value) return false;
  return count.value! * perShipment.value! > remaining.value;
});

const canApply = computed(() =>
  remaining.value > 0
  && startDate.value !== ''
  && effectiveCount.value != null
  && effectiveCount.value <= 120
  && !overflow.value,
);

/** +N дней к ISO-дате, без часовых сюрпризов — только UTC-арифметика */
const addDays = (iso: string, days: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
};

const reset = (): void => {
  mode.value = 'append';
  startDate.value = new Date().toISOString().slice(0, 10);
  count.value = null;
  perShipment.value = null;
  intervalDays.value = 14;
  receiptOffset.value = 3;
  shiftFrom.value = '';
  shiftDays.value = 7;
};

const onApply = (): void => {
  const n = effectiveCount.value;
  if (!startDate.value) {
    ElMessage.warning('Укажите дату первой отгрузки');
    return;
  }
  if (!n) return;

  // вес каждой строки по выбранному сценарию
  const weights: number[] = [];
  if (hasWeight.value) {
    const w = perShipment.value!;
    for (let i = 0; i < n; i++) {
      weights.push(hasCount.value ? w : Math.min(w, remaining.value - w * i));
    }
  } else {
    const base = Math.floor(remaining.value / n);
    const remainder = remaining.value - base * n; // хвост — в последнюю строку
    for (let i = 0; i < n; i++) {
      weights.push(i === n - 1 ? base + remainder : base);
    }
  }

  const rows: ScheduleRow[] = weights.map((netWeight, i) => {
    const shipment = addDays(startDate.value, i * intervalDays.value);
    return {
      ...emptyScheduleRow(),
      shipmentDate: shipment,
      netWeight,
      receiptDate: addDays(shipment, receiptOffset.value),
    };
  });

  emit('apply', { mode: mode.value, rows });
  emit('update:open', false);
};

const onShift = (): void => {
  if (!shiftFrom.value) return;
  if (shiftDays.value === 0) {
    ElMessage.info('Сдвиг на 0 дней — нечего делать');
    return;
  }
  emit('shift', { fromDate: shiftFrom.value, days: shiftDays.value });
};
</script>

<style scoped>
.count-input { width: 160px; }
.weight-line { font-size: 15px; font-weight: 600; }
.weight-hint { color: var(--el-text-color-secondary); font-weight: 400; }
</style>
