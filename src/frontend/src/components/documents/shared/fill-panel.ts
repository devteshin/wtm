// src/components/documents/shared/fill-panel.ts
export const MAX_TARE_NUM = 1_000_000;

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

/** слить пересекающиеся/смежные диапазоны в непересекающиеся отсортированные */
export function mergeRanges(rs: NumRange[]): NumRange[] {
  const sorted = [...rs].sort((a, b) => a.from - b.from);
  const out: NumRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.from <= last.to + 1) last.to = Math.max(last.to, r.to);
    else out.push({ ...r });
  }
  return out;
}

/** занятые номера одного материала из строк документа (даже несохранённого) */
export function rangesFromRows(
  rows: { material: number | null; tareNum: number | null }[],
  materialId: number,
): NumRange[] {
  const nums = rows
    .filter((r) => r.material === materialId && r.tareNum != null)
    .map((r) => r.tareNum as number)
    .sort((a, b) => a - b);
  const out: NumRange[] = [];
  for (const n of nums) {
    const last = out[out.length - 1];
    if (last && n === last.to) continue;        // дубликат номера в строках
    if (last && n === last.to + 1) last.to = n; // продолжение диапазона
    else out.push({ from: n, to: n });
  }
  return out;
}


