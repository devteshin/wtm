// src/components/doc/types.ts
import type { FormItemRule } from 'element-plus';

export type MetaOption = { id: number; name: string };

export type HeaderFieldType = 'text' | 'number' | 'date' | 'select';

export type HeaderFieldDef = {
  prop: string;
  label: string;
  type: HeaderFieldType;
  /** ширина в колонках el-row: 12 — половина, 24 — вся строка */
  span?: number;
  placeholder?: string;
  /** ключ справочника у источника опций документа */
  meta?: string;
  clearable?: boolean;
  rules?: FormItemRule[];
  options?: { id: number; name: string }[]; // статичные options вместо меты (нужно для docType)
  hidden?: boolean;    // DocHeaderForm: v-if
  disabled?: boolean;  // прокидывается в el-input/el-select/el-date-picker
  /** создание записи на месте; есть — селект получает опцию «Создать …» */
  onCreate?: (name: string) => Promise<number | null>;
};

