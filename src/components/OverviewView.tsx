import React from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Stamp,
  UserPlus,
} from 'lucide-react';
import { canAccessTab } from '../lib/domain.ts';
import type {
  AuthenticatedSession,
  ClientDatabaseState,
  DashboardTab,
  SheetKey,
  TeacherStampConfig,
} from '../lib/types.ts';
import { TeacherStampBadge } from './TeacherStampBadge.tsx';

interface OverviewViewProps {
  db: ClientDatabaseState;
  session: AuthenticatedSession;
  stamp: TeacherStampConfig;
  secondaryStamp: TeacherStampConfig;
  onNavigate: (tab: DashboardTab) => void;
  onOpenSheet: (sheet: SheetKey) => void;
  onOpenStampSettings?: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  db,
  session,
  stamp,
  secondaryStamp,
  onNavigate,
  onOpenSheet,
  onOpenStampSettings,
}) => {
  const isAdmin = session.role === 'admin';
  const canOpenSheets = canAccessTab(session.role, session.permissions, 'sheets');
  const canManageCourses = canAccessTab(session.role, session.permissions, 'courses');

  const absentCount = db.attendance.filter((a) => a.status === 'Absent').length;
  const presentCount = db.attendance.filter((a) => a.status === 'Present').length;
  const sessionsCount = db.courses.filter((c) => c.kind === 'Session').length;
  const coursesCount = db.courses.filter((c) => c.kind === 'Course').length;
  const guysCount = db.guys.filter((g) => g.role === 'guy').length;
  const adminsCount = db.guys.filter((g) => g.role === 'admin').length;

  const operationalSheetSummary: { key: SheetKey; count: number; detail: string }[] = [
    {
      key: 'student level',
      count: db.studentLevels.length,
      detail:
        db.studentLevels.length > 0
          ? db.studentLevels.map((l) => l.levelName).join(', ')
          : 'Empty · add or load German CEFR levels (A1–C1)',
    },
    {
      key: 'students',
      count: db.students.length,
      detail:
        db.students.length > 0
          ? 'Includes student ID, QR code, level & parent info'
          : 'Empty · add students or import Excel rows',
    },
    {
      key: 'courses',
      count: db.courses.length,
      detail:
        db.courses.length > 0
          ? `${coursesCount} courses · ${sessionsCount} grade sessions`
          : 'Empty · add German courses and sessions',
    },
    {
      key: 'attendance',
      count: db.attendance.length,
      detail: `${presentCount} present · ${absentCount} absent logged`,
    },
  ];

  const coreSheetSummary: { key: SheetKey; count: number; detail: string }[] = isAdmin
    ? [
        operationalSheetSummary[0],
        operationalSheetSummary[1],
        {
          key: 'usernames&passwords',
          count: db.credentials.length,
          detail: 'Protected PBKDF2 credential registry',
        },
        {
          key: 'guys',
          count: db.guys.length,
          detail: `${guysCount} ${guysCount === 1 ? 'guy' : 'guys'} · ${adminsCount} ${
            adminsCount === 1 ? 'admin' : 'admins'
          }`,
        },
      ]
    : operationalSheetSummary;

  return (
    <div className="space-y-8">
      {/* KPI strip */}
      <section
        aria-label="Key metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
          <p className="text-xs font-medium text-zinc-400">Enrolled Students</p>
          <p className="text-3xl font-bold text-zinc-50 font-mono tabular-nums mt-2">
            {db.students.length}
          </p>
          <p className="text-xs text-zinc-400 mt-2">
            Across {db.studentLevels.length} student levels
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
          <p className="text-xs font-medium text-zinc-400">Attendance Marks</p>
          <p className="text-3xl font-bold text-zinc-50 font-mono tabular-nums mt-2">
            {absentCount}{' '}
            <span className="text-sm font-sans font-medium text-red-400">
              absent
            </span>
          </p>
          <p className="text-xs text-zinc-400 mt-2 tabular-nums">
            {presentCount} present logged
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
          <p className="text-xs font-medium text-zinc-400">Courses &amp; Sessions</p>
          <p className="text-3xl font-bold text-zinc-50 font-mono tabular-nums mt-2">
            {db.courses.length}
          </p>
          <p className="text-xs text-zinc-400 mt-2 tabular-nums">
            {coursesCount} courses · {sessionsCount} grade sessions
          </p>
        </div>

        {isAdmin ? (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-zinc-400">Guys &amp; Admins</p>
              <p className="text-3xl font-bold text-zinc-50 font-mono tabular-nums mt-2">
                {db.guys.length}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('guys')}
              className="mt-2 text-xs font-medium text-[#FFCE00] hover:text-amber-300 inline-flex items-center gap-1 w-fit cursor-pointer"
            >
              <span>Permissions Board</span>
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
            <p className="text-xs font-medium text-zinc-400">Student Levels</p>
            <p className="text-3xl font-bold text-zinc-50 font-mono tabular-nums mt-2">
              {db.studentLevels.length}
            </p>
            <p className="text-xs text-zinc-400 mt-2">
              Active German class levels
            </p>
          </div>
        )}
      </section>

      {/* Official Dual Stamps Card */}
      <section
        aria-label="Official teacher and academy stamps"
        className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-col lg:flex-row items-center justify-between gap-5"
      >
        <div className="flex flex-col sm:flex-row items-center gap-4 min-w-0">
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 px-4 py-3 flex items-center justify-center gap-4 shrink-0">
            {stamp.enabled && (
              <TeacherStampBadge stamp={stamp} size={76} onDarkBackground />
            )}
            {secondaryStamp.enabled && (
              <TeacherStampBadge stamp={secondaryStamp} size={74} onDarkBackground />
            )}
            {!stamp.enabled && !secondaryStamp.enabled && (
              <Stamp className="w-7 h-7 text-zinc-600" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 space-y-1 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-zinc-50">
                Official Stamps · الختمان الرسميان
              </h2>
              <span
                className={`text-[11px] font-mono font-semibold ${
                  stamp.enabled || secondaryStamp.enabled
                    ? 'text-emerald-400'
                    : 'text-zinc-500'
                }`}
              >
                {stamp.enabled || secondaryStamp.enabled
                  ? 'Active on ID Cards & QR Sheets'
                  : 'Disabled'}
              </span>
            </div>
            <p className="text-xs text-zinc-300" dir="auto">
              <span className="font-semibold text-zinc-100">{stamp.title}</span>
              {' & '}
              <span className="font-mono font-semibold text-[#FFCE00]">
                {secondaryStamp.title}
              </span>
            </p>
            <p className="text-xs text-zinc-500">
              Printed automatically onto student ID cards and QR rosters. Upload custom PNGs or adjust colors anytime.
            </p>
          </div>
        </div>

        {isAdmin && onOpenStampSettings && (
          <button
            type="button"
            onClick={onOpenStampSettings}
            className="px-4 py-2 bg-zinc-950 border border-zinc-700 hover:border-[#FFCE00]/60 hover:bg-zinc-800 text-zinc-100 text-xs font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Stamp className="w-3.5 h-3.5 text-[#FFCE00]" aria-hidden="true" />
            <span>Customize / Upload Stamps</span>
          </button>
        )}
      </section>

      {/* Quick Operations + Database Sheets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-zinc-50">
                Recent Attendance Log
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Latest marks across courses and grade sessions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium text-[#FFCE00] hover:text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Take Attendance</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {db.attendance.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2.5">
              <p className="text-sm font-medium text-zinc-100">
                No attendance marks recorded yet
              </p>
              <p className="text-xs text-zinc-400 max-w-sm mx-auto">
                Add your German students (with automatic QR IDs) and create a Deutschkurs or session, then mark or scan attendance.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="mt-1 px-4 py-2 bg-[#C8102E] hover:bg-[#DC143C] text-white text-xs font-semibold rounded-lg cursor-pointer transition-colors"
              >
                Add First Student
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 text-xs text-zinc-400 bg-zinc-950/60">
                    <th className="py-2.5 px-4 font-medium">Student</th>
                    <th className="py-2.5 px-4 font-medium">Course / Session</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium">Taken By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80 text-sm">
                  {db.attendance.slice(0, 5).map((row) => (
                    <tr key={row.recordId} className="hover:bg-zinc-800/50">
                      <td className="py-3 px-4">
                        <p className="font-medium text-zinc-100">{row.studentName}</p>
                        <p className="text-xs text-zinc-400 font-mono tabular-nums">
                          {row.studentId} · {row.studentLevel}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-zinc-200">{row.courseOrSessionTitle}</p>
                        <p className="text-xs text-zinc-400">{row.kind}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`text-xs font-semibold ${
                            row.status === 'Present'
                              ? 'text-emerald-400'
                              : row.status === 'Absent'
                              ? 'text-red-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-zinc-300">
                        {row.takenBy}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-zinc-50">
                Database Excel Sheets
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {canOpenSheets
                  ? 'Click any sheet to edit rows inline or import/export'
                  : 'Operational sheet counts across your workspace'}
              </p>
            </div>
            {canOpenSheets && (
              <button
                type="button"
                onClick={() => onNavigate('sheets')}
                className="text-xs font-medium text-[#FFCE00] hover:text-amber-300 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Open Sheets</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <ul className="divide-y divide-zinc-800 flex-1">
            {coreSheetSummary.map((item) => (
              <li key={item.key}>
                {canOpenSheets ? (
                  <button
                    type="button"
                    onClick={() => onOpenSheet(item.key)}
                    className="w-full px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-zinc-800/50 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-mono font-semibold text-zinc-100 truncate">
                        {item.key}
                      </p>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {item.detail}
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-zinc-300 shrink-0">
                      {item.count} rows
                    </span>
                  </button>
                ) : (
                  <div className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left">
                    <div className="min-w-0">
                      <p className="text-sm font-mono font-semibold text-zinc-100 truncate">
                        {item.key}
                      </p>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {item.detail}
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-zinc-300 shrink-0">
                      {item.count} rows
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>

          <div
            className={`p-4 border-t border-zinc-800 bg-zinc-950/60 grid gap-2 ${
              canManageCourses ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            <button
              type="button"
              onClick={() => onNavigate('students')}
              className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-amber-500/10 hover:border-[#FFCE00]/60 text-xs font-medium text-zinc-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#FFCE00]" aria-hidden="true" />
              <span>Add Student</span>
            </button>
            {canManageCourses && (
              <button
                type="button"
                onClick={() => onNavigate('courses')}
                className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-amber-500/10 hover:border-[#FFCE00]/60 text-xs font-medium text-zinc-200 whitespace-nowrap cursor-pointer transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#FFCE00]" aria-hidden="true" />
                <span>Add Course</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-amber-500/10 hover:border-[#FFCE00]/60 text-xs font-medium text-zinc-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-[#FFCE00]" aria-hidden="true" />
              <span>Attendance</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
