// components/documents/receipt/useReceiptMeta.ts
import { ref } from 'vue';
import { fetchReceiptMeta } from '@/api/receipt';
import type { IMetaOption, IReceiptMeta } from './meta-types';

export type MetaKey =
  | 'materials' | 'warehouses' | 'supplierWhs' | 'suppliers'
  | 'operations' | 'materialKinds' | 'tareKinds';

type MetaStatus = 'idle' | 'loading' | 'ready' | 'error';

// синглтон: один на всё приложение, не на вызов useReceiptMeta()
const lists = ref<Record<MetaKey, IMetaOption[]>>({
  materials: [], warehouses: [], supplierWhs: [], suppliers: [],
  operations: [], materialKinds: [], tareKinds: [],
});
const status = ref<MetaStatus>('idle');
const error = ref<string | null>(null);

function apply(data: IReceiptMeta): void {
  lists.value = {
    materials:     data.material_list,
    warehouses:    data.stock_list,
    supplierWhs:   data.stock_list,    // один список, два потребителя
    suppliers:     data.supplier_list,
    operations:    data.operation_list,
    materialKinds: data.shape_options,
    tareKinds:     data.tare_options,  // там ещё tare_weight — пригодится для нетто
  };
}

export function useReceiptMeta() {
  async function load(): Promise<void> {
    if (status.value === 'loading' || status.value === 'ready') return;
    status.value = 'loading';
    try {
      apply(await fetchReceiptMeta());
      status.value = 'ready';
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Не удалось загрузить справочники';
      status.value = 'error';
    }
  }

  function options(key: MetaKey): IMetaOption[] {
    return lists.value[key];
  }

    function keys(): MetaKey[] {
    return Object.keys(lists.value) as MetaKey[];
    }
  
  return { status, error, load, options, keys };
}
