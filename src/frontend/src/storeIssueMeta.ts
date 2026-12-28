// src/storeIssueMeta.ts
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import useApplicationStore from '@/store';

export type IssueMetaKey =
  | 'materials' | 'warehouses' | 'customers' | 'operations';

export const useIssueMetaStore = defineStore('issue_meta', () => {
  const appStore = useApplicationStore();
  const api = appStore.api;

  interface MetaLists {
    materials:  frontend.IMetaOption[];
    warehouses: frontend.IMetaOption[];
    customers:  frontend.IMetaOption[];
    operations: frontend.IMetaOption[];
  }

  const lists = ref<MetaLists>({
    materials: [], warehouses: [], customers: [], operations: []
  });

  const loading = ref(false);
  const loaded = ref(false);
  const error = ref<string | null>(null);

  const ready = computed(() => loaded.value && error.value === null);

  function apply(data: frontend.IIssueMeta): void {
    lists.value = {
      materials:  data.material_list ?? [],
      warehouses: data.stock_list ?? [],
      customers:  data.customer_list ?? [],
      operations: data.operation_list ?? [],
    };
  }

  let inflight: Promise<void> | null = null;

  function load(): Promise<void> {
    if (loaded.value) return Promise.resolve();
    if (inflight) return inflight;
    loading.value = true;
    error.value = null;
    inflight = api.fetchIssueMeta()
      .then((body) => { apply(body); loaded.value = true; })
      .catch((e: unknown) => {
        error.value = e instanceof Error ? e.message : 'Не удалось загрузить справочники';
      })
      .finally(() => { loading.value = false; inflight = null; });
    return inflight;
  }

  function options(key: IssueMetaKey): frontend.IMetaOption[] {
    return lists.value[key];
  }

  function keys(): IssueMetaKey[] {
    return Object.keys(lists.value) as IssueMetaKey[];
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
