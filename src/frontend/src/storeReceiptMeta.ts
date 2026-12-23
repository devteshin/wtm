// src/storeReceiptMeta.ts
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import useApplicationStore from '@/store';

export type MetaKey =
  | 'materials' | 'warehouses' | 'supplierWhs' | 'suppliers'
  | 'operations' | 'materialKinds' | 'materialGroups' | 'tareKinds';

export const useReceiptMetaStore = defineStore('receipt_meta', () => {
  const appStore = useApplicationStore();
  const api = appStore.api;

  interface MetaLists {
    materials:      frontend.IMetaOption[];
    warehouses:     frontend.IMetaOption[];
    supplierWhs:    frontend.IMetaOption[];
    suppliers:      frontend.IMetaOption[];
    operations:     frontend.IMetaOption[];
    materialKinds:  frontend.IMetaOption[];
    materialGroups: frontend.IMetaOption[];
    tareKinds:      frontend.ITareOption[];   
  }

  const lists = ref<MetaLists>({
    materials: [], warehouses: [], supplierWhs: [], suppliers: [],
    operations: [], materialKinds: [], materialGroups: [], tareKinds: []
  });

  const loading = ref(false);
  const loaded = ref(false);
  const error = ref<string | null>(null);

  const ready = computed(() => loaded.value && error.value === null);

  function apply(data: frontend.IReceiptMeta): void {
    lists.value = {
      materials:      data.material_list ?? [],
      warehouses:     data.stock_list ?? [],
      supplierWhs:    data.stock_list ?? [],
      suppliers:      data.supplier_list ?? [],
      operations:     data.operation_list ?? [],
      materialKinds:  data.shape_options ?? [],
      materialGroups: data.material_group_list ?? [],
      tareKinds:      data.tare_options ?? [],
    };
  }

  let inflight: Promise<void> | null = null;

  function load(): Promise<void> {
    if (loaded.value) return Promise.resolve();
    if (inflight) return inflight;
    loading.value = true;
    error.value = null;
    inflight = api.fetchReceiptMeta()
      .then((body) => { apply(body); loaded.value = true; })
      .catch((e: unknown) => {
        error.value = e instanceof Error ? e.message : 'Не удалось загрузить справочники';
      })
      .finally(() => { loading.value = false; inflight = null; });
    return inflight;
  }

  function options(key: MetaKey): frontend.IMetaOption[] {
    return lists.value[key];
  }

  function keys(): MetaKey[] {
    return Object.keys(lists.value) as MetaKey[];
  }

  /** добавить материал в справочник без перезагрузки всей меты */
  function addMaterial(opt: frontend.IMetaOption): void {
    lists.value.materials.push(opt);
  }

  function addOperation(opt: frontend.IMetaOption): void {
    lists.value.operations.push(opt);
  }


  return { lists, loading, loaded, ready, error, load, options, keys, addMaterial, addOperation };
});
