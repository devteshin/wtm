// src/components/doc-grid/useEditableGrid.ts
import { ref, nextTick, onUnmounted, type Ref, type ShallowRef } from 'vue';
import type {
  GridApi, Column, CellFocusedEvent,
  CellEditingStoppedEvent, CellKeyDownEvent,
} from 'ag-grid-community';
import type { DocColDef } from '@/components/doc-grid/types';

/** colId колонки чекбоксов (ag-grid v32+, multiRow) */
export const SELECTION_COL_ID = 'ag-Grid-SelectionColumn';

type Anchor = { rowIndex: number; colId: string };

type Options<T> = {
  /** владелец массива один — тот, кто передал shallowRef */
  rows: ShallowRef<T[]>;
  /** определения колонок: отсюда берётся fillMode */
  columns: Ref<DocColDef<T>[]>;
  /** фабрика пустой строки — нужна для Enter-автодобавления */
  createRow: () => T;
  /** контейнер грида: к нему привязан маркер и DOM-поиск ячеек */
  wrap: Ref<HTMLElement | null>;
  /** структурные изменения (добавление/удаление/очистка) */
  onRowsChanged?: () => void;
  /**
   * Гейт автодобавления: Enter в последней строке добавляет новую строку
   * только если функция вернула true. Не задан — поведение прежнее
   * (добавлять всегда). График контракта передаёт canAppendScheduleRow:
   * строки должны быть заполнены полностью (все три реквизита).
   */
  canAppend?: (rows: T[]) => boolean;
};

export function useEditableGrid<T extends { id: number | string }>(options: Options<T>) {
  let api: GridApi | null = null;
  let anchor: Anchor | null = null;
  let pendingAppend = false;

  const handleVisible = ref(false);
  const handleStyle = ref<Record<string, string>>({});
  const selectedCount = ref(0);

  // ---------- служебное ----------

  // v36: event.column типизирован как Column | string | null.
  // Прямые getColId() и e.colId в событиях не работают — только хелпер.
  const colIdOf = (col: Column | string | null | undefined): string =>
    typeof col === 'string' ? col : col?.getColId() ?? '';

  const colDefOf = (colId: string): DocColDef<T> | undefined =>
    options.columns.value.find((c) => c.field === colId);

  /** редактируемость колонки в строке — та же семантика, что у canEdit в DocGrid:
      нет правила или true — редактируется; функция — решает она; false — нет */
  const isColEditable = (colId: string, rowIndex: number): boolean => {
    const def = colDefOf(colId);
    if (!def) return false;
    if (def.editable === undefined || def.editable === true) return true;
    if (def.editable === false) return false;
    const node = api?.getDisplayedRowAtIndex(rowIndex) ?? null;
    if (!node || node.rowPinned) return false;
    return def.editable({ node, data: node.data, colDef: def, rowIndex } as never);
  };


  const getApi = (): GridApi | null => api;

  const resetAnchor = (): void => {
    anchor = null;
    handleVisible.value = false;
  };

  const focusCell = (rowIndex: number, colId: string, edit = false): void => {
    if (!api) return;
    api.ensureIndexVisible(rowIndex, 'bottom');
    api.setFocusedCell(rowIndex, colId);
    if (edit) api.startEditingCell({ rowIndex, colKey: colId });
  };

  // ---------- события грида ----------

  const onGridReady = (params: { api: GridApi }): void => {
    api = params.api;
  };

  // маркер живёт у текущей ячейки; клик/навигация переносят его без правки
  const onCellFocused = (e: CellFocusedEvent): void => {
    const colId = colIdOf(e.column);
    if (e.rowIndex == null || !colId) return;
    if (colId === SELECTION_COL_ID) return;
    if (e.rowIndex >= options.rows.value.length) return;
    if (!isColEditable(colId, e.rowIndex)) { resetAnchor(); return; }   // ← новое
    anchor = { rowIndex: e.rowIndex, colId };
    requestAnimationFrame(repositionHandle);
  };

  // Enter при активном редактировании последней строки — ставим флаг.
  // Обрабатываем в onCellEditingStopped, когда навигация агрида завершена
  const onCellKeyDown = (e: CellKeyDownEvent): void => {
    const ev = e.event as KeyboardEvent | undefined;
    if (!ev || !api) return;
    if (ev.key === 'Enter' && api.getEditingCells().length > 0) {
      if (e.rowIndex === options.rows.value.length - 1) {
        // гейт: неполная последняя строка блокирует автодобавление
        if (options.canAppend && !options.canAppend(options.rows.value)) return;
        pendingAppend = true;
      }
    }
  };

  const onCellEditingStopped = (e: CellEditingStoppedEvent): void => {
    const colId = colIdOf(e.column);
    if (colId && e.rowIndex != null && e.rowIndex < options.rows.value.length) {
      anchor = { rowIndex: e.rowIndex, colId };
    }

    if (pendingAppend) {
      pendingAppend = false;
      appendRows([options.createRow()]);
      void nextTick(() => {
        // setFocusedCell вызовет onCellFocused и обновит anchor на новую строку
        focusCell(options.rows.value.length - 1, anchor?.colId ?? '', true);
      });
    }

    // изменения DOM после applyTransaction асинхронны — проверяем следующим кадром
    requestAnimationFrame(repositionHandle);
  };

  const onSelectionChanged = (): void => {
    selectedCount.value = api?.getSelectedNodes().length ?? 0;
  };

  // ---------- DOM: ячейки, позиция маркера ----------

  const cellEl = (rowIndex: number, colId: string): HTMLElement | null =>
    options.wrap.value?.querySelector(
      `div.ag-row[row-index="${rowIndex}"] [col-id="${colId}"]`,
    ) ?? null;


  /** ближайший прокручиваемый предок ячейки — вьюпорт грида.
      Класс вьюпорта меняется между версиями ag-grid, ищем по overflow.
      Фолбэк — сам wrap: у него периметр совпадает с видимой областью */
  const findScroller = (from: HTMLElement): HTMLElement => {
    const wrap = options.wrap.value;
    if (!wrap) return from;   // ячейка уже оторвана от живого wrap — вьюпорт не важен
    let node: HTMLElement | null = from.parentElement;
    while (node && node !== wrap) {
      const oy = getComputedStyle(node).overflowY;
      if (oy === 'auto' || oy === 'scroll') return node;
      node = node.parentElement;
    }
    return wrap;
  };

  /** видимая полоса тела грида: тело скроллится целиком, но сверху
      его перекрывает заголовок, снизу — pinned-строка итогов */
  const visibleBodyBand = (scroller: HTMLElement): { top: number; bottom: number; left: number; right: number } => {
    const vp = scroller.getBoundingClientRect();
    let top = vp.top;
    let bottom = vp.bottom;

    const header = options.wrap.value?.querySelector<HTMLElement>('.ag-header');
    if (header) top = Math.max(top, header.getBoundingClientRect().bottom);

    const pinned = options.wrap.value?.querySelector<HTMLElement>('.ag-pinned-bottom-viewport');
    if (pinned) bottom = Math.min(bottom, pinned.getBoundingClientRect().top);

    return { top, bottom, left: vp.left, right: vp.right };
  };  

  // в v36 у GridApi нет getCell — ищем ячейку в DOM грида
  const repositionHandle = (): void => {
    const wrap = options.wrap.value;
    if (!anchor || !wrap) { handleVisible.value = false; return; }

    const cell = wrap.querySelector<HTMLElement>(
      `.ag-row[row-index="${anchor.rowIndex}"] .ag-cell[col-id="${anchor.colId}"]`,
    );
    if (!cell) { handleVisible.value = false; return; }

    const r = cell.getBoundingClientRect();
    const scroller = findScroller(cell);
    const band = visibleBodyBand(findScroller(cell));

    // видимость — пересечение с полосой, а не вложенность: ячейка у правого
    // края грида имеет r.right === band.right и ранее отсекалась строгим <
    const visible =
      r.bottom > band.top && r.top < band.bottom &&
      r.right > band.left && r.left < band.right;
    if (!visible) { handleVisible.value = false; return; }

    // маркер 8×8 рисуется с отступом -4 от угла ячейки; у правого/нижнего края
    // притягиваем точку внутрь полосы, чтобы маркер не вылетал за вьюпорт
    const HALF = 4;
    const x = Math.min(r.right, band.right - HALF);
    const y = Math.min(r.bottom, band.bottom - HALF);

    const wrapRect = wrap.getBoundingClientRect();
    handleStyle.value = {
      left: `${x - wrapRect.left - HALF}px`,
      top: `${y - wrapRect.top - HALF}px`,
    };
    handleVisible.value = true;
  };

  // строка под указателем по rendered-элементам (агрид виртуализирует строки)
  const rowIndexFromPointer = (y: number): number | null => {
    const wrap = options.wrap.value;
    if (!wrap) return null;
    const rowEls = Array.from(wrap.querySelectorAll<HTMLElement>('div.ag-row[row-index]'));
    if (!rowEls.length) return null;

    // указатель выше первой rendered-строки — тянуть некуда (иначе
    // nearest = последняя строка и заливка прыгает в конец)
    const firstRect = rowEls[0].getBoundingClientRect();
    if (y < firstRect.top) return null;

    let nearest: HTMLElement | null = null;
    for (const el of rowEls) {
      const r = el.getBoundingClientRect();
      if (y >= r.top && y <= r.bottom) return Number(el.getAttribute('row-index'));
      nearest = el;
    }
    // указатель ниже последней rendered-строки → тянем к последней
    const lastIdx = Number(nearest?.getAttribute('row-index'));
    return Number.isNaN(lastIdx) ? null : lastIdx;
  };

  const clearHint = (): void => {
    options.wrap.value?.querySelectorAll('.fill-hint')
      .forEach((el) => el.classList.remove('fill-hint'));
  };

  const highlight = (fromRow: number, toRow: number, colId: string): void => {
    const dir = toRow >= fromRow ? 1 : -1;
    for (let i = fromRow + dir; i !== toRow + dir; i += dir) {
      cellEl(i, colId)?.classList.add('fill-hint');
    }
  };

  // ---------- протягивание ----------

  const onHandleMouseDown = (): void => {
    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('mouseup', onDragEnd);
  };

  const onDragMove = (e: MouseEvent): void => {
    if (!anchor) return;
    clearHint();
    const target = rowIndexFromPointer(e.clientY);
    if (target === null || target === anchor.rowIndex) return;
    highlight(anchor.rowIndex, target, anchor.colId);
  };

  const onDragEnd = (e: MouseEvent): void => {
    document.removeEventListener('mousemove', onDragMove);
    document.removeEventListener('mouseup', onDragEnd);
    clearHint();
    if (!api) return;
    if (!anchor) return;
    const target = rowIndexFromPointer(e.clientY);
    if (target === null || target === anchor.rowIndex) return;
    applyFill(anchor.rowIndex, target);
  };

  /**
   * Протягивание значения из fromRow в toRow по колонке якоря.
   * Режим берётся из colDef.fillMode:
   *  - 'increment' — числа, +1 за строку;
   *  - функция — значение считает вызывающая сторона (точка для предметной логики);
   *  - по умолчанию — копирование.
   */
  const applyFill = (fromRow: number, toRow: number): void => {
    if (!api) return;
    const colId = anchor!.colId;

    const srcNode = api.getDisplayedRowAtIndex(fromRow);
    if (!srcNode || srcNode.rowPinned) return;   // источник — не итоговая строка
    const src = (srcNode.data as T)[colId as keyof T] ?? null;

    const mode = colDefOf(colId)?.fillMode ?? 'copy';
    const dir = toRow >= fromRow ? 1 : -1;

    for (let i = fromRow + dir; i !== toRow + dir; i += dir) {
      if (!isColEditable(colId, i)) continue;
      const node = api.getDisplayedRowAtIndex(i);
      if (!node || node.rowPinned) break;        // в итоговую строку не пишем
      const value =
        typeof mode === 'function'
          ? mode({ colId, fromRow, toRow, offset: i - fromRow, sourceValue: src })
          : mode === 'increment' && typeof src === 'number'
            ? src + (i - fromRow)
            : src;
      node.setDataValue(colId, value);
    }
  };

  // ---------- команды ----------

  /** точечная запись значения в ячейку по id строки (это RowNode.setDataValue в v32/33) */
  const setCellValue = (rowId: string, colId: string, value: unknown): void => {
    const node = api?.getRowNode(rowId);
    if (!node || node.rowPinned) return;
    node.setDataValue(colId, value);
  };


  /** единая точка добавления: локальный массив + транзакция гриду */
  const appendRows = (newRows: T[]): void => {
    if (!newRows.length) return;
    for (const r of newRows) options.rows.value.push(r);
    api?.applyTransaction({ add: newRows });
    options.onRowsChanged?.();
  };

  const removeSelectedRows = (): void => {
    const selected = api?.getSelectedNodes() ?? [];
    if (selected.length === 0) return;
    api?.applyTransaction({ remove: selected.map((n) => n.data as T) });
    options.rows.value = options.rows.value.filter(
      (r) => !selected.some((n) => n.data === r),
    );

    // пустая таблица — якорь больше не имеет смысла
    if (options.rows.value.length === 0) resetAnchor();

    // DOM обновится асинхронно — позицию маркера проверяем следующим кадром
    requestAnimationFrame(repositionHandle);
    options.onRowsChanged?.();
  };

  const clearAll = (): void => {
    if (api && options.rows.value.length) {
      api.applyTransaction({ remove: [...options.rows.value] });
    }
    options.rows.value = [];
    resetAnchor();
    requestAnimationFrame(repositionHandle);
    options.onRowsChanged?.();
  };

  /** аналог Ctrl+D: заливаем якорную ячейку до последней строки данных */
  const fillDown = (): boolean => {
    if (!api || !anchor) return false;
    applyFill(anchor.rowIndex, options.rows.value.length - 1);
    return true;
  };

  onUnmounted(() => {
    document.removeEventListener('mousemove', onDragMove);
    document.removeEventListener('mouseup', onDragEnd);
  });

  return {
    handlers: {
      onGridReady, onCellFocused, onCellKeyDown, onCellEditingStopped,
      onSelectionChanged,
      onBodyScroll: () => requestAnimationFrame(repositionHandle),
    },
    commands: { setCellValue, appendRows, removeSelectedRows, clearAll, fillDown, focusCell, getApi },
    handleProps: { onMouseDown: onHandleMouseDown },
    handleVisible, handleStyle, selectedCount,
  };
}
