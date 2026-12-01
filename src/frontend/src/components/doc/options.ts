// components/doc/options.ts
import { inject } from 'vue';
import type { InjectionKey } from 'vue';
import type { MetaOption } from './types';

/** Источник опций справочников для полей шапки. Предоставляет документ. */
export type DocOptionsFn = (key: string) => MetaOption[];

export const DOC_OPTIONS: InjectionKey<DocOptionsFn> = Symbol('doc-options');

export function useDocOptions(): DocOptionsFn {
  const fn = inject(DOC_OPTIONS);
  if (!fn) {
    throw new Error('DocField: опции справочников не предоставлены (provide DOC_OPTIONS)');
  }
  return fn;
}
