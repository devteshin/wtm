// src/components/documents/shared/fill-panel.ts
export interface NumRange { from: number; to: number }

export interface SeriesFillPayload {
  startNumber: number;
  count: number;
  material: number | null;
  materialKind: number[] | null;
  materialGroup: number | null;
  tareKind: number | null;
}

/** свободные диапазоны из занятых в границах [lo, hi] */
export function computeFreeRanges(occupied: NumRange[], lo = 1, hi = MAX_TARE_NUM): NumRange[] {
  const sorted = [...occupied].sort((a, b) => a.from - b.from);
  const free: NumRange[] = [];
  let cur = lo;
  for (const r of sorted) {
    if (r.to < cur) continue;
    if (r.from > hi) break;
    if (r.from > cur) free.push({ from: cur, to: Math.min(r.from - 1, hi) });
    cur = Math.max(cur, r.to + 1);
    if (cur > hi) break;
  }
  if (cur <= hi) free.push({ from: cur, to: hi });
  return free;
}

/** занятые диапазоны, пересекающиеся с [from, to] */
export function rangesIntersect(occupied: NumRange[], from: number, to: number): NumRange[] {
  return occupied.filter((r) => from <= r.to && to >= r.from);
}

export const MAX_TARE_NUM = 1_000_000;