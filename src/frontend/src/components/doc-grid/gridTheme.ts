// src/components/doc-grid/gridTheme.ts
import { themeQuartz } from 'ag-grid-community';

export const appGridTheme = themeQuartz.withParams({
  cellHorizontalPadding: 8,
  rowHeight: 36,
  accentColor: 'var(--el-color-primary)',
  selectedRowBackgroundColor:
    'color-mix(in srgb, var(--el-color-primary) 14%, transparent)',
  rowHoverColor:
    'color-mix(in srgb, var(--el-color-primary) 8%, transparent)',
  borderColor: 'var(--el-border-color-lighter)',
  headerBackgroundColor: 'var(--el-fill-color-light)',
});
