<!-- src/documents/receipt/fill/SeriesFillPanel.vue -->
<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useReceiptMetaStore } from '@/storeReceiptMeta';
import {
  type SeriesFillPayload, type NumRange,
  computeFreeRanges, rangesIntersect, MAX_TARE_NUM
} from '@/components/documents/shared/fill-panel';
import CreatableSelect from '@/components/shared/CreatableSelect.vue';
import { FolderOpened } from '@element-plus/icons-vue';

const props = withDefaults(defineProps<{
  initialStartNumber?: number;
  initialCount?: number;
  /** опции материала: список операции или весь справочник — решает родитель */
  materialOptions?: { id: number; name: string }[];
  materialOptionsLoading?: boolean;
  /** список ограничен операцией — показываем ссылку «показать все» */
  materialsLimited?: boolean;
  /** операция в шапке; null — панель показывает подсказку */
  operationId?: number | null;
  /** занятые диапазоны № тары выбранного материала */
  occupiedRanges?: NumRange[] | null;
  /** показывать подсказку про операцию; решает родитель по типу документа */
  showOperationHint?: boolean;
  /** создание материала на месте; нет — опции «Создать» не будет */
  createMaterial?: (name: string) => Promise<number | null>;

}>(), {
  initialStartNumber: 1,
  initialCount: 1,
  materialOptions: () => [],
  materialOptionsLoading: false,
  materialsLimited: false,
  operationId: null,
  occupiedRanges: null,
  showOperationHint: false,
});

const emit = defineEmits<{
  (e: 'fill', payload: SeriesFillPayload): void;
  (e: 'use-all-materials'): void;
  (e: 'material-picked', materialId: number | null): void;
}>();

const meta = useReceiptMetaStore();

const formatRange = (r: NumRange): string => {
  if (r.to >= MAX_TARE_NUM) return `${r.from}…`;   // хвост без верхней границы
  if (r.from === r.to) return `${r.from}`;         // вырожденный: одно число
  return `${r.from}–${r.to}`;
};

const form = ref({
  startNumber: props.initialStartNumber,
  count: props.initialCount,
  material: null as number | null,
  materialKind: null as number[] | null,
  materialGroup: null as number | null,
  tareKind: null as number | null,
});

const freeRanges = computed(() =>
  props.occupiedRanges ? computeFreeRanges(props.occupiedRanges, 1, MAX_TARE_NUM) : null);

const shownFree = computed(() => (freeRanges.value ?? []).slice(0, 4));

const collided = computed(() =>
  props.occupiedRanges && form.value.material != null
    ? rangesIntersect(props.occupiedRanges,
        form.value.startNumber, form.value.startNumber + form.value.count - 1)
    : []);

/** ближайший свободный номер не раньше текущего старта */
const suggestion = computed(() => {
  const fr = freeRanges.value;
  if (!fr || !fr.length) return null;
  return fr.find((r) => r.to >= form.value.startNumber)?.from ?? fr[0].from;
});

// диапазоны пришли — если старт попал в занятое, тихо уводим на первый свободный
watch(() => props.occupiedRanges, (ranges) => {
  if (!ranges || !ranges.length) return;
  if (rangesIntersect(ranges, form.value.startNumber, form.value.startNumber).length) {
    const first = computeFreeRanges(ranges, 1, MAX_TARE_NUM)[0];
    if (first) form.value.startNumber = first.from;
  }
});

const onMaterialChange = (id: number | null): void => emit('material-picked', id);

const onSubmit = (): void => {
  if (form.value.count < 1) return;
  emit('fill', {
    ...form.value,
    materialKind: form.value.materialKind ? [...form.value.materialKind] : null,
  });
};
</script>

<template>
  <div class="series-fill">
    <el-alert  v-if="showOperationHint && operationId == null" :closable="false" type="info" show-icon
      title="Выберите операцию в шапке документа — список материалов в мастере станет короче и точнее" />

    <el-form class="series-form" @submit.prevent="onSubmit">
      <div class="fill-row">

        <el-form-item label="Материал">
          <div class="material-field">
            <CreatableSelect
              v-model="form.material"
              :options="materialOptions"
              :loading="materialOptionsLoading"
              class="material-select"
              :on-create="createMaterial"
              @change="onMaterialChange" />
            <el-tooltip content="Загрузить все опции" placement="top">
              <el-button
                v-if="materialsLimited"
                class="all-materials-btn"
                :icon="FolderOpened"
                text
                @click="emit('use-all-materials')" />
            </el-tooltip>
          </div>
        </el-form-item>

        <el-form-item label="Вид материала">
          <el-select v-model="form.materialKind" multiple collapse-tags collapse-tags-tooltip
                    clearable placeholder="не задан" style="width: 180px">
            <el-option v-for="o in meta.options('materialKinds')" :key="o.id" :label="o.name" :value="o.id" />
          </el-select>
        </el-form-item>

        <el-form-item label="Группа материала">
          <el-select v-model="form.materialGroup" filterable clearable placeholder="не задан" style="width: 160px">
            <el-option v-for="o in meta.options('materialGroups')" :key="o.id" :label="o.name" :value="o.id" />
          </el-select>
        </el-form-item>

        <el-form-item label="Вид тары">
          <el-select v-model="form.tareKind" filterable clearable placeholder="не задан" style="width: 160px">
            <el-option v-for="o in meta.options('tareKinds')" :key="o.id" :label="o.name" :value="o.id" />
          </el-select>
        </el-form-item>
      </div>

      <div class="fill-row fill-row--numbers">
        <el-form-item label="Начальный номер">
          <el-input-number v-model="form.startNumber" :min="1" :step="1" :controls="false" />
        </el-form-item>

        <el-form-item label="Кол-во элементов">
          <el-input-number v-model="form.count" :min="1" :step="1" :controls="false" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" native-type="submit" :disabled="collided.length > 0">
            Добавить серию
          </el-button>
        </el-form-item>
      </div>
    </el-form>

    <div v-if="form.material != null" class="free-block">
      <template v-if="freeRanges && freeRanges.length">
        <span class="free-label">Свободные номера:</span>
        <el-tag v-for="r in shownFree" :key="r.from" size="small" type="success" class="free-tag">
           {{ formatRange(r) }}
        </el-tag>
        <el-tag v-if="freeRanges.length > shownFree.length" size="small" type="info">
          ещё {{ freeRanges.length - shownFree.length }}
        </el-tag>
      </template>
      <span v-else-if="freeRanges" class="no-free">
        Свободных номеров не найдено — материал полностью оприходован
      </span>

      <div v-for="c in collided" :key="c.from" class="collision">
        Номера {{ c.from }}–{{ c.to }} уже оприходованы.
        <template v-if="suggestion != null">
          Ближайший свободный: {{ suggestion }}.
          <el-link type="primary" :underline="false"
                   @click="form.startNumber = suggestion">перенести</el-link>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.all-materials { margin-left: 8px; }
.free-block { margin: 4px 0 8px; font-size: 13px; }
.free-label { color: var(--el-text-color-secondary); margin-right: 6px; }
.free-tag { margin-right: 6px; font-size: 13px;}
.no-free { color: var(--el-color-danger); }
.collision { color: var(--el-color-danger); margin-top: 4px; }

.series-fill > .el-alert {
  margin-bottom: 10px;
}

.fill-row {
  display: flex;
  gap: 16px;
  align-items: flex-end;
  flex-wrap: wrap;
}
.fill-row + .fill-row {
  margin-top: 4px;
}

.material-field {
  display: flex;
  align-items: center;
  gap: 4px;
}

.material-select {
  width: 280px;   
}

.all-materials-btn {
  flex: none;
}

</style>
