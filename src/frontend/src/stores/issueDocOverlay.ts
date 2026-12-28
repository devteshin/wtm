// src/stores/issueDocOverlay.ts
import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { IssueKind } from '@/components/documents/issue/issue.config';

export interface IssueOverlayPresets {
  presetOperationId?: number;
  presetWarehouseId?: number;
  lockType: boolean;
}

export const useIssueDocOverlay = defineStore('issue_doc_overlay', () => {
  const kind = ref<IssueKind | null>(null);
  const docId = ref<number | null>(null);
  const presets = ref<IssueOverlayPresets | undefined>(undefined);
  const savedKind = ref<IssueKind | null>(null);

  const openDoc = (k: IssueKind, id: number, p?: IssueOverlayPresets): void => {
    kind.value = k;
    docId.value = id;
    presets.value = p;
  };

  const openNew = (k: IssueKind, p?: IssueOverlayPresets): void => {
    kind.value = k;
    docId.value = null;
    presets.value = p;
  };

  const close = (): void => { kind.value = null; docId.value = null; presets.value = undefined; };

  /** вызывается по @saved из документа: запомнить вид и закрыть — журнал перечитает */
  const markSaved = (): void => {
    savedKind.value = kind.value;
    close();
  };

  const resetSaved = (): void => { savedKind.value = null; };

  return { kind, docId, presets, savedKind, openDoc, openNew, close, markSaved, resetSaved };
});
