import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CalendarClock, Plus } from 'lucide-react';
import {
  GERMAN_SESSION_SUGGESTIONS,
  mergeLevelSuggestions,
} from '../lib/germanPresets.ts';
import type { ClientDatabaseState, CourseKind } from '../lib/types.ts';

interface CoursesViewProps {
  db: ClientDatabaseState;
  onAddCourseOrSession: (input: {
    title: string;
    kind: CourseKind;
    gradeLevel: string;
    instructor: string;
    schedule: string;
    room: string;
  }) => Promise<void>;
  onTakeAttendanceForCourse: (courseId: string) => void;
}

export const CoursesView: React.FC<CoursesViewProps> = ({
  db,
  onAddCourseOrSession,
  onTakeAttendanceForCourse,
}) => {
  const [filterKind, setFilterKind] = useState<'All' | CourseKind>('All');

  // Form state
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<CourseKind>('Course');
  const [gradeLevel, setGradeLevel] = useState('');
  const [instructor, setInstructor] = useState('');
  const [schedule, setSchedule] = useState('');
  const [room, setRoom] = useState('');
  const [formError, setFormError] = useState('');
  const [successNotice, setSuccessNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const levelSuggestions = useMemo(
    () => mergeLevelSuggestions(db.studentLevels.map((l) => l.levelName)),
    [db.studentLevels]
  );

  const filteredCourses = useMemo(() => {
    if (filterKind === 'All') return db.courses;
    return db.courses.filter((c) => c.kind === filterKind);
  }, [db.courses, filterKind]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSuccessNotice('');
    setSubmitting(true);
    try {
      await onAddCourseOrSession({
        title,
        kind,
        gradeLevel: kind === 'Session' ? gradeLevel : gradeLevel || 'All Grades',
        instructor,
        schedule,
        room,
      });
      setTitle('');
      setInstructor('');
      setSchedule('');
      setRoom('');
      setSuccessNotice(`Saved ${kind} "${title.trim()}" successfully.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not add entry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Add Course or Session Form */}
      <section className="lg:col-span-5 bg-zinc-900 border border-zinc-800 rounded-xl p-6">
        <div className="pb-4 border-b border-zinc-800">
          <h2 className="text-base font-bold text-zinc-50">
            Add Course or Session
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            Specify whether this entry is a Course or Session, and assign which grade it belongs to.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
          <div>
            <span className="block text-sm font-medium text-zinc-200 mb-1.5">
              Entry Type
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setKind('Course')}
                aria-pressed={kind === 'Course'}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                  kind === 'Course'
                    ? 'border-[#FFCE00] bg-[#FFCE00]/10 text-white'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <BookOpen className={`w-4 h-4 ${kind === 'Course' ? 'text-[#FFCE00]' : 'text-zinc-400'}`} aria-hidden="true" />
                <span>Course</span>
              </button>

              <button
                type="button"
                onClick={() => setKind('Session')}
                aria-pressed={kind === 'Session'}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                  kind === 'Session'
                    ? 'border-[#FFCE00] bg-[#FFCE00]/10 text-white'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <CalendarClock className={`w-4 h-4 ${kind === 'Session' ? 'text-[#FFCE00]' : 'text-zinc-400'}`} aria-hidden="true" />
                <span>Session</span>
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="course-grade-input"
              className="block text-sm font-medium text-zinc-200 mb-1"
            >
              {kind === 'Session'
                ? 'Session in what grade? *'
                : 'Target Grade / Student Level'}
            </label>
            <input
              id="course-grade-input"
              type="text"
              list="course-grades-datalist"
              value={gradeLevel}
              onChange={(e) => setGradeLevel(e.target.value)}
              placeholder={
                kind === 'Session'
                  ? 'Type or choose e.g. A1, A2, B1'
                  : 'All Grades or e.g. A1, B1'
              }
              className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
            />
            <datalist id="course-grades-datalist">
              {kind === 'Course' && <option value="All Grades" />}
              {levelSuggestions.map((lvl) => (
                <option key={lvl} value={lvl} />
              ))}
            </datalist>
          </div>

          <div>
            <label
              htmlFor="course-title-input"
              className="block text-sm font-medium text-zinc-200 mb-1"
            >
              {kind} Title *
            </label>
            <input
              id="course-title-input"
              type="text"
              list="course-title-datalist"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                kind === 'Session'
                  ? 'e.g. Konversation & Grammatik B1'
                  : 'e.g. Deutsch A2 Intensivkurs'
              }
              className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
            />
            <datalist id="course-title-datalist">
              {GERMAN_SESSION_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div>
            <label
              htmlFor="course-instructor-input"
              className="block text-sm font-medium text-zinc-200 mb-1"
            >
              Instructor *
            </label>
            <input
              id="course-instructor-input"
              type="text"
              value={instructor}
              onChange={(e) => setInstructor(e.target.value)}
              placeholder="e.g. Herr Lukas Weber"
              className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="course-schedule-input"
                className="block text-sm font-medium text-zinc-200 mb-1"
              >
                Schedule
              </label>
              <input
                id="course-schedule-input"
                type="text"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="Mo/Mi 16:00"
                className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
              />
            </div>
            <div>
              <label
                htmlFor="course-room-input"
                className="block text-sm font-medium text-zinc-200 mb-1"
              >
                Room / Hall
              </label>
              <input
                id="course-room-input"
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="Raum 204"
                className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
              />
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-300 font-medium"
            >
              {formError}
            </div>
          )}

          {successNotice && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-lg bg-emerald-950/60 border border-emerald-800/70 text-xs text-emerald-300 font-medium"
            >
              {successNotice}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-[#C8102E] hover:bg-[#DC143C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{submitting ? 'Saving...' : `Add ${kind}`}</span>
          </button>
        </form>
      </section>

      {/* Catalog List */}
      <section className="lg:col-span-7 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-zinc-50">
              Courses &amp; Sessions Directory
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
              {filteredCourses.length} active entries
            </p>
          </div>

          <div
            className="inline-flex items-center p-1 bg-zinc-950 border border-zinc-800 rounded-lg"
            role="tablist"
            aria-label="Filter courses and sessions"
          >
            {(['All', 'Course', 'Session'] as const).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={filterKind === item}
                onClick={() => setFilterKind(item)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filterKind === item
                    ? 'bg-zinc-800 text-[#FFCE00]'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {filteredCourses.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <p className="text-sm font-medium text-zinc-100">
              No courses or sessions added yet
            </p>
            <p className="text-xs text-zinc-400">
              Use the form on the left to create a Course or a grade-scoped Session.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-800 text-xs text-zinc-400 bg-zinc-950/60">
                  <th className="py-2.5 px-4 font-medium">ID</th>
                  <th className="py-2.5 px-4 font-medium">Title &amp; Schedule</th>
                  <th className="py-2.5 px-4 font-medium">Type</th>
                  <th className="py-2.5 px-4 font-medium">Grade</th>
                  <th className="py-2.5 px-4 font-medium text-right">Attendance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-sm">
                {filteredCourses.map((course) => (
                  <tr key={course.courseId} className="hover:bg-zinc-800/50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-zinc-100 tabular-nums whitespace-nowrap">
                      {course.courseId}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-zinc-100">{course.title}</p>
                      <p className="text-xs text-zinc-400">
                        {course.instructor} · {course.schedule} · {course.room}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-zinc-300 whitespace-nowrap">
                      {course.kind}
                    </td>
                    <td className="py-3 px-4 text-sm text-zinc-200 whitespace-nowrap">
                      {course.gradeLevel}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onTakeAttendanceForCourse(course.courseId)}
                        className="text-xs font-medium text-[#FFCE00] hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Take Attendance</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
