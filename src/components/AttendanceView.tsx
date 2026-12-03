import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Clock, Copy, QrCode, Upload, X, XCircle } from 'lucide-react';
import { canAccessTab, todayIsoDate } from '../lib/domain.ts';
import {
  GERMAN_ATTENDANCE_NOTE_SUGGESTIONS,
  buildAbsentFollowUpSummary,
} from '../lib/germanPresets.ts';
import {
  decodeQrFromImageFile,
  decodeQrFromVideoFrame,
  parseStudentIdFromQr,
} from '../lib/qr.ts';
import type {
  AttendanceStatus,
  AuthenticatedSession,
  ClientDatabaseState,
  DashboardTab,
} from '../lib/types.ts';

interface AttendanceViewProps {
  db: ClientDatabaseState;
  session: AuthenticatedSession;
  initialCourseId?: string;
  onRecordAttendance: (input: {
    date: string;
    studentId: string;
    courseOrSessionId: string;
    status: AttendanceStatus;
    note?: string;
  }) => Promise<void>;
  onNavigate: (tab: DashboardTab) => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  db,
  session,
  initialCourseId,
  onRecordAttendance,
  onNavigate,
}) => {
  const [date, setDate] = useState(todayIsoDate());
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    initialCourseId && db.courses.some((c) => c.courseId === initialCourseId)
      ? initialCourseId
      : db.courses[0]?.courseId ?? ''
  );
  const [gradeFilter, setGradeFilter] = useState<string>('MatchCourse');
  const [notesByStudent, setNotesByStudent] = useState<Record<string, string>>({});
  const [errorBanner, setErrorBanner] = useState('');

  // QR Scanner state
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [scanStatus, setScanStatus] = useState<AttendanceStatus>('Present');
  const [manualQrInput, setManualQrInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [scanMessage, setScanMessage] = useState('');
  const [scanError, setScanError] = useState('');
  const [copiedAbsent, setCopiedAbsent] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);
  const lastScanRef = useRef<{ id: string; at: number } | null>(null);

  const selectedCourse = useMemo(
    () => db.courses.find((c) => c.courseId === selectedCourseId) ?? db.courses[0],
    [db.courses, selectedCourseId]
  );

  const visibleStudents = useMemo(() => {
    if (gradeFilter === 'All') return db.students;
    if (gradeFilter === 'MatchCourse') {
      if (!selectedCourse || selectedCourse.gradeLevel === 'All Grades') {
        return db.students;
      }
      return db.students.filter((s) => s.studentLevel === selectedCourse.gradeLevel);
    }
    return db.students.filter((s) => s.studentLevel === gradeFilter);
  }, [db.students, gradeFilter, selectedCourse]);

  const marksForSelection = useMemo(() => {
    const map = new Map<
      string,
      { status: AttendanceStatus; takenBy: string; note?: string }
    >();
    if (!selectedCourse) return map;
    for (const row of db.attendance) {
      if (row.date === date && row.courseOrSessionId === selectedCourse.courseId) {
        map.set(row.studentId, {
          status: row.status,
          takenBy: row.takenBy,
          note: row.note,
        });
      }
    }
    return map;
  }, [db.attendance, date, selectedCourse]);

  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let late = 0;
    for (const stu of visibleStudents) {
      const m = marksForSelection.get(stu.studentId);
      if (m?.status === 'Present') present += 1;
      else if (m?.status === 'Absent') absent += 1;
      else if (m?.status === 'Late') late += 1;
    }
    return {
      present,
      absent,
      late,
      unmarked: Math.max(0, visibleStudents.length - present - absent - late),
    };
  }, [marksForSelection, visibleStudents]);

  const handleMark = useCallback(
    async (studentId: string, status: AttendanceStatus) => {
      if (!selectedCourse) return;
      setErrorBanner('');
      const existing = marksForSelection.get(studentId);
      const note = notesByStudent[studentId] ?? existing?.note ?? '';
      try {
        await onRecordAttendance({
          date,
          studentId,
          courseOrSessionId: selectedCourse.courseId,
          status,
          note,
        });
      } catch (err) {
        setErrorBanner(
          err instanceof Error ? err.message : 'Unable to save attendance mark.'
        );
      }
    },
    [date, marksForSelection, notesByStudent, onRecordAttendance, selectedCourse]
  );

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const processScannedPayload = useCallback(
    async (rawPayload: string) => {
      setScanError('');
      setScanMessage('');
      const parsedId = parseStudentIdFromQr(rawPayload);
      if (!parsedId) {
        setScanError('Could not read a valid Student ID from the QR code.');
        return;
      }
      const matched = db.students.find(
        (s) => s.studentId.toUpperCase() === parsedId
      );
      if (!matched) {
        setScanError(`Student ID "${parsedId}" was not found in the students sheet.`);
        return;
      }
      await handleMark(matched.studentId, scanStatus);
      setScanMessage(
        `Marked ${matched.studentName} (${matched.studentId}) as ${scanStatus}.`
      );
    },
    [db.students, handleMark, scanStatus]
  );

  useEffect(() => {
    if (!cameraActive) return;
    let cancelled = false;

    const scanFrame = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas) {
        const scannedId = decodeQrFromVideoFrame(video, canvas);
        if (scannedId) {
          const now = Date.now();
          const prev = lastScanRef.current;
          if (!prev || prev.id !== scannedId || now - prev.at > 2000) {
            lastScanRef.current = { id: scannedId, at: now };
            void processScannedPayload(scannedId);
          }
        }
      }
      rafRef.current = requestAnimationFrame(scanFrame);
    };

    rafRef.current = requestAnimationFrame(scanFrame);
    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraActive, processScannedPayload]);

  const startCamera = async () => {
    setScanError('');
    setScanMessage('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        'Camera access is unavailable in this browser. Upload a QR image or scan/enter the Student ID below.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      stopCamera();
      setScanError(
        'Could not open camera. Check camera permissions, or upload a QR image below.'
      );
    }
  };

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError('');
    setScanMessage('');
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded) {
        setScanError('No QR code detected in the selected image.');
        return;
      }
      await processScannedPayload(decoded);
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Unable to read QR code from image.'
      );
    }
  };

  const handleManualQrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQrInput.trim()) return;
    await processScannedPayload(manualQrInput);
    setManualQrInput('');
  };

  const handleCopyAbsentList = async () => {
    if (!selectedCourse) return;
    const absentMarks = visibleStudents
      .map((stu) => {
        const mark = marksForSelection.get(stu.studentId);
        if (mark?.status !== 'Absent') return null;
        return {
          studentId: stu.studentId,
          studentName: stu.studentName,
          studentLevel: stu.studentLevel,
          note: mark.note,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const summary = buildAbsentFollowUpSummary({
      date,
      courseTitle: selectedCourse.title,
      absentMarks,
      students: db.students,
    });

    try {
      await navigator.clipboard.writeText(summary);
      setCopiedAbsent(true);
      setTimeout(() => setCopiedAbsent(false), 2000);
    } catch {
      setErrorBanner('Clipboard access was blocked by the browser.');
    }
  };

  if (db.courses.length === 0) {
    return (
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-10 text-center space-y-3">
        <h2 className="text-base font-bold text-zinc-50">
          No courses or sessions added yet
        </h2>
        <p className="text-xs text-zinc-400 max-w-md mx-auto">
          {canAccessTab(session.role, session.permissions, 'courses')
            ? 'Create a Course or grade-scoped Session first so attendance marks can be recorded against it.'
            : 'Ask an Admin (.admin) to add at least one Course or Session before taking attendance.'}
        </p>
        {canAccessTab(session.role, session.permissions, 'courses') && (
          <button
            type="button"
            onClick={() => onNavigate('courses')}
            className="px-4 py-2 bg-[#C8102E] hover:bg-[#DC143C] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
          >
            Add First Course or Session
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label
            htmlFor="att-date"
            className="block text-xs font-medium text-zinc-300 mb-1.5"
          >
            Session Date
          </label>
          <input
            id="att-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full px-3 py-2 text-sm font-mono text-zinc-100 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
          />
        </div>

        <div>
          <label
            htmlFor="att-course"
            className="block text-xs font-medium text-zinc-300 mb-1.5"
          >
            Course or Session
          </label>
          <select
            id="att-course"
            value={selectedCourse?.courseId ?? ''}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            className="w-full px-3 py-2 text-sm text-zinc-100 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
          >
            {db.courses.map((c) => (
              <option key={c.courseId} value={c.courseId}>
                {c.title} ({c.kind} · {c.gradeLevel})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="att-grade"
            className="block text-xs font-medium text-zinc-300 mb-1.5"
          >
            Student Level Scope
          </label>
          <select
            id="att-grade"
            value={gradeFilter}
            onChange={(e) => setGradeFilter(e.target.value)}
            className="w-full px-3 py-2 text-sm text-zinc-100 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
          >
            <option value="MatchCourse">
              Matching Course/Session ({selectedCourse?.gradeLevel ?? 'All'})
            </option>
            <option value="All">All Student Levels</option>
            {db.studentLevels.map((lvl) => (
              <option key={lvl.levelId} value={lvl.levelName}>
                {lvl.levelName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {errorBanner && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-300 font-medium"
        >
          {errorBanner}
        </div>
      )}

      {/* Live Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3.5">
          <p className="text-xs text-zinc-400">Present</p>
          <p
            data-testid="attendance-present-count"
            className="text-2xl font-bold text-emerald-400 font-mono tabular-nums mt-1"
          >
            {stats.present}
          </p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3.5">
          <p className="text-xs text-zinc-400">Absent</p>
          <p
            data-testid="attendance-absent-count"
            className="text-2xl font-bold text-red-400 font-mono tabular-nums mt-1"
          >
            {stats.absent}
          </p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3.5">
          <p className="text-xs text-zinc-400">Late</p>
          <p className="text-2xl font-bold text-amber-400 font-mono tabular-nums mt-1">
            {stats.late}
          </p>
        </div>
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3.5">
          <p className="text-xs text-zinc-400">Unmarked</p>
          <p className="text-2xl font-bold text-zinc-200 font-mono tabular-nums mt-1">
            {stats.unmarked}
          </p>
        </div>
      </div>

      {/* Roll Call Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-50">
              {selectedCourse
                ? `${selectedCourse.title} — ${selectedCourse.kind} (${selectedCourse.gradeLevel})`
                : 'Take Attendance'}
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Recording as <span className="font-mono text-zinc-200">{session.username}</span> on{' '}
              <span className="font-mono tabular-nums text-zinc-200">{date}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-zinc-400 font-mono tabular-nums">
              {visibleStudents.length} students in scope
            </span>
            {stats.absent > 0 && (
              <button
                type="button"
                onClick={handleCopyAbsentList}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-950 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedAbsent ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-400">Copied Absent List</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Absent ({stats.absent})</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (showQrScanner) {
                  stopCamera();
                  setShowQrScanner(false);
                } else {
                  setShowQrScanner(true);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                showQrScanner
                  ? 'bg-zinc-950 border-[#FFCE00] text-[#FFCE00]'
                  : 'bg-[#C8102E] border-[#C8102E] hover:bg-[#DC143C] text-white'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showQrScanner ? 'Close QR Scanner' : 'Scan Student QR'}</span>
            </button>
          </div>
        </div>

        {showQrScanner && (
          <div className="px-5 py-4 bg-zinc-950/70 border-b border-zinc-800 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-zinc-100">
                  QR Code Attendance Check-In
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Scan with camera, upload a student QR image, or use a USB QR scanner by Student ID.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="qr-scan-status" className="text-xs font-medium text-zinc-300">
                  Mark as:
                </label>
                <select
                  id="qr-scan-status"
                  value={scanStatus}
                  onChange={(e) => setScanStatus(e.target.value as AttendanceStatus)}
                  className="px-2.5 py-1.5 text-xs font-medium text-zinc-100 bg-zinc-900 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                >
                  <option value="Present">Present</option>
                  <option value="Absent">Absent</option>
                  <option value="Late">Late</option>
                </select>

                <button
                  type="button"
                  onClick={cameraActive ? stopCamera : startCamera}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer border ${
                    cameraActive
                      ? 'bg-red-600 border-red-600 text-white hover:bg-red-700'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{cameraActive ? 'Stop Camera' : 'Start Camera'}</span>
                </button>

                <input
                  ref={qrFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadQrImage}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => qrFileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 border border-zinc-700 text-zinc-200 hover:bg-zinc-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Upload QR Image</span>
                </button>
              </div>
            </div>

            <form
              onSubmit={handleManualQrSubmit}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                type="text"
                value={manualQrInput}
                onChange={(e) => setManualQrInput(e.target.value)}
                placeholder="Scan with USB QR reader or enter Student ID (e.g. STU-1001)"
                aria-label="Student QR payload or ID"
                className="flex-1 px-3 py-2 text-xs font-mono text-zinc-100 placeholder:text-zinc-500 bg-zinc-900 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#FFCE00] hover:bg-amber-300 text-zinc-950 whitespace-nowrap cursor-pointer transition-colors"
              >
                Mark by QR / ID
              </button>
            </form>

            {cameraActive && (
              <div className="bg-black rounded-lg overflow-hidden max-w-sm border border-zinc-700">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="w-full h-56 object-cover block"
                />
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />

            {scanMessage && (
              <div
                role="status"
                className="px-3.5 py-2 rounded-lg bg-emerald-950/60 border border-emerald-800/70 text-xs text-emerald-300 font-medium flex items-center justify-between"
              >
                <span>{scanMessage}</span>
                <button
                  type="button"
                  onClick={() => setScanMessage('')}
                  aria-label="Dismiss scan confirmation"
                  className="text-emerald-300 hover:text-emerald-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {scanError && (
              <div
                role="alert"
                className="px-3.5 py-2 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-300 font-medium flex items-center justify-between"
              >
                <span>{scanError}</span>
                <button
                  type="button"
                  onClick={() => setScanError('')}
                  aria-label="Dismiss scan error"
                  className="text-red-300 hover:text-red-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {visibleStudents.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2.5">
            <p className="text-sm font-medium text-zinc-100">
              {db.students.length === 0
                ? 'No students enrolled yet'
                : 'No students found for this student level'}
            </p>
            <p className="text-xs text-zinc-400">
              {db.students.length === 0
                ? 'Add students in Students & Parents before taking attendance.'
                : `Switch Student Level Scope to "All Student Levels" or add a student to ${selectedCourse?.gradeLevel}.`}
            </p>
            {db.students.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="px-4 py-2 bg-[#C8102E] hover:bg-[#DC143C] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Go to Students &amp; Parents
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 text-xs text-zinc-400 bg-zinc-950/60">
                  <th className="py-2.5 px-4 font-medium">ID</th>
                  <th className="py-2.5 px-4 font-medium">Student &amp; Parent</th>
                  <th className="py-2.5 px-4 font-medium">Level</th>
                  <th className="py-2.5 px-4 font-medium">Note</th>
                  <th className="py-2.5 px-4 font-medium text-right">Mark Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-sm">
                {visibleStudents.map((stu) => {
                  const mark = marksForSelection.get(stu.studentId);
                  const noteValue = notesByStudent[stu.studentId] ?? mark?.note ?? '';
                  return (
                    <tr key={stu.studentId} className="hover:bg-zinc-800/50">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#FFCE00] tabular-nums whitespace-nowrap">
                        {stu.studentId}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-zinc-100">{stu.studentName}</p>
                        <p className="text-xs text-zinc-400">
                          Parent: {stu.parentName} ·{' '}
                          <span className="font-mono tabular-nums">{stu.parentPhone}</span>
                        </p>
                      </td>
                      <td className="py-3 px-4 text-zinc-200 whitespace-nowrap">
                        {stu.studentLevel}
                      </td>
                      <td className="py-3 px-4 min-w-[180px]">
                        <input
                          type="text"
                          list="german-attendance-notes"
                          value={noteValue}
                          onChange={(e) =>
                            setNotesByStudent((prev) => ({
                              ...prev,
                              [stu.studentId]: e.target.value,
                            }))
                          }
                          placeholder="Entschuldigt, Krank, or note"
                          aria-label={`Attendance note for ${stu.studentName}`}
                          className="w-full px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-md focus:outline-none focus:ring-2 focus:ring-[#FFCE00]"
                        />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleMark(stu.studentId, 'Present')}
                            aria-label={`Mark ${stu.studentName} Present`}
                            aria-pressed={mark?.status === 'Present'}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 border transition-colors whitespace-nowrap cursor-pointer ${
                              mark?.status === 'Present'
                                ? 'bg-emerald-600 border-emerald-500 text-white'
                                : 'bg-zinc-950 border-zinc-700 text-zinc-300 hover:border-emerald-500 hover:text-emerald-400'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Present</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleMark(stu.studentId, 'Absent')}
                            aria-label={`Mark ${stu.studentName} Absent`}
                            aria-pressed={mark?.status === 'Absent'}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 border transition-colors whitespace-nowrap cursor-pointer ${
                              mark?.status === 'Absent'
                                ? 'bg-red-600 border-red-500 text-white'
                                : 'bg-zinc-950 border-zinc-700 text-zinc-300 hover:border-red-500 hover:text-red-400'
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Absent</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleMark(stu.studentId, 'Late')}
                            aria-label={`Mark ${stu.studentName} Late`}
                            aria-pressed={mark?.status === 'Late'}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 border transition-colors whitespace-nowrap cursor-pointer ${
                              mark?.status === 'Late'
                                ? 'bg-amber-600 border-amber-500 text-white'
                                : 'bg-zinc-950 border-zinc-700 text-zinc-300 hover:border-amber-500 hover:text-amber-400'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Late</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <datalist id="german-attendance-notes">
        {GERMAN_ATTENDANCE_NOTE_SUGGESTIONS.map((item) => (
          <option key={item} value={item} />
        ))}
      </datalist>
    </div>
  );
};
