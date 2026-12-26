// src/stores/receiptDocOverlay.ts
import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { ReceiptKind } from '@/components/documents/journal/journal.types';

/** открытый документ: docId = null — новый, иначе — существующий */
export interface DocOverlayState {
  kind: ReceiptKind;
  docId: number | null;
}

export const useReceiptDocOverlay = defineStore('receipt_doc_overlay', () => {
  const state = ref<DocOverlayState | null>(null);

  const open = computed(() => state.value !== null);
  const kind = computed(() => state.value?.kind ?? null);
  const docId = computed(() => state.value?.docId ?? null);

  const savedKind = ref<ReceiptKind | null>(null);

  function openNew(k: ReceiptKind): void {
    state.value = { kind: k, docId: null };
  }
  function openDoc(k: ReceiptKind, id: number): void {
    state.value = { kind: k, docId: id };
  }
  function close(): void {
    state.value = null;
  }

  function markSaved(k: ReceiptKind): void { savedKind.value = k; }
  
  function resetSaved(): void {
    savedKind.value = null;
  }

  return { state, open, kind, docId, savedKind, openNew, openDoc, close, markSaved, resetSaved };
});
