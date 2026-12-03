import type {
  AccountRole,
  AttendanceRow,
  AttendanceStatus,
  ClientDatabaseState,
  CourseKind,
  CourseOrSessionRow,
  DashboardTab,
  GuyPermissions,
  SheetKey,
  StudentLevelRow,
  StudentRow,
} from './types.ts';

export const PASSWORD_TAKEN_ERROR = 'error444the password is taken';

export const DEFAULT_GUY_PERMISSIONS: GuyPermissions = {
  viewOverview: false,
  editStudentLevels: false,
  manageCourses: false,
  accessSheets: false,
  exportExcel: false,
};

export const FULL_ADMIN_PERMISSIONS: GuyPermissions = {
  viewOverview: true,
  editStudentLevels: true,
  manageCourses: true,
  accessSheets: true,
  exportExcel: true,
};

export interface GuyPermissionDefinition {
  key: keyof GuyPermissions;
  label: string;
  description: string;
}

export const GUY_PERMISSION_OPTIONS: GuyPermissionDefinition[] = [
  {
    key: 'viewOverview',
    label: 'Admin Overview',
    description: 'View KPI totals, recent attendance log, and quick workspace metrics.',
  },
  {
    key: 'editStudentLevels',
    label: 'Edit Student Levels',
    description: 'Change student CEFR levels inline and add new student levels.',
  },
  {
    key: 'manageCourses',
    label: 'Courses & Sessions',
    description: 'View and create German courses and grade-scoped sessions.',
  },
  {
    key: 'accessSheets',
    label: 'Excel Sheets DB',
    description: 'Edit operational Excel sheets inline and import spreadsheet rows.',
  },
  {
    key: 'exportExcel',
    label: 'Export Excel (.xlsx)',
    description: 'Download full .xlsx workbooks and individual sheet exports.',
  },
];

export function resolveAccountPermissions(
  role: AccountRole,
  raw?: Partial<GuyPermissions> | null
): GuyPermissions {
  if (role === 'admin') {
    return { ...FULL_ADMIN_PERMISSIONS };
  }
  return {
    viewOverview: Boolean(raw?.viewOverview),
    editStudentLevels: Boolean(raw?.editStudentLevels),
    manageCourses: Boolean(raw?.manageCourses),
    accessSheets: Boolean(raw?.accessSheets),
    exportExcel: Boolean(raw?.exportExcel),
  };
}

export function countEnabledPermissions(perms: GuyPermissions): number {
  return GUY_PERMISSION_OPTIONS.filter((opt) => perms[opt.key]).length;
}

export function formatPermissionsSummary(
  role: AccountRole,
  raw?: Partial<GuyPermissions> | null
): string {
  if (role === 'admin') return 'Full (Admin)';
  const perms = resolveAccountPermissions(role, raw);
  const enabled = GUY_PERMISSION_OPTIONS.filter((opt) => perms[opt.key]).map(
    (opt) => opt.label
  );
  if (enabled.length === 0) return 'Standard (Students & Attendance)';
  return `${enabled.length}/${GUY_PERMISSION_OPTIONS.length} (${enabled.join(', ')})`;
}

export function canAccessTab(
  role: AccountRole,
  perms: GuyPermissions,
  tab: DashboardTab
): boolean {
  if (tab === 'students' || tab === 'attendance') return true;
  if (role === 'admin') return true;
  switch (tab) {
    case 'overview':
      return perms.viewOverview;
    case 'courses':
      return perms.manageCourses;
    case 'sheets':
      return perms.accessSheets;
    case 'guys':
      return false;
  }
}

export function getDefaultTabForSession(
  role: AccountRole,
  perms: GuyPermissions
): DashboardTab {
  if (role === 'admin' || perms.viewOverview) return 'overview';
  return 'students';
}

export function updateGuyPermissionsRecord<T extends ClientDatabaseState>(
  db: T,
  accountId: string,
  permissions: Partial<GuyPermissions>
): { ok: boolean; error?: string; db?: T; permissions?: GuyPermissions } {
  const idx = db.guys.findIndex((g) => g.accountId === accountId);
  if (idx < 0) return { ok: false, error: 'Account not found.' };
  const target = db.guys[idx];
  if (target.role === 'admin') {
    return {
      ok: false,
      error: 'Admin accounts already hold full workspace permissions.',
    };
  }
  const normalized = resolveAccountPermissions('guy', permissions);
  const nextGuys = db.guys.map((g, i) =>
    i === idx ? { ...g, permissions: normalized } : g
  );
  return {
    ok: true,
    permissions: normalized,
    db: { ...db, guys: nextGuys },
  };
}

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Prevents spreadsheet formula injection when exporting cells to CSV/XLSX.
 */
export function sanitizeSpreadsheetCell(value: string | number | undefined): string | number {
  if (typeof value === 'number') return value;
  const text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

/**
 * Generates a normalized username ending with `.admin` or `.guy`
 * matching the flowchart: "if guy create user+guy if admin create user+admin".
 */
export function formatAccountUsername(name: string, role: AccountRole): string {
  const cleanedBase = name
    .trim()
    .toLowerCase()
    .replace(/\.(admin|guy)$/i, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');

  if (!cleanedBase) {
    return '';
  }

  return `${cleanedBase}.${role}`;
}

export function detectAccountSuffix(username: string): AccountRole | null {
  const normalized = username.trim().toLowerCase();
  if (normalized.endsWith('.admin')) return 'admin';
  if (normalized.endsWith('.guy')) return 'guy';
  return null;
}

export function makeUniqueUsername<
  T extends { credentials: { username: string }[]; guys: { username: string }[] }
>(db: T, baseName: string, role: AccountRole): string {
  const primary = formatAccountUsername(baseName, role);
  if (!primary) return '';

  const taken = new Set([
    ...db.credentials.map((c) => c.username.toLowerCase()),
    ...db.guys.map((g) => g.username.toLowerCase()),
  ]);

  if (!taken.has(primary.toLowerCase())) {
    return primary;
  }

  const stem = primary.replace(/\.(admin|guy)$/i, '');
  let counter = 2;
  while (taken.has(`${stem}${counter}.${role}`.toLowerCase())) {
    counter += 1;
  }
  return `${stem}${counter}.${role}`;
}

export function suggestNextStudentId(students: StudentRow[]): string {
  const numbers = students
    .map((s) => {
      const m = s.studentId.match(/(\d+)$/);
      return m ? parseInt(m[1], 10) : 0;
    })
    .filter((n) => !Number.isNaN(n));
  const maxNum = numbers.length > 0 ? Math.max(...numbers) : 1000;
  return `STU-${maxNum + 1}`;
}

function ensureLevelExists<T extends { studentLevels: StudentLevelRow[] }>(
  db: T,
  levelName: string
): StudentLevelRow[] {
  const trimmed = levelName.trim();
  if (!trimmed || trimmed === 'All Grades') return db.studentLevels;
  const exists = db.studentLevels.some(
    (l) => l.levelName.toLowerCase() === trimmed.toLowerCase()
  );
  if (exists) return db.studentLevels;

  const codePrefix = trimmed
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6);
  const nextLevel: StudentLevelRow = {
    levelId: `LVL-${String(db.studentLevels.length + 1).padStart(2, '0')}`,
    levelName: trimmed,
    code: codePrefix || `LVL${db.studentLevels.length + 1}`,
    leadInstructor: 'Assigned Faculty',
    capacity: 35,
    createdAt: todayIsoDate(),
  };
  return [...db.studentLevels, nextLevel];
}

export interface AddStudentInput {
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
  enrollmentDate?: string;
}

export function addStudentRecord<
  T extends { students: StudentRow[]; studentLevels: StudentLevelRow[] }
>(
  db: T,
  input: AddStudentInput
): { ok: boolean; error?: string; db?: T; student?: StudentRow } {
  const id = input.studentId.trim().toUpperCase();
  const studentName = input.studentName.trim();
  const studentLevel = input.studentLevel.trim();
  const parentName = input.parentName.trim();
  const parentPhone = input.parentPhone.trim();

  if (!id) return { ok: false, error: 'Student ID is required.' };
  if (db.students.some((s) => s.studentId.toUpperCase() === id)) {
    return { ok: false, error: `Student ID "${id}" already exists.` };
  }
  if (!studentName) return { ok: false, error: 'Student full name is required.' };
  if (!studentLevel) return { ok: false, error: 'Student level is required.' };
  if (!parentName) return { ok: false, error: 'Parent / guardian name is required.' };
  if (!parentPhone) return { ok: false, error: 'Parent / guardian phone is required.' };

  const student: StudentRow = {
    studentId: id,
    studentName,
    studentLevel,
    studentEmail: input.studentEmail.trim(),
    studentPhone: input.studentPhone.trim(),
    parentName,
    parentRelation: input.parentRelation.trim() || 'Guardian',
    parentPhone,
    parentEmail: input.parentEmail.trim(),
    enrollmentDate: input.enrollmentDate ?? todayIsoDate(),
    notes: input.notes?.trim() || undefined,
  };

  return {
    ok: true,
    student,
    db: {
      ...db,
      studentLevels: ensureLevelExists(db, studentLevel),
      students: [student, ...db.students],
    },
  };
}

export interface AddCourseOrSessionInput {
  title: string;
  kind: CourseKind;
  gradeLevel: string;
  instructor: string;
  schedule: string;
  room: string;
  createdAt?: string;
}

export function addCourseOrSessionRecord<
  T extends { courses: CourseOrSessionRow[]; studentLevels: StudentLevelRow[] }
>(
  db: T,
  input: AddCourseOrSessionInput
): { ok: boolean; error?: string; db?: T; item?: CourseOrSessionRow } {
  const title = input.title.trim();
  const gradeLevel = input.gradeLevel.trim();
  const instructor = input.instructor.trim();

  if (!title) return { ok: false, error: 'Course or session title is required.' };
  if (input.kind === 'Session' && !gradeLevel) {
    return { ok: false, error: 'Please enter or select which grade this session belongs to.' };
  }
  if (!instructor) return { ok: false, error: 'Instructor name is required.' };

  const prefix = input.kind === 'Session' ? 'SES' : 'CRS';
  let seq = 201 + db.courses.length;
  const existingIds = new Set(db.courses.map((c) => c.courseId));
  while (existingIds.has(`${prefix}-${seq}`)) {
    seq += 1;
  }

  const resolvedGrade = gradeLevel || 'All Grades';
  const item: CourseOrSessionRow = {
    courseId: `${prefix}-${seq}`,
    title,
    kind: input.kind,
    gradeLevel: resolvedGrade,
    instructor,
    schedule: input.schedule.trim() || 'TBA',
    room: input.room.trim() || 'Main Campus',
    createdAt: input.createdAt ?? todayIsoDate(),
  };

  return {
    ok: true,
    item,
    db: {
      ...db,
      studentLevels: ensureLevelExists(db, resolvedGrade),
      courses: [item, ...db.courses],
    },
  };
}

export function addStudentLevelRecord<T extends { studentLevels: StudentLevelRow[] }>(
  db: T,
  input: { levelName: string; code: string; leadInstructor: string; capacity: number }
): { ok: boolean; error?: string; db?: T; level?: StudentLevelRow } {
  const levelName = input.levelName.trim();
  const code = input.code.trim().toUpperCase();
  const leadInstructor = input.leadInstructor.trim();

  if (!levelName) return { ok: false, error: 'Level name is required.' };
  if (!code) return { ok: false, error: 'Level code is required.' };
  if (db.studentLevels.some((l) => l.levelName.toLowerCase() === levelName.toLowerCase())) {
    return { ok: false, error: `Student level "${levelName}" already exists.` };
  }

  let nextNum = db.studentLevels.length + 1;
  const usedIds = new Set(db.studentLevels.map((l) => l.levelId));
  while (usedIds.has(`LVL-${String(nextNum).padStart(2, '0')}`)) {
    nextNum += 1;
  }

  const level: StudentLevelRow = {
    levelId: `LVL-${String(nextNum).padStart(2, '0')}`,
    levelName,
    code,
    leadInstructor: leadInstructor || 'Assigned Faculty',
    capacity: Number.isFinite(input.capacity) && input.capacity > 0 ? input.capacity : 35,
    createdAt: todayIsoDate(),
  };

  return {
    ok: true,
    level,
    db: {
      ...db,
      studentLevels: [...db.studentLevels, level],
    },
  };
}

export function recordAttendanceMark<
  T extends {
    students: StudentRow[];
    courses: CourseOrSessionRow[];
    attendance: AttendanceRow[];
  }
>(
  db: T,
  input: {
    date: string;
    studentId: string;
    courseOrSessionId: string;
    status: AttendanceStatus;
    takenBy: string;
    note?: string;
  }
): { ok: boolean; error?: string; db?: T; record?: AttendanceRow } {
  const student = db.students.find((s) => s.studentId === input.studentId);
  if (!student) return { ok: false, error: 'Student not found.' };

  const course = db.courses.find((c) => c.courseId === input.courseOrSessionId);
  if (!course) return { ok: false, error: 'Course or session not found.' };

  const existingIdx = db.attendance.findIndex(
    (a) =>
      a.date === input.date &&
      a.studentId === input.studentId &&
      a.courseOrSessionId === input.courseOrSessionId
  );

  let nextAttSeq = 5001 + db.attendance.length;
  const usedRecordIds = new Set(db.attendance.map((a) => a.recordId));
  while (usedRecordIds.has(`ATT-${nextAttSeq}`)) {
    nextAttSeq += 1;
  }

  const record: AttendanceRow = {
    recordId:
      existingIdx >= 0 ? db.attendance[existingIdx].recordId : `ATT-${nextAttSeq}`,
    date: input.date,
    studentId: student.studentId,
    studentName: student.studentName,
    studentLevel: student.studentLevel,
    courseOrSessionId: course.courseId,
    courseOrSessionTitle: course.title,
    kind: course.kind,
    status: input.status,
    takenBy: input.takenBy,
    note: input.note?.trim() || undefined,
  };

  const nextAttendance =
    existingIdx >= 0
      ? db.attendance.map((item, idx) => (idx === existingIdx ? record : item))
      : [record, ...db.attendance];

  return {
    ok: true,
    record,
    db: {
      ...db,
      attendance: nextAttendance,
    },
  };
}

export function updateSheetRow<T extends ClientDatabaseState>(
  db: T,
  sheet: SheetKey,
  rowKey: string,
  updates: Record<string, string | number>
): { ok: boolean; error?: string; db?: T } {
  if (sheet === 'usernames&passwords') {
    return {
      ok: false,
      error: 'usernames&passwords sheet is read-only for password privacy.',
    };
  }

  switch (sheet) {
    case 'student level': {
      const idx = db.studentLevels.findIndex((r) => r.levelId === rowKey);
      if (idx < 0) return { ok: false, error: 'Row not found.' };
      const current = db.studentLevels[idx];
      const nextLevelName =
        updates.levelName !== undefined ? String(updates.levelName).trim() : current.levelName;
      if (!nextLevelName) return { ok: false, error: 'levelName cannot be empty.' };

      const updated: StudentLevelRow = {
        ...current,
        levelName: nextLevelName,
        code:
          updates.code !== undefined
            ? String(updates.code).trim().toUpperCase() || current.code
            : current.code,
        leadInstructor:
          updates.leadInstructor !== undefined
            ? String(updates.leadInstructor).trim()
            : current.leadInstructor,
        capacity:
          updates.capacity !== undefined && Number(updates.capacity) > 0
            ? Number(updates.capacity)
            : current.capacity,
      };
      const nextLevels = db.studentLevels.map((r, i) => (i === idx ? updated : r));
      return { ok: true, db: { ...db, studentLevels: nextLevels } };
    }
    case 'students': {
      const idx = db.students.findIndex((r) => r.studentId === rowKey);
      if (idx < 0) return { ok: false, error: 'Student row not found.' };
      const current = db.students[idx];
      const nextLevel =
        updates.studentLevel !== undefined
          ? String(updates.studentLevel).trim() || current.studentLevel
          : current.studentLevel;
      const updated: StudentRow = {
        ...current,
        studentName:
          updates.studentName !== undefined
            ? String(updates.studentName).trim() || current.studentName
            : current.studentName,
        studentLevel: nextLevel,
        studentEmail:
          updates.studentEmail !== undefined
            ? String(updates.studentEmail).trim()
            : current.studentEmail,
        studentPhone:
          updates.studentPhone !== undefined
            ? String(updates.studentPhone).trim()
            : current.studentPhone,
        parentName:
          updates.parentName !== undefined
            ? String(updates.parentName).trim() || current.parentName
            : current.parentName,
        parentRelation:
          updates.parentRelation !== undefined
            ? String(updates.parentRelation).trim() || current.parentRelation
            : current.parentRelation,
        parentPhone:
          updates.parentPhone !== undefined
            ? String(updates.parentPhone).trim() || current.parentPhone
            : current.parentPhone,
        parentEmail:
          updates.parentEmail !== undefined
            ? String(updates.parentEmail).trim()
            : current.parentEmail,
      };
      const nextStudents = db.students.map((r, i) => (i === idx ? updated : r));
      return {
        ok: true,
        db: {
          ...db,
          studentLevels: ensureLevelExists(db, nextLevel),
          students: nextStudents,
        },
      };
    }
    case 'guys': {
      const idx = db.guys.findIndex((r) => r.accountId === rowKey);
      if (idx < 0) return { ok: false, error: 'Account row not found.' };
      const current = db.guys[idx];
      const nextStatus =
        updates.status === 'Active' || updates.status === 'Inactive'
          ? updates.status
          : current.status;
      const updated = {
        ...current,
        fullName:
          updates.fullName !== undefined
            ? String(updates.fullName).trim() || current.fullName
            : current.fullName,
        department:
          updates.department !== undefined
            ? String(updates.department).trim() || current.department
            : current.department,
        status: nextStatus,
      };
      const nextGuys = db.guys.map((r, i) => (i === idx ? updated : r));
      return { ok: true, db: { ...db, guys: nextGuys } };
    }
    case 'courses': {
      const idx = db.courses.findIndex((r) => r.courseId === rowKey);
      if (idx < 0) return { ok: false, error: 'Course row not found.' };
      const current = db.courses[idx];
      const nextKind: CourseKind =
        updates.kind === 'Course' || updates.kind === 'Session'
          ? updates.kind
          : current.kind;
      const nextGrade =
        updates.gradeLevel !== undefined
          ? String(updates.gradeLevel).trim() || current.gradeLevel
          : current.gradeLevel;
      const updated: CourseOrSessionRow = {
        ...current,
        title:
          updates.title !== undefined
            ? String(updates.title).trim() || current.title
            : current.title,
        kind: nextKind,
        gradeLevel: nextGrade,
        instructor:
          updates.instructor !== undefined
            ? String(updates.instructor).trim() || current.instructor
            : current.instructor,
        schedule:
          updates.schedule !== undefined
            ? String(updates.schedule).trim()
            : current.schedule,
        room:
          updates.room !== undefined ? String(updates.room).trim() : current.room,
      };
      const nextCourses = db.courses.map((r, i) => (i === idx ? updated : r));
      return {
        ok: true,
        db: {
          ...db,
          studentLevels: ensureLevelExists(db, nextGrade),
          courses: nextCourses,
        },
      };
    }
    case 'attendance': {
      const idx = db.attendance.findIndex((r) => r.recordId === rowKey);
      if (idx < 0) return { ok: false, error: 'Attendance row not found.' };
      const current = db.attendance[idx];
      const nextStatus: AttendanceStatus =
        updates.status === 'Present' ||
        updates.status === 'Absent' ||
        updates.status === 'Late'
          ? updates.status
          : current.status;
      const updated: AttendanceRow = {
        ...current,
        status: nextStatus,
        note:
          updates.note !== undefined ? String(updates.note).trim() || undefined : current.note,
      };
      const nextAttendance = db.attendance.map((r, i) => (i === idx ? updated : r));
      return { ok: true, db: { ...db, attendance: nextAttendance } };
    }
  }
}

export function deleteSheetRow<T extends ClientDatabaseState>(
  db: T,
  sheet: SheetKey,
  rowKey: string,
  currentUsername: string
): { ok: boolean; error?: string; db?: T } {
  switch (sheet) {
    case 'student level':
      return {
        ok: true,
        db: {
          ...db,
          studentLevels: db.studentLevels.filter((r) => r.levelId !== rowKey),
        },
      };
    case 'students':
      return {
        ok: true,
        db: {
          ...db,
          students: db.students.filter((r) => r.studentId !== rowKey),
        },
      };
    case 'courses':
      return {
        ok: true,
        db: {
          ...db,
          courses: db.courses.filter((r) => r.courseId !== rowKey),
        },
      };
    case 'attendance':
      return {
        ok: true,
        db: {
          ...db,
          attendance: db.attendance.filter((r) => r.recordId !== rowKey),
        },
      };
    case 'guys': {
      const target = db.guys.find((g) => g.accountId === rowKey);
      if (!target) return { ok: false, error: 'Account not found.' };
      if (target.username.toLowerCase() === currentUsername.toLowerCase()) {
        return { ok: false, error: 'You cannot delete your currently active session account.' };
      }
      return {
        ok: true,
        db: {
          ...db,
          guys: db.guys.filter((g) => g.accountId !== rowKey),
          credentials: db.credentials.filter(
            (c) => c.username.toLowerCase() !== target.username.toLowerCase()
          ),
        },
      };
    }
    case 'usernames&passwords':
      return {
        ok: false,
        error: 'Manage operator accounts via the guys sheet to keep credentials synced.',
      };
  }
}

export function importRowsIntoSheet<T extends ClientDatabaseState>(
  db: T,
  sheet: SheetKey,
  rawRows: Record<string, unknown>[]
): { ok: boolean; added: number; skipped: number; error?: string; db?: T } {
  if (sheet === 'usernames&passwords' || sheet === 'guys' || sheet === 'attendance') {
    return {
      ok: false,
      added: 0,
      skipped: 0,
      error: `Direct import is supported for student level, students, and courses sheets.`,
    };
  }

  let nextDb: T = db;
  let added = 0;
  let skipped = 0;

  for (const row of rawRows) {
    if (sheet === 'student level') {
      const levelName = String(row.levelName ?? row['Student Level'] ?? row.level ?? '').trim();
      const code = String(row.code ?? row.Code ?? levelName.slice(0, 6)).trim();
      const leadInstructor = String(row.leadInstructor ?? row.Instructor ?? 'Assigned Faculty').trim();
      const capacity = Number(row.capacity ?? row.Capacity ?? 35);
      const res = addStudentLevelRecord(nextDb, {
        levelName,
        code,
        leadInstructor,
        capacity,
      });
      if (res.ok && res.db) {
        nextDb = res.db;
        added += 1;
      } else {
        skipped += 1;
      }
    } else if (sheet === 'students') {
      const studentId =
        String(row.studentId ?? row['Student ID'] ?? row.id ?? '').trim() ||
        suggestNextStudentId(nextDb.students);
      const res = addStudentRecord(nextDb, {
        studentId,
        studentName: String(row.studentName ?? row['Student Name'] ?? row.name ?? '').trim(),
        studentLevel: String(row.studentLevel ?? row['Student Level'] ?? row.grade ?? '').trim(),
        studentEmail: String(row.studentEmail ?? row['Student Email'] ?? '').trim(),
        studentPhone: String(row.studentPhone ?? row['Student Phone'] ?? '').trim(),
        parentName: String(row.parentName ?? row['Parent Name'] ?? '').trim(),
        parentRelation: String(row.parentRelation ?? row.Relation ?? 'Guardian').trim(),
        parentPhone: String(row.parentPhone ?? row['Parent Phone'] ?? '').trim(),
        parentEmail: String(row.parentEmail ?? row['Parent Email'] ?? '').trim(),
      });
      if (res.ok && res.db) {
        nextDb = res.db;
        added += 1;
      } else {
        skipped += 1;
      }
    } else if (sheet === 'courses') {
      const rawKind = String(row.kind ?? row.Type ?? 'Course').trim();
      const kind: CourseKind = rawKind.toLowerCase() === 'session' ? 'Session' : 'Course';
      const res = addCourseOrSessionRecord(nextDb, {
        title: String(row.title ?? row.Title ?? '').trim(),
        kind,
        gradeLevel: String(row.gradeLevel ?? row.Grade ?? row['Student Level'] ?? '').trim(),
        instructor: String(row.instructor ?? row.Instructor ?? '').trim(),
        schedule: String(row.schedule ?? row.Schedule ?? 'TBA').trim(),
        room: String(row.room ?? row.Room ?? 'Main Campus').trim(),
      });
      if (res.ok && res.db) {
        nextDb = res.db;
        added += 1;
      } else {
        skipped += 1;
      }
    }
  }

  return { ok: true, added, skipped, db: nextDb };
}

export interface SheetMetadata {
  columns: string[];
  primaryKey: string;
  editableColumns: string[];
  rows: Record<string, string | number>[];
}

export function getSheetRows(db: ClientDatabaseState, sheet: SheetKey): SheetMetadata {
  switch (sheet) {
    case 'student level':
      return {
        columns: ['levelId', 'levelName', 'code', 'leadInstructor', 'capacity', 'createdAt'],
        primaryKey: 'levelId',
        editableColumns: ['levelName', 'code', 'leadInstructor', 'capacity'],
        rows: db.studentLevels.map((r) => ({ ...r })),
      };
    case 'students':
      return {
        columns: [
          'studentId',
          'studentName',
          'studentLevel',
          'studentEmail',
          'studentPhone',
          'parentName',
          'parentRelation',
          'parentPhone',
          'parentEmail',
          'enrollmentDate',
        ],
        primaryKey: 'studentId',
        editableColumns: [
          'studentName',
          'studentLevel',
          'studentEmail',
          'studentPhone',
          'parentName',
          'parentRelation',
          'parentPhone',
          'parentEmail',
        ],
        rows: db.students.map((r) => ({
          studentId: r.studentId,
          studentName: r.studentName,
          studentLevel: r.studentLevel,
          studentEmail: r.studentEmail,
          studentPhone: r.studentPhone,
          parentName: r.parentName,
          parentRelation: r.parentRelation,
          parentPhone: r.parentPhone,
          parentEmail: r.parentEmail,
          enrollmentDate: r.enrollmentDate,
        })),
      };
    case 'usernames&passwords':
      return {
        columns: ['username', 'passwordStatus', 'role', 'createdAt'],
        primaryKey: 'username',
        editableColumns: [],
        rows: db.credentials.map((r) => ({
          username: r.username,
          passwordStatus: r.passwordStatus,
          role: r.role,
          createdAt: r.createdAt,
        })),
      };
    case 'guys':
      return {
        columns: [
          'accountId',
          'fullName',
          'username',
          'role',
          'department',
          'joinedAt',
          'status',
          'permissions',
        ],
        primaryKey: 'accountId',
        editableColumns: ['fullName', 'department', 'status'],
        rows: db.guys.map((r) => ({
          accountId: r.accountId,
          fullName: r.fullName,
          username: r.username,
          role: r.role,
          department: r.department,
          joinedAt: r.joinedAt,
          status: r.status,
          permissions: formatPermissionsSummary(r.role, r.permissions),
        })),
      };
    case 'courses':
      return {
        columns: ['courseId', 'title', 'kind', 'gradeLevel', 'instructor', 'schedule', 'room', 'createdAt'],
        primaryKey: 'courseId',
        editableColumns: ['title', 'kind', 'gradeLevel', 'instructor', 'schedule', 'room'],
        rows: db.courses.map((r) => ({ ...r })),
      };
    case 'attendance':
      return {
        columns: [
          'recordId',
          'date',
          'studentId',
          'studentName',
          'studentLevel',
          'courseOrSessionId',
          'courseOrSessionTitle',
          'kind',
          'status',
          'takenBy',
          'note',
        ],
        primaryKey: 'recordId',
        editableColumns: ['status', 'note'],
        rows: db.attendance.map((r) => ({
          recordId: r.recordId,
          date: r.date,
          studentId: r.studentId,
          studentName: r.studentName,
          studentLevel: r.studentLevel,
          courseOrSessionId: r.courseOrSessionId,
          courseOrSessionTitle: r.courseOrSessionTitle,
          kind: r.kind,
          status: r.status,
          takenBy: r.takenBy,
          note: r.note ?? '',
        })),
      };
  }
}
