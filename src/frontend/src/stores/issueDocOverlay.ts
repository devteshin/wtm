// src/stores/issueDocOverlay.ts
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { IssueKind } from '@/components/documents/journal/journal.types';

export interface IssueOverlayPresets {
  presetOperationId?: number;  // операторский режим: списание на операцию
  presetWarehouseId?: number;
}

export interface IssueOverlayState {
  kind: IssueKind;
  docId: number | null;        // null = новый документ
  presets?: IssueOverlayPresets;
}

export const useIssueDocOverlay = defineStore('issueDocOverlay', () => {
  const state = ref<IssueOverlayState | null>(null);

  // ---------- геттеры: единая точка доступа к экрану ----------
  const open = computed(() => state.value !== null);
  const kind = computed(() => state.value?.kind ?? null);
  const docId = computed(() => state.value?.docId ?? null);
  const presets = computed(() => state.value?.presets);

  /** kind сохранённого документа — журнал читает после close() и сбрасывает через resetSaved */
  const savedKind = ref<IssueKind | null>(null);

  // ---------- открытие экранов ----------
  function openNew(k: IssueKind, p?: IssueOverlayPresets): void {
    savedKind.value = null;
    state.value = { kind: k, docId: null, presets: p };
  }

  function openDoc(k: IssueKind, id: number,
                  p?: IssueOverlayPresets): void {
    savedKind.value = null;
    state.value = { kind: k, docId: id, presets: p };
  }

  function close(): void {
    state.value = null;
  }

  // ---------- сигнал журналу перечитать страницу ----------
  // Документ зовёт при успешном сохранении; оверлей в этот момент ещё открыт.
  // Журнал срабатывает на savedKind после закрытия оверлея и вызывает resetSaved().
  function markSaved(k: IssueKind): void {
    savedKind.value = k;
  }

  function resetSaved(): void {
    savedKind.value = null;
  }

  return { state, open, kind, docId, presets, savedKind, openDoc, openNew, markSaved, resetSaved, close };
});
