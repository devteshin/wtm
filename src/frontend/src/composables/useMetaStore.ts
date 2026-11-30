// src/composables/useMetaStore.ts
// Заглушка на месте будущего store. Ключи — suppliers, supplierWhs, materials,
// operations, warehouses, materialKinds, tareKinds. Позже здесь появится кэш
// и делегирование в store.fetchXXXMeta
import { reactive } from 'vue';
import type { MetaOption } from '@/components/doc/types';

const meta = reactive<Record<string, MetaOption[]>>({});

export function useMetaStore() {
  return {
    options: (key: string): MetaOption[] => meta[key] ?? [],
    fetch: (_key: string): void => {
      /* если ключа нет в кэше — store.fetchSuppliers() и т.п. */
    },
  };
}
