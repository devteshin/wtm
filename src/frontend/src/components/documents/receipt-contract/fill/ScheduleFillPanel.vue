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
        <el-input-number v-model="count" :min="1" :max="120" :precision="0" />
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
          <small class="weight-hint">— поровну, остаток в последней отгрузке</small>
        </span>
        <span v-else class="weight-hint">— нечего распределять</span>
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
      <el-button type="primary" :disabled="remaining <= 0" @click="onApply">Заполнить</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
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
const count = ref(1);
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

/** +N дней к ISO-дате, без часовых сюрпризов — только UTC-арифметика */
const addDays = (iso: string, days: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
};

const reset = (): void => {
  mode.value = 'append';
  startDate.value = new Date().toISOString().slice(0, 10);
  count.value = 1;
  intervalDays.value = 14;
  receiptOffset.value = 3;
  shiftFrom.value = '';
  shiftDays.value = 7;
};

const onApply = (): void => {
  if (!startDate.value) {
    ElMessage.warning('Укажите дату первой отгрузки');
    return;
  }
  const total = remaining.value;
  if (total <= 0) return;

  const n = count.value;
  const base = Math.floor(total / n);
  const remainder = total - base * n;     // копейки распределения уходят в последнюю строку

  const rows: ScheduleRow[] = Array.from({ length: n }, (_, i) => {
    const shipment = addDays(startDate.value, i * intervalDays.value);
    return {
      ...emptyScheduleRow(),
      shipmentDate: shipment,
      netWeight: i === n - 1 ? base + remainder : base,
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
.weight-line { font-size: 15px; font-weight: 600; }
.weight-hint { color: var(--el-text-color-secondary); font-weight: 400; }
</style>
