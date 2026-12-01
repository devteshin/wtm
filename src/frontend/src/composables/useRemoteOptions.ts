// src/components/composables/useRemoteOptions.ts
import { ref } from 'vue';

export interface RemoteOption {
  id: number;
  name: string;
}

/**
 * Remote-селект: поиск по подстроке + кнопка «загрузить все опции».
 * Источник данных передаётся вызывающим кодом — композабл не знает про стор.
 */
export function useRemoteOptions(
  search: (substring: string, limit: number) => Promise<RemoteOption[]>,
) {
  const options = ref<RemoteOption[]>([]);
  const loading = ref(false);
  /** true, пока работает поиск по подстроке; после «загрузить все» выключается */
  const remote = ref(true);

  const load = async (substring = '', limit = 100): Promise<void> => {
    loading.value = true;
    try {
      options.value = await search(substring, limit);
    } catch (e) {
      console.error(e);
    } finally {
      loading.value = false;
    }
  };

  /** remote-method для el-select */
  const onSearch = async (substring: string): Promise<void> => {
    if (substring.length < 2) {
      options.value = [];
      return;
    }
    await load(substring);
  };

  /** кнопка «показать все»: уходим в локальную фильтрацию */
  const loadAll = async (): Promise<void> => {
    remote.value = false;
    await load('', 500);
  };

  /** подставить опции для уже выбранных значений (после fetchMaterialsMeta) */
  const setByIds = (ids: readonly number[], source: RemoteOption[] | null | undefined): void => {
    if (!ids.length || !source) return;
    options.value = source.filter((o) => ids.includes(o.id));
  };

  return { options, loading, remote, load, onSearch, loadAll, setByIds };
}
