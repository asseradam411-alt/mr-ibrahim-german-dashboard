import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  QrCode,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getSheetRows, suggestNextStudentId } from '../lib/domain.ts';
import {
  ALL_SHEET_KEYS,
  exportFullDatabaseWorkbook,
  exportSingleSheet,
  parseUploadedSpreadsheet,
} from '../lib/excel.ts';
import {
  GERMAN_CEFR_LEVELS,
  mergeLevelSuggestions,
} from '../lib/germanPresets.ts';
import type { ClientDatabaseState, CourseKind, SheetKey, StudentRow } from '../lib/types.ts';
import { StudentQrModal } from './StudentQrModal.tsx';

interface ExcelSheetsViewProps {
  currentUsername: string;
  isAdmin?: boolean;
  canExport?: boolean;
  db: ClientDatabaseState;
  activeSheet: SheetKey;
  onSelectSheet: (sheet: SheetKey) => void;
  onAddStudentLevel: (input: {
    levelName: string;
    code: string;
    leadInstructor: string;
    capacity: number;
  }) => Promise<void>;
  onAddStudent: (input: {
    studentId: string;
    studentName: string;
    studentLevel: string;
    studentEmail: string;
    studentPhone: string;
    parentName: string;
    parentRelation: string;
    parentPhone: string;
    parentEmail: string;
    notes?: string;
  }) => Promise<void>;
  onAddCourseOrSession: (input: {
    title: string;
    kind: CourseKind;
    gradeLevel: string;
    instructor: string;
    schedule: string;
    room: string;
  }) => Promise<void>;
  onUpdateCell: (
    sheet: SheetKey,
    rowKey: string,
    updates: Record<string, string | number>
  ) => Promise<void>;
  onDeleteRow: (sheet: SheetKey, rowKey: string) => Promise<void>;
  onImportRows: (
    sheet: SheetKey,
    rows: Record<string, unknown>[]
  ) => Promise<{ added: number; skipped: number }>;
  onClearDatabase: (mode: 'operational' | 'all') => Promise<{ wiped: boolean }>;
}

export const ExcelSheetsView: React.FC<ExcelSheetsViewProps> = ({
  currentUsername,
  isAdmin = true,
  canExport = true,
  db,
  activeSheet,
  onSelectSheet,
  onAddStudentLevel,
  onAddStudent,
  onAddCourseOrSession,
  onUpdateCell,
  onDeleteRow,
  onImportRows,
  onClearDatabase,
}) => {
  const [search, setSearch] = useState('');
  const [editingCell, setEditingCell] = useState<{
    rowKey: string;
    col: string;
  } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [qrStudent, setQrStudent] = useState<StudentRow | null>(null);

  // Quick Add Row state
  const [showAddRow, setShowAddRow] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Add Student Level fields
  const [levelName, setLevelName] = useState('');
  const [levelCode, setLevelCode] = useState('');
  const [leadInstructor, setLeadInstructor] = useState('');
  const [capacity, setCapacity] = useState('35');

  // Quick Add Student fields
  const [quickStuId, setQuickStuId] = useState('');
  const [quickStuName, setQuickStuName] = useState('');
  const [quickStuLevel, setQuickStuLevel] = useState('');
  const [quickCustomStuLevel, setQuickCustomStuLevel] = useState('');
  const [quickParentName, setQuickParentName] = useState('');
  const [quickParentPhone, setQuickParentPhone] = useState('');

  // Quick Add Course/Session fields
  const [quickCourseTitle, setQuickCourseTitle] = useState('');
  const [quickCourseKind, setQuickCourseKind] = useState<CourseKind>('Course');
  const [quickCourseGrade, setQuickCourseGrade] = useState('');
  const [quickCourseInstructor, setQuickCourseInstructor] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const visibleSheetKeys = useMemo(
    () =>
      isAdmin
        ? ALL_SHEET_KEYS
        : ALL_SHEET_KEYS.filter(
            (key) => key !== 'usernames&passwords' && key !== 'guys'
          ),
    [isAdmin]
  );

  const currentSheet: SheetKey = visibleSheetKeys.includes(activeSheet)
    ? activeSheet
    : visibleSheetKeys[0];

  const { columns, primaryKey, editableColumns, rows } = useMemo(
    () => getSheetRows(db, currentSheet),
    [db, currentSheet]
  );

  const levelSuggestions = useMemo(
    () => mergeLevelSuggestions(db.studentLevels.map((l) => l.levelName)),
    [db.studentLevels]
  );

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      columns.some((col) =>
        String(row[col] ?? '')
          .toLowerCase()
          .includes(q)
      )
    );
  }, [columns, rows, search]);

  const canQuickAdd =
    currentSheet === 'student level' ||
    currentSheet === 'students' ||
    currentSheet === 'courses';

  const canImport =
    currentSheet === 'student level' ||
    currentSheet === 'students' ||
    currentSheet === 'courses';

  const startEditingCell = (rowKey: string, col: string, currentVal: string | number) => {
    setErrorMessage('');
    setEditingCell({ rowKey, col });
    setEditValue(String(currentVal ?? ''));
  };

  const commitCellEdit = async () => {
    if (!editingCell) return;
    setErrorMessage('');
    try {
      const valueToSend =
        editingCell.col === 'capacity' ? Number(editValue) : editValue;
      await onUpdateCell(currentSheet, editingCell.rowKey, {
        [editingCell.col]: valueToSend,
      });
      setEditingCell(null);
      setStatusMessage(`Updated ${editingCell.col} in "${currentSheet}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update cell.');
    }
  };

  const handleDeleteRow = async (rowKey: string) => {
    setErrorMessage('');
    try {
      await onDeleteRow(currentSheet, rowKey);
      setConfirmDeleteKey(null);
      setStatusMessage(`Deleted row ${rowKey} from "${currentSheet}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete row.');
      setConfirmDeleteKey(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMessage('');
    setStatusMessage('');
    try {
      const parsed = await parseUploadedSpreadsheet(file);
      if (parsed.length === 0) {
        setErrorMessage('The selected file contains no rows.');
        return;
      }
      const res = await onImportRows(currentSheet, parsed);
      setStatusMessage(
        `Imported ${res.added} row${res.added === 1 ? '' : 's'} into "${currentSheet}"${
          res.skipped > 0 ? ` (${res.skipped} skipped)` : ''
        }.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not import spreadsheet.'
      );
    }
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setStatusMessage('');
    try {
      if (currentSheet === 'student level') {
        await onAddStudentLevel({
          levelName,
          code: levelCode,
          leadInstructor,
          capacity: parseInt(capacity, 10),
        });
        setLevelName('');
        setLevelCode('');
        setLeadInstructor('');
        setCapacity('35');
        setStatusMessage('Added row to "student level".');
      } else if (currentSheet === 'students') {
        const resolvedQuickLevel =
          quickStuLevel === '__custom__'
            ? quickCustomStuLevel.trim()
            : quickStuLevel.trim();
        await onAddStudent({
          studentId: quickStuId || suggestNextStudentId(db.students),
          studentName: quickStuName,
          studentLevel: resolvedQuickLevel,
          studentEmail: '',
          studentPhone: '',
          parentName: quickParentName,
          parentRelation: 'Guardian',
          parentPhone: quickParentPhone,
          parentEmail: '',
        });
        setQuickStuId('');
        setQuickStuName('');
        setQuickStuLevel('');
        setQuickCustomStuLevel('');
        setQuickParentName('');
        setQuickParentPhone('');
        setStatusMessage('Added student row to "students".');
      } else if (currentSheet === 'courses') {
        await onAddCourseOrSession({
          title: quickCourseTitle,
          kind: quickCourseKind,
          gradeLevel: quickCourseGrade || 'All Grades',
          instructor: quickCourseInstructor,
          schedule: 'TBA',
          room: 'Main Campus',
        });
        setQuickCourseTitle('');
        setQuickCourseGrade('');
        setQuickCourseInstructor('');
        setStatusMessage('Added row to "courses".');
      }
      setShowAddRow(false);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not add row.');
    }
  };

  const handleClearSheets = async (mode: 'operational' | 'all') => {
    setErrorMessage('');
    try {
      const res = await onClearDatabase(mode);
      setShowClearModal(false);
      if (!res.wiped) {
        setStatusMessage('Cleared operational sheets to empty.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to clear sheets.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="space-y-3">
        <div className="space-y-2.5">
          <p className="text-xs text-zinc-400">
            Click any editable cell to edit inline, import from Excel/CSV, or export your workbook.
          </p>

          <div className="flex items-center gap-2 flex-wrap">
            {canImport && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Import (.xlsx/.csv)</span>
                </button>
              </>
            )}

            {canExport && (
              <>
                <button
                  type="button"
                  onClick={() => exportSingleSheet(db, currentSheet, 'csv')}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sheet (.csv)</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportSingleSheet(db, currentSheet, 'xlsx')}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sheet (.xlsx)</span>
                </button>

                <button
                  type="button"
                  onClick={() => exportFullDatabaseWorkbook(db)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#C8102E] hover:bg-[#DC143C] text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Full Workbook (.xlsx)</span>
                </button>
              </>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowClearModal(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-red-300 hover:border-red-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Empty Sheets</span>
              </button>
            )}

            {currentSheet === 'student level' && db.studentLevels.length === 0 && (
              <button
                type="button"
                onClick={async () => {
                  setErrorMessage('');
                  try {
                    const res = await onImportRows('student level', [
                      ...GERMAN_CEFR_LEVELS,
                    ]);
                    setStatusMessage(
                      `Loaded ${res.added} German CEFR levels (A1–C1) into "student level".`
                    );
                  } catch (err) {
                    setErrorMessage(
                      err instanceof Error ? err.message : 'Could not load German levels.'
                    );
                  }
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 border border-[#FFCE00]/60 hover:bg-amber-500/15 text-[#FFCE00] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Load CEFR Levels (A1–C1)</span>
              </button>
            )}
          </div>
        </div>

        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Database Excel Sheets"
        >
          {visibleSheetKeys.map((key) => {
            const isSelected = currentSheet === key;
            const rowCount = getSheetRows(db, key).rows.length;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  onSelectSheet(key);
                  setSearch('');
                  setEditingCell(null);
                  setConfirmDeleteKey(null);
                  setShowAddRow(false);
                  setErrorMessage('');
                }}
                className={`px-3 py-2 rounded-lg text-xs font-mono font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-zinc-800 border-[#FFCE00] text-[#FFCE00]'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
                }`}
              >
                {key} ({rowCount})
              </button>
            );
          })}
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="px-4 py-2.5 rounded-lg bg-emerald-950/60 border border-emerald-800/70 text-xs text-emerald-300 font-medium flex items-center justify-between"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage('')}
            aria-label="Dismiss status message"
            className="text-emerald-300 hover:text-emerald-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="px-4 py-2.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-300 font-medium flex items-center justify-between"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage('')}
            aria-label="Dismiss error message"
            className="text-red-300 hover:text-red-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Inline Quick Add Row Drawer */}
      {canQuickAdd && showAddRow && (
        <form
          onSubmit={handleQuickAddSubmit}
          className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4"
          noValidate
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-50">
              Add Row to <span className="font-mono text-[#FFCE00]">{currentSheet}</span>
            </h3>
            <button
              type="button"
              onClick={() => setShowAddRow(false)}
              aria-label="Close add row form"
              className="p-1 rounded text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {currentSheet === 'student level' && (
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label htmlFor="qs-lvl-name" className="block text-xs font-medium text-zinc-300 mb-1">
                  Level Name *
                </label>
                <input
                  id="qs-lvl-name"
                  type="text"
                  value={levelName}
                  onChange={(e) => setLevelName(e.target.value)}
                  placeholder="A1"
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <div>
                <label htmlFor="qs-lvl-code" className="block text-xs font-medium text-zinc-300 mb-1">
                  Code *
                </label>
                <input
                  id="qs-lvl-code"
                  type="text"
                  value={levelCode}
                  onChange={(e) => setLevelCode(e.target.value)}
                  placeholder="GER-A1"
                  className="w-full px-3 py-1.5 text-sm font-mono text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <div>
                <label htmlFor="qs-lvl-lead" className="block text-xs font-medium text-zinc-300 mb-1">
                  Lead Instructor
                </label>
                <input
                  id="qs-lvl-lead"
                  type="text"
                  value={leadInstructor}
                  onChange={(e) => setLeadInstructor(e.target.value)}
                  placeholder="Herr Weber"
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <div>
                <label htmlFor="qs-lvl-cap" className="block text-xs font-medium text-zinc-300 mb-1">
                  Capacity
                </label>
                <input
                  id="qs-lvl-cap"
                  type="number"
                  min={1}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono text-zinc-100 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] hover:bg-[#DC143C] rounded-lg cursor-pointer transition-colors"
              >
                Save Row
              </button>
            </div>
          )}

          {currentSheet === 'students' && (
            <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
              <div>
                <label htmlFor="qs-stu-id" className="block text-xs font-medium text-zinc-300 mb-1">
                  Student ID
                </label>
                <input
                  id="qs-stu-id"
                  type="text"
                  value={quickStuId}
                  onChange={(e) => setQuickStuId(e.target.value)}
                  placeholder={suggestNextStudentId(db.students)}
                  className="w-full px-3 py-1.5 text-sm font-mono text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <div>
                <label htmlFor="qs-stu-name" className="block text-xs font-medium text-zinc-300 mb-1">
                  Student Name *
                </label>
                <input
                  id="qs-stu-name"
                  type="text"
                  value={quickStuName}
                  onChange={(e) => setQuickStuName(e.target.value)}
                  placeholder="Lukas Müller"
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <div>
                <label htmlFor="qs-stu-lvl" className="block text-xs font-medium text-zinc-300 mb-1">
                  Student Level *
                </label>
                <select
                  id="qs-stu-lvl"
                  value={quickStuLevel}
                  onChange={(e) => setQuickStuLevel(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                >
                  <option value="">Choose level...</option>
                  {levelSuggestions.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                  <option value="__custom__">Custom level...</option>
                </select>
                {quickStuLevel === '__custom__' && (
                  <input
                    type="text"
                    value={quickCustomStuLevel}
                    onChange={(e) => setQuickCustomStuLevel(e.target.value)}
                    placeholder="Custom level"
                    aria-label="Custom student level"
                    className="mt-1.5 w-full px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                  />
                )}
              </div>
              <div>
                <label htmlFor="qs-par-name" className="block text-xs font-medium text-zinc-300 mb-1">
                  Parent Name *
                </label>
                <input
                  id="qs-par-name"
                  type="text"
                  value={quickParentName}
                  onChange={(e) => setQuickParentName(e.target.value)}
                  placeholder="Sabine Müller"
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <div>
                <label htmlFor="qs-par-phone" className="block text-xs font-medium text-zinc-300 mb-1">
                  Parent Phone *
                </label>
                <input
                  id="qs-par-phone"
                  type="tel"
                  value={quickParentPhone}
                  onChange={(e) => setQuickParentPhone(e.target.value)}
                  placeholder="+49 170 555 0199"
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] hover:bg-[#DC143C] rounded-lg cursor-pointer transition-colors"
              >
                Save Row
              </button>
            </div>
          )}

          {currentSheet === 'courses' && (
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label htmlFor="qs-crs-title" className="block text-xs font-medium text-zinc-300 mb-1">
                  Title *
                </label>
                <input
                  id="qs-crs-title"
                  type="text"
                  value={quickCourseTitle}
                  onChange={(e) => setQuickCourseTitle(e.target.value)}
                  placeholder="Deutsch A1"
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <div>
                <label htmlFor="qs-crs-kind" className="block text-xs font-medium text-zinc-300 mb-1">
                  Type
                </label>
                <select
                  id="qs-crs-kind"
                  value={quickCourseKind}
                  onChange={(e) => setQuickCourseKind(e.target.value as CourseKind)}
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                >
                  <option value="Course">Course</option>
                  <option value="Session">Session</option>
                </select>
              </div>
              <div>
                <label htmlFor="qs-crs-grade" className="block text-xs font-medium text-zinc-300 mb-1">
                  Grade {quickCourseKind === 'Session' ? '*' : ''}
                </label>
                <input
                  id="qs-crs-grade"
                  type="text"
                  value={quickCourseGrade}
                  onChange={(e) => setQuickCourseGrade(e.target.value)}
                  placeholder="A1"
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <div>
                <label htmlFor="qs-crs-inst" className="block text-xs font-medium text-zinc-300 mb-1">
                  Instructor *
                </label>
                <input
                  id="qs-crs-inst"
                  type="text"
                  value={quickCourseInstructor}
                  onChange={(e) => setQuickCourseInstructor(e.target.value)}
                  placeholder="Herr Weber"
                  className="w-full px-3 py-1.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] hover:bg-[#DC143C] rounded-lg cursor-pointer transition-colors"
              >
                Save Row
              </button>
            </div>
          )}
        </form>
      )}

      {/* Spreadsheet Grid */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/60">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#FFCE00]" aria-hidden="true" />
            <h2 className="text-sm font-mono font-semibold text-zinc-50">
              {currentSheet}
            </h2>
            <span className="text-xs text-zinc-400 font-mono tabular-nums">
              · {filteredRows.length} rows × {columns.length} cols
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search
                className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search "${currentSheet}"...`}
                aria-label={`Search ${currentSheet} sheet`}
                className="w-full pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 bg-zinc-900 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
              />
            </div>

            {canQuickAdd && (
              <button
                type="button"
                onClick={() => {
                  setShowAddRow((v) => !v);
                  setErrorMessage('');
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 border border-zinc-700 text-white hover:bg-zinc-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#FFCE00]" aria-hidden="true" />
                <span>Add Row</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-950 text-xs font-mono text-zinc-300">
                <th className="py-2 px-3 border-r border-zinc-800 w-10 text-center font-medium text-zinc-400">
                  #
                </th>
                {columns.map((col) => (
                  <th
                    key={col}
                    className="py-2 px-3 border-r border-zinc-800 font-semibold whitespace-nowrap"
                  >
                    {col}
                  </th>
                ))}
                {currentSheet !== 'usernames&passwords' && (
                  <th className="py-2 px-3 text-right font-medium whitespace-nowrap">
                    Row
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-xs font-mono">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + (currentSheet !== 'usernames&passwords' ? 2 : 1)}
                    className="py-10 px-4 text-center text-zinc-400 font-sans"
                  >
                    {rows.length === 0
                      ? `The "${currentSheet}" sheet is empty.${
                          canQuickAdd ? ' Click "Add Row" or "Import (.xlsx/.csv)" to populate it.' : ''
                        }`
                      : `No matching rows in "${currentSheet}".`}
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, index) => {
                  const rowKey = String(row[primaryKey]);
                  const isSelfGuy =
                    currentSheet === 'guys' &&
                    String(row.username).toLowerCase() === currentUsername.toLowerCase();
                  const matchedStudent =
                    currentSheet === 'students'
                      ? db.students.find((s) => s.studentId === rowKey) ?? null
                      : null;

                  return (
                    <tr key={rowKey} className="hover:bg-amber-500/5">
                      <td className="py-2.5 px-3 border-r border-zinc-800 text-center text-zinc-500 tabular-nums bg-zinc-950/40">
                        {index + 1}
                      </td>
                      {columns.map((col) => {
                        const isEditable = editableColumns.includes(col);
                        const isEditingThis =
                          editingCell?.rowKey === rowKey && editingCell?.col === col;

                        if (isEditingThis) {
                          return (
                            <td
                              key={col}
                              className="p-1 border-r border-zinc-800 bg-amber-500/10 min-w-[140px]"
                            >
                              <div className="flex items-center gap-1">
                                {col === 'status' && currentSheet === 'attendance' ? (
                                  <select
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    aria-label={`Edit ${col}`}
                                    className="w-full px-2 py-1 text-xs text-zinc-100 bg-zinc-950 border border-[#FFCE00] rounded focus:outline-none"
                                  >
                                    <option value="Present">Present</option>
                                    <option value="Absent">Absent</option>
                                    <option value="Late">Late</option>
                                  </select>
                                ) : col === 'status' && currentSheet === 'guys' ? (
                                  <select
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    aria-label={`Edit ${col}`}
                                    className="w-full px-2 py-1 text-xs text-zinc-100 bg-zinc-950 border border-[#FFCE00] rounded focus:outline-none"
                                  >
                                    <option value="Active">Active</option>
                                    <option value="Inactive">Inactive</option>
                                  </select>
                                ) : col === 'studentLevel' && currentSheet === 'students' ? (
                                  <select
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    aria-label={`Edit ${col} for ${rowKey}`}
                                    className="w-full px-2 py-1 text-xs text-zinc-100 bg-zinc-950 border border-[#FFCE00] rounded focus:outline-none"
                                  >
                                    {mergeLevelSuggestions([editValue, ...levelSuggestions]).map(
                                      (lvl) => (
                                        <option key={lvl} value={lvl}>
                                          {lvl}
                                        </option>
                                      )
                                    )}
                                  </select>
                                ) : col === 'kind' && currentSheet === 'courses' ? (
                                  <select
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    aria-label={`Edit ${col}`}
                                    className="w-full px-2 py-1 text-xs text-zinc-100 bg-zinc-950 border border-[#FFCE00] rounded focus:outline-none"
                                  >
                                    <option value="Course">Course</option>
                                    <option value="Session">Session</option>
                                  </select>
                                ) : (
                                  <input
                                    type={col === 'capacity' ? 'number' : 'text'}
                                    value={editValue}
                                    autoFocus
                                    onChange={(e) => setEditValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        commitCellEdit();
                                      } else if (e.key === 'Escape') {
                                        setEditingCell(null);
                                      }
                                    }}
                                    aria-label={`Edit ${col} for ${rowKey}`}
                                    className="w-full px-2 py-1 text-xs text-zinc-100 bg-zinc-950 border border-[#FFCE00] rounded focus:outline-none"
                                  />
                                )}
                                <button
                                  type="button"
                                  onClick={commitCellEdit}
                                  aria-label={`Save ${col}`}
                                  className="p-1 text-emerald-400 hover:bg-emerald-950/70 rounded cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCell(null)}
                                  aria-label={`Cancel editing ${col}`}
                                  className="p-1 text-zinc-400 hover:bg-zinc-800 rounded cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          );
                        }

                        return (
                          <td
                            key={col}
                            className="py-2 px-3 border-r border-zinc-800/80 text-zinc-200 whitespace-nowrap tabular-nums"
                          >
                            {isEditable ? (
                              <button
                                type="button"
                                onClick={() => startEditingCell(rowKey, col, row[col])}
                                title="Click to edit cell"
                                className="group inline-flex items-center gap-1.5 text-left hover:text-[#FFCE00] cursor-pointer"
                              >
                                <span>{String(row[col] ?? '') || '—'}</span>
                                <Pencil
                                  className="w-3 h-3 text-zinc-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                  aria-hidden="true"
                                />
                              </button>
                            ) : (
                              <span>{String(row[col] ?? '')}</span>
                            )}
                          </td>
                        );
                      })}
                      {currentSheet !== 'usernames&passwords' && (
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          {isSelfGuy ? (
                            <span className="text-[11px] font-sans text-zinc-500">
                              Current
                            </span>
                          ) : confirmDeleteKey === rowKey ? (
                            <span className="inline-flex items-center gap-1.5 font-sans">
                              <button
                                type="button"
                                onClick={() => handleDeleteRow(rowKey)}
                                className="text-xs font-semibold text-red-400 hover:text-red-300 cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1">
                              {matchedStudent && (
                                <button
                                  type="button"
                                  onClick={() => setQrStudent(matchedStudent)}
                                  aria-label={`View QR code for ${rowKey}`}
                                  title={`View QR code for ${rowKey}`}
                                  className="p-1 text-zinc-400 hover:text-[#FFCE00] rounded cursor-pointer"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(rowKey)}
                                aria-label={`Delete row ${rowKey}`}
                                className="p-1 text-zinc-500 hover:text-red-400 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Clear Sheets Confirmation Modal */}
      {showClearModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-db-title"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-md overflow-hidden">
            <div className="h-[3px] w-full de-flag-bar" aria-hidden="true" />
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 id="clear-db-title" className="text-base font-bold text-zinc-50">
                  Empty Database Sheets
                </h2>
                <button
                  type="button"
                  onClick={() => setShowClearModal(false)}
                  aria-label="Close clear sheets modal"
                  className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-zinc-300">
                Choose whether to clear operational data sheets (student level, students, courses, attendance) while keeping your admin account, or wipe the entire database to zero rows.
              </p>
              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleClearSheets('operational')}
                  className="w-full py-2 px-4 rounded-lg text-xs font-semibold bg-zinc-800 border border-zinc-700 hover:bg-zinc-700 text-white cursor-pointer"
                >
                  Empty Data Sheets (Keep Accounts)
                </button>
                <button
                  type="button"
                  onClick={() => handleClearSheets('all')}
                  className="w-full py-2 px-4 rounded-lg text-xs font-semibold bg-[#C8102E] hover:bg-[#DC143C] text-white cursor-pointer"
                >
                  Wipe All Sheets &amp; Accounts (Sign Out)
                </button>
                <button
                  type="button"
                  onClick={() => setShowClearModal(false)}
                  className="w-full py-2 px-4 rounded-lg text-xs font-medium text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {qrStudent && (
        <StudentQrModal student={qrStudent} onClose={() => setQrStudent(null)} />
      )}
    </div>
  );
};
