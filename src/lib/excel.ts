import * as XLSX from 'xlsx';
import { getSheetRows, sanitizeSpreadsheetCell } from './domain.ts';
import type { ClientDatabaseState, SheetKey } from './types.ts';

export const CORE_SHEET_KEYS: SheetKey[] = [
  'student level',
  'students',
  'usernames&passwords',
  'guys',
];

export const ALL_SHEET_KEYS: SheetKey[] = [
  'student level',
  'students',
  'usernames&passwords',
  'guys',
  'courses',
  'attendance',
];

function sanitizeRowsForExport(
  columns: string[],
  rows: Record<string, string | number>[]
): Record<string, string | number>[] {
  return rows.map((row) => {
    const clean: Record<string, string | number> = {};
    for (const col of columns) {
      clean[col] = sanitizeSpreadsheetCell(row[col]);
    }
    return clean;
  });
}

export function buildWorkbook(db: ClientDatabaseState): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  for (const key of ALL_SHEET_KEYS) {
    const { columns, rows } = getSheetRows(db, key);
    const worksheet = XLSX.utils.json_to_sheet(sanitizeRowsForExport(columns, rows), {
      header: columns,
    });
    XLSX.utils.book_append_sheet(wb, worksheet, key);
  }
  return wb;
}

export function exportFullDatabaseWorkbook(db: ClientDatabaseState): void {
  const wb = buildWorkbook(db);
  XLSX.writeFile(wb, 'academisheet_database.xlsx');
}

export function exportSingleSheet(
  db: ClientDatabaseState,
  sheet: SheetKey,
  format: 'xlsx' | 'csv' = 'xlsx'
): void {
  const { columns, rows } = getSheetRows(db, sheet);
  const ws = XLSX.utils.json_to_sheet(sanitizeRowsForExport(columns, rows), {
    header: columns,
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheet);
  const safeName = sheet.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
  if (format === 'csv') {
    XLSX.writeFile(wb, `${safeName}.csv`, { bookType: 'csv' });
  } else {
    XLSX.writeFile(wb, `${safeName}.xlsx`);
  }
}

export async function parseUploadedSpreadsheet(
  file: File
): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) return [];
  const ws = wb.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
}
