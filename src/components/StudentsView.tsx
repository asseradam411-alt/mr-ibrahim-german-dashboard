import React, { useMemo, useState } from 'react';
import { CreditCard, Download, Plus, QrCode, Search, User, X } from 'lucide-react';
import { suggestNextStudentId } from '../lib/domain.ts';
import { mergeLevelSuggestions } from '../lib/germanPresets.ts';
import {
  downloadStudentIdCardPng,
  downloadStudentQrPng,
  downloadStudentQrSheetPng,
} from '../lib/qr.ts';
import type { ClientDatabaseState, TeacherStampConfig } from '../lib/types.ts';
import { StudentQrCodeDisplay, StudentQrModal } from './StudentQrModal.tsx';
import { TeacherStampBadge } from './TeacherStampBadge.tsx';

interface StudentsViewProps {
  db: ClientDatabaseState;
  stamp?: TeacherStampConfig;
  secondaryStamp?: TeacherStampConfig;
  canEditLevel?: boolean;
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
  onUpdateStudentLevel?: (studentId: string, studentLevel: string) => Promise<void>;
}

const CUSTOM_LEVEL_OPTION = '__custom__';

export const StudentsView: React.FC<StudentsViewProps> = ({
  db,
  stamp,
  secondaryStamp,
  canEditLevel = false,
  onAddStudent,
  onUpdateStudentLevel,
}) => {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [qrStudentId, setQrStudentId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [exportingSheet, setExportingSheet] = useState(false);
  const [updatingLevelId, setUpdatingLevelId] = useState<string | null>(null);
  const [levelUpdateError, setLevelUpdateError] = useState('');

  const levelSuggestions = useMemo(
    () => mergeLevelSuggestions(db.studentLevels.map((l) => l.levelName)),
    [db.studentLevels]
  );

  const selectedStudent = useMemo(
    () => db.students.find((s) => s.studentId === selectedStudentId) ?? null,
    [db.students, selectedStudentId]
  );

  const qrStudent = useMemo(
    () => db.students.find((s) => s.studentId === qrStudentId) ?? null,
    [db.students, qrStudentId]
  );

  // Add Student Form State
  const [studentId, setStudentId] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentLevelChoice, setStudentLevelChoice] = useState('');
  const [customStudentLevel, setCustomStudentLevel] = useState('');
  const [studentEmail, setStudentEmail] = useState('');
  const [studentPhone, setStudentPhone] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentRelation, setParentRelation] = useState('Mother');
  const [parentPhone, setParentPhone] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.students.filter((s) => {
      const matchesLevel = levelFilter === 'All' || s.studentLevel === levelFilter;
      if (!matchesLevel) return false;
      if (!q) return true;
      return (
        s.studentId.toLowerCase().includes(q) ||
        s.studentName.toLowerCase().includes(q) ||
        s.parentName.toLowerCase().includes(q) ||
        s.parentPhone.toLowerCase().includes(q) ||
        s.studentLevel.toLowerCase().includes(q)
      );
    });
  }, [db.students, levelFilter, search]);

  const openModal = () => {
    setStudentId(suggestNextStudentId(db.students));
    setStudentName('');
    setStudentLevelChoice(db.studentLevels[0]?.levelName ?? '');
    setCustomStudentLevel('');
    setStudentEmail('');
    setStudentPhone('');
    setParentName('');
    setParentRelation('Mother');
    setParentPhone('');
    setParentEmail('');
    setNotes('');
    setFormError('');
    setShowAddModal(true);
  };

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const resolvedLevel =
      studentLevelChoice === CUSTOM_LEVEL_OPTION
        ? customStudentLevel.trim()
        : studentLevelChoice.trim();
    if (!resolvedLevel) {
      setFormError('Please choose a level for the student.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddStudent({
        studentId,
        studentName,
        studentLevel: resolvedLevel,
        studentEmail,
        studentPhone,
        parentName,
        parentRelation,
        parentPhone,
        parentEmail,
        notes,
      });
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save student.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-1 items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search
              className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student ID, name, or parent..."
              aria-label="Search students and parents"
              className="w-full pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-900 border border-zinc-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
            />
          </div>

          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            aria-label="Filter by student level"
            className="px-3 py-2 text-sm bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
          >
            <option value="All">All Levels</option>
            {db.studentLevels.map((lvl) => (
              <option key={lvl.levelId} value={lvl.levelName}>
                {lvl.levelName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {filteredStudents.length > 0 && (
            <button
              type="button"
              disabled={exportingSheet}
              onClick={async () => {
                setExportingSheet(true);
                try {
                  await downloadStudentQrSheetPng(
                    filteredStudents,
                    levelFilter === 'All' ? 'All Levels' : levelFilter,
                    stamp,
                    secondaryStamp
                  );
                } finally {
                  setExportingSheet(false);
                }
              }}
              className="px-3.5 py-2 bg-zinc-900 border border-zinc-700 hover:bg-amber-500/10 hover:border-[#FFCE00]/60 disabled:opacity-60 text-zinc-100 text-sm font-medium rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-[#FFCE00]" aria-hidden="true" />
              <span>{exportingSheet ? 'Generating...' : 'Export QR Sheet'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={openModal}
            className="px-4 py-2 bg-[#C8102E] hover:bg-[#DC143C] text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Student</span>
          </button>
        </div>
      </div>

      {levelUpdateError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-300 font-medium flex items-center justify-between"
        >
          <span>{levelUpdateError}</span>
          <button
            type="button"
            onClick={() => setLevelUpdateError('')}
            aria-label="Dismiss level update error"
            className="text-red-300 hover:text-red-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-50">
            Students &amp; Parents Directory
          </h2>
          <span className="text-xs text-zinc-400 font-mono tabular-nums">
            {filteredStudents.length} of {db.students.length} students
          </span>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-zinc-100">
              {db.students.length === 0
                ? 'The students sheet is currently empty'
                : 'No students match your current filter'}
            </p>
            <p className="text-xs text-zinc-400">
              {db.students.length === 0
                ? 'Add your first student with ID, student level, and parent contact details.'
                : 'Clear the search query or register a new student.'}
            </p>
            <button
              type="button"
              onClick={openModal}
              className="px-4 py-2 bg-[#C8102E] hover:bg-[#DC143C] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
            >
              Add First Student
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 text-xs text-zinc-400 bg-zinc-950/60">
                  <th className="py-2.5 px-4 font-medium">Student ID</th>
                  <th className="py-2.5 px-4 font-medium">Student Information</th>
                  <th className="py-2.5 px-4 font-medium">Student Level</th>
                  <th className="py-2.5 px-4 font-medium">Parents Information</th>
                  <th className="py-2.5 px-4 font-medium text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-sm">
                {filteredStudents.map((student) => (
                  <tr key={student.studentId} className="hover:bg-zinc-800/50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#FFCE00] tabular-nums whitespace-nowrap">
                      {student.studentId}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-zinc-100">{student.studentName}</p>
                      <p className="text-xs text-zinc-400">
                        {student.studentPhone || 'No phone'}
                        {student.studentEmail ? ` · ${student.studentEmail}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-sm text-zinc-200 whitespace-nowrap">
                      {canEditLevel && onUpdateStudentLevel ? (
                        <select
                          aria-label={`Choose level for ${student.studentName}`}
                          value={student.studentLevel}
                          disabled={updatingLevelId === student.studentId}
                          onChange={async (e) => {
                            const nextLvl = e.target.value;
                            if (!nextLvl || nextLvl === student.studentLevel) return;
                            setLevelUpdateError('');
                            setUpdatingLevelId(student.studentId);
                            try {
                              await onUpdateStudentLevel(student.studentId, nextLvl);
                            } catch (err) {
                              setLevelUpdateError(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to update student level.'
                              );
                            } finally {
                              setUpdatingLevelId(null);
                            }
                          }}
                          className="px-2.5 py-1 text-xs font-medium bg-zinc-950 border border-zinc-700 rounded-md text-zinc-100 hover:border-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#FFCE00] disabled:opacity-60 cursor-pointer"
                        >
                          {mergeLevelSuggestions([
                            student.studentLevel,
                            ...levelSuggestions,
                          ]).map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>
                      ) : (
                        student.studentLevel
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-zinc-100">
                        {student.parentName}{' '}
                        <span className="text-xs font-normal text-zinc-400">
                          ({student.parentRelation})
                        </span>
                      </p>
                      <p className="text-xs text-zinc-400 font-mono tabular-nums">
                        {student.parentPhone}
                        {student.parentEmail ? ` · ${student.parentEmail}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-3">
                        <button
                          type="button"
                          onClick={() => setQrStudentId(student.studentId)}
                          aria-label={`View QR code for ${student.studentName}`}
                          className="text-xs font-medium text-zinc-300 hover:text-[#FFCE00] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>QR Code</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedStudentId(student.studentId)}
                          className="text-xs font-medium text-[#FFCE00] hover:text-amber-300 whitespace-nowrap cursor-pointer"
                        >
                          View Record
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Student Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-student-title"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="h-[3px] w-full de-flag-bar" aria-hidden="true" />
            <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between sticky top-0 bg-zinc-900 z-10">
              <h2 id="add-student-title" className="text-lg font-bold text-zinc-50">
                Add New Student &amp; Parents Information
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close add student modal"
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddStudent} className="p-6 space-y-6" noValidate>
              <div className="space-y-4">
                <h3 className="text-xs font-semibold tracking-wide text-[#FFCE00]">
                  Student Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="add-stu-id"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Student ID *
                    </label>
                    <input
                      id="add-stu-id"
                      type="text"
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="STU-1001"
                      className="w-full px-3 py-2 text-sm font-mono text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="add-stu-level"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Student Level *
                    </label>
                    <select
                      id="add-stu-level"
                      value={studentLevelChoice}
                      onChange={(e) => setStudentLevelChoice(e.target.value)}
                      className="w-full px-3 py-2 text-sm text-zinc-100 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    >
                      <option value="">Choose student level...</option>
                      {levelSuggestions.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                      <option value={CUSTOM_LEVEL_OPTION}>Custom level...</option>
                    </select>
                    {studentLevelChoice === CUSTOM_LEVEL_OPTION && (
                      <input
                        type="text"
                        value={customStudentLevel}
                        onChange={(e) => setCustomStudentLevel(e.target.value)}
                        placeholder="Enter custom level e.g. B1 Intensiv"
                        aria-label="Custom student level"
                        className="mt-2 w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="add-stu-name"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Student Full Name *
                    </label>
                    <input
                      id="add-stu-name"
                      type="text"
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="e.g. Lukas Müller"
                      className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="add-stu-phone"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Student Phone
                    </label>
                    <input
                      id="add-stu-phone"
                      type="tel"
                      value={studentPhone}
                      onChange={(e) => setStudentPhone(e.target.value)}
                      placeholder="+49 170 000 0000"
                      className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="add-stu-email"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Student Email
                    </label>
                    <input
                      id="add-stu-email"
                      type="email"
                      value={studentEmail}
                      onChange={(e) => setStudentEmail(e.target.value)}
                      placeholder="student@deutschkurs.de"
                      className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-800 space-y-4">
                <h3 className="text-xs font-semibold tracking-wide text-[#FFCE00]">
                  Parents / Guardian Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="add-parent-name"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Parent / Guardian Name *
                    </label>
                    <input
                      id="add-parent-name"
                      type="text"
                      value={parentName}
                      onChange={(e) => setParentName(e.target.value)}
                      placeholder="e.g. Sabine Müller"
                      className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="add-parent-relation"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Relationship
                    </label>
                    <select
                      id="add-parent-relation"
                      value={parentRelation}
                      onChange={(e) => setParentRelation(e.target.value)}
                      className="w-full px-3 py-2 text-sm text-zinc-100 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    >
                      <option value="Mother">Mother</option>
                      <option value="Father">Father</option>
                      <option value="Guardian">Guardian</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="add-parent-phone"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Parent Phone *
                    </label>
                    <input
                      id="add-parent-phone"
                      type="tel"
                      value={parentPhone}
                      onChange={(e) => setParentPhone(e.target.value)}
                      placeholder="+49 170 555 0199"
                      className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="add-parent-email"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Parent Email
                    </label>
                    <input
                      id="add-parent-email"
                      type="email"
                      value={parentEmail}
                      onChange={(e) => setParentEmail(e.target.value)}
                      placeholder="parent@mail.de"
                      className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="add-stu-notes"
                      className="block text-sm font-medium text-zinc-200 mb-1"
                    >
                      Notes
                    </label>
                    <input
                      id="add-stu-notes"
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional medical, transport, or academic note"
                      className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                    />
                  </div>
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="px-4 py-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-300 font-medium"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-zinc-800 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#C8102E] hover:bg-[#DC143C] disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
                >
                  {submitting ? 'Saving...' : 'Save Student to Sheet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Detail Modal */}
      {selectedStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-detail-title"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="h-[3px] w-full de-flag-bar" aria-hidden="true" />
            <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between sticky top-0 bg-zinc-900 z-10">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-zinc-950 border border-zinc-700 text-[#FFCE00] flex items-center justify-center">
                  <User className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="student-detail-title" className="text-base font-bold text-zinc-50">
                    {selectedStudent.studentName}
                  </h2>
                  <p className="text-xs text-zinc-400 font-mono tabular-nums">
                    {selectedStudent.studentId} · {selectedStudent.studentLevel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudentId(null)}
                aria-label="Close student record"
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-sm">
              <div className="p-4 rounded-lg bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row items-center gap-4">
                <StudentQrCodeDisplay
                  studentId={selectedStudent.studentId}
                  studentName={selectedStudent.studentName}
                  size={112}
                />
                <div className="flex-1 text-center sm:text-left space-y-2">
                  <div>
                    <p className="text-xs font-semibold text-zinc-100">Student ID QR Code</p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Encoded ID{' '}
                      <span className="font-mono tabular-nums font-medium text-[#FFCE00]">
                        {selectedStudent.studentId}
                      </span>{' '}
                      for attendance check-in.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadStudentQrPng(
                          selectedStudent.studentId,
                          selectedStudent.studentName
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Download QR</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadStudentIdCardPng(selectedStudent, stamp, secondaryStamp)
                      }
                      className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#C8102E] hover:bg-[#DC143C] text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>ID Card</span>
                    </button>
                  </div>
                </div>
                {((stamp && stamp.enabled) ||
                  (secondaryStamp && secondaryStamp.enabled)) && (
                  <div className="flex items-center gap-2 shrink-0">
                    {stamp && stamp.enabled && (
                      <TeacherStampBadge stamp={stamp} size={66} onDarkBackground />
                    )}
                    {secondaryStamp && secondaryStamp.enabled && (
                      <TeacherStampBadge
                        stamp={secondaryStamp}
                        size={64}
                        onDarkBackground
                      />
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="detail-stu-level"
                    className="block text-xs text-zinc-400"
                  >
                    Student Level
                  </label>
                  {canEditLevel && onUpdateStudentLevel ? (
                    <select
                      id="detail-stu-level"
                      value={selectedStudent.studentLevel}
                      disabled={updatingLevelId === selectedStudent.studentId}
                      onChange={async (e) => {
                        const nextLvl = e.target.value;
                        if (!nextLvl || nextLvl === selectedStudent.studentLevel) return;
                        setLevelUpdateError('');
                        setUpdatingLevelId(selectedStudent.studentId);
                        try {
                          await onUpdateStudentLevel(selectedStudent.studentId, nextLvl);
                        } catch (err) {
                          setLevelUpdateError(
                            err instanceof Error
                              ? err.message
                              : 'Unable to update student level.'
                          );
                        } finally {
                          setUpdatingLevelId(null);
                        }
                      }}
                      className="mt-1 w-full px-2.5 py-1.5 text-sm font-medium bg-zinc-950 border border-zinc-700 rounded-lg text-zinc-100 focus:outline-none focus:ring-2 focus:ring-[#FFCE00] disabled:opacity-60 cursor-pointer"
                    >
                      {mergeLevelSuggestions([
                        selectedStudent.studentLevel,
                        ...levelSuggestions,
                      ]).map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-zinc-100 font-medium mt-0.5">
                      {selectedStudent.studentLevel}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Enrollment Date</p>
                  <p className="text-zinc-100 font-mono tabular-nums mt-0.5">
                    {selectedStudent.enrollmentDate}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Student Email</p>
                  <p className="text-zinc-100 mt-0.5 break-all">
                    {selectedStudent.studentEmail || 'Not provided'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Student Phone</p>
                  <p className="text-zinc-100 font-mono tabular-nums mt-0.5">
                    {selectedStudent.studentPhone || 'Not provided'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Parent / Guardian</p>
                  <p className="text-zinc-100 font-medium mt-0.5">
                    {selectedStudent.parentName} ({selectedStudent.parentRelation})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-zinc-400">Parent Phone</p>
                  <p className="text-zinc-100 font-mono tabular-nums mt-0.5">
                    {selectedStudent.parentPhone}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-xs text-zinc-400">Parent Email</p>
                  <p className="text-zinc-100 mt-0.5 break-all">
                    {selectedStudent.parentEmail || 'Not provided'}
                  </p>
                </div>
              </div>

              {selectedStudent.notes && (
                <div className="pt-4 border-t border-zinc-800">
                  <p className="text-xs text-zinc-400">Notes</p>
                  <p className="text-zinc-200 mt-1">{selectedStudent.notes}</p>
                </div>
              )}

              <div className="pt-4 border-t border-zinc-800">
                <p className="text-xs font-semibold text-zinc-300 mb-2">
                  Attendance History
                </p>
                {db.attendance.filter((a) => a.studentId === selectedStudent.studentId)
                  .length === 0 ? (
                  <p className="text-xs text-zinc-400">No attendance logged yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {db.attendance
                      .filter((a) => a.studentId === selectedStudent.studentId)
                      .map((a) => (
                        <li
                          key={a.recordId}
                          className="flex items-center justify-between text-xs py-1.5 border-b border-zinc-800/80"
                        >
                          <span className="text-zinc-200">
                            <span className="font-mono tabular-nums text-zinc-400 mr-2">
                              {a.date}
                            </span>
                            {a.courseOrSessionTitle}
                          </span>
                          <span
                            className={`font-semibold ${
                              a.status === 'Present'
                                ? 'text-emerald-400'
                                : a.status === 'Absent'
                                ? 'text-red-400'
                                : 'text-amber-400'
                            }`}
                          >
                            {a.status}
                          </span>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {qrStudent && (
        <StudentQrModal
          student={qrStudent}
          stamp={stamp}
          secondaryStamp={secondaryStamp}
          onClose={() => setQrStudentId(null)}
        />
      )}
    </div>
  );
};
