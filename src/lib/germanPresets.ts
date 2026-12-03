import type { AttendanceRow, StudentRow } from './types.ts';

export const GERMAN_CEFR_LEVELS = [
  {
    levelName: 'A1',
    code: 'GER-A1',
    leadInstructor: 'Deutschlehrer',
    capacity: 25,
  },
  {
    levelName: 'A2',
    code: 'GER-A2',
    leadInstructor: 'Deutschlehrer',
    capacity: 25,
  },
  {
    levelName: 'B1',
    code: 'GER-B1',
    leadInstructor: 'Deutschlehrer',
    capacity: 25,
  },
  {
    levelName: 'B2',
    code: 'GER-B2',
    leadInstructor: 'Deutschlehrer',
    capacity: 25,
  },
  {
    levelName: 'C1',
    code: 'GER-C1',
    leadInstructor: 'Deutschlehrer',
    capacity: 20,
  },
] as const;

export const GERMAN_LEVEL_SUGGESTIONS: readonly string[] = [
  'A1',
  'A1.1',
  'A1.2',
  'A2',
  'A2.1',
  'A2.2',
  'B1',
  'B1.1',
  'B1.2',
  'B2',
  'C1',
  'C2',
  'Goethe-Zertifikat Prep',
  'TestDaF Prep',
];

export const GERMAN_SESSION_SUGGESTIONS: readonly string[] = [
  'Deutsch A1 Intensivkurs',
  'Deutsch A2 Grundkurs',
  'Grammatik & Wortschatz',
  'Konversationstraining',
  'Hörverstehen & Diktat',
  'Leseverstehen & Aufsatz',
  'Aussprache & Phonetik',
  'Goethe-Zertifikat Prüfungsvorbereitung',
];

export const GERMAN_ATTENDANCE_NOTE_SUGGESTIONS: readonly string[] = [
  'Entschuldigt (Excused)',
  'Krankmeldung (Sick)',
  'Verspätet (Arrived late)',
  'Hausaufgaben besprochen',
];

export function mergeLevelSuggestions(existingLevels: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const lvl of [...existingLevels, ...GERMAN_LEVEL_SUGGESTIONS]) {
    const clean = lvl.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

export function buildAbsentFollowUpSummary(params: {
  date: string;
  courseTitle: string;
  absentMarks: Pick<AttendanceRow, 'studentId' | 'studentName' | 'studentLevel' | 'note'>[];
  students: Pick<StudentRow, 'studentId' | 'parentName' | 'parentPhone'>[];
}): string {
  const { date, courseTitle, absentMarks, students } = params;
  const studentLookup = new Map(students.map((s) => [s.studentId, s]));
  const header = `Absent Report — ${courseTitle} (${date})`;
  if (absentMarks.length === 0) {
    return `${header}\nNo absent students.`;
  }
  const lines = absentMarks.map((mark, index) => {
    const stu = studentLookup.get(mark.studentId);
    const parentText = stu
      ? `Parent: ${stu.parentName} (${stu.parentPhone})`
      : 'Parent contact not on file';
    const noteText = mark.note ? ` · Note: ${mark.note}` : '';
    return `${index + 1}. ${mark.studentName} [${mark.studentId} · ${mark.studentLevel}] — ${parentText}${noteText}`;
  });
  return `${header}\n${lines.join('\n')}`;
}
