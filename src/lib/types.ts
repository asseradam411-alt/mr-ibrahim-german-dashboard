export type AccountRole = 'admin' | 'guy';

export type SheetKey =
  | 'student level'
  | 'students'
  | 'usernames&passwords'
  | 'guys'
  | 'courses'
  | 'attendance';

export interface StudentLevelRow {
  levelId: string;
  levelName: string;
  code: string;
  leadInstructor: string;
  capacity: number;
  createdAt: string;
}

export interface StudentRow {
  studentId: string;
  studentName: string;
  studentLevel: string;
  studentEmail: string;
  studentPhone: string;
  parentName: string;
  parentRelation: string;
  parentPhone: string;
  parentEmail: string;
  enrollmentDate: string;
  notes?: string;
}

export interface CredentialRecord {
  username: string;
  passwordHash: string;
  passwordFingerprint: string;
  role: AccountRole;
  createdAt: string;
}

export interface CredentialPublicRow {
  username: string;
  passwordStatus: string;
  role: AccountRole;
  createdAt: string;
}

export interface GuyPermissions {
  viewOverview: boolean;
  editStudentLevels: boolean;
  manageCourses: boolean;
  accessSheets: boolean;
  exportExcel: boolean;
}

export interface GuyRow {
  accountId: string;
  fullName: string;
  username: string;
  role: AccountRole;
  department: string;
  joinedAt: string;
  status: 'Active' | 'Inactive';
  permissions?: GuyPermissions;
}

export type CourseKind = 'Course' | 'Session';

export interface CourseOrSessionRow {
  courseId: string;
  title: string;
  kind: CourseKind;
  gradeLevel: string;
  instructor: string;
  schedule: string;
  room: string;
  createdAt: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Late';

export interface AttendanceRow {
  recordId: string;
  date: string;
  studentId: string;
  studentName: string;
  studentLevel: string;
  courseOrSessionId: string;
  courseOrSessionTitle: string;
  kind: CourseKind;
  status: AttendanceStatus;
  takenBy: string;
  note?: string;
}

export interface ServerDatabaseState {
  serverPepper: string;
  studentLevels: StudentLevelRow[];
  students: StudentRow[];
  credentials: CredentialRecord[];
  guys: GuyRow[];
  courses: CourseOrSessionRow[];
  attendance: AttendanceRow[];
}

export interface ClientDatabaseState {
  studentLevels: StudentLevelRow[];
  students: StudentRow[];
  credentials: CredentialPublicRow[];
  guys: GuyRow[];
  courses: CourseOrSessionRow[];
  attendance: AttendanceRow[];
}

export interface AuthenticatedSession {
  username: string;
  fullName: string;
  role: AccountRole;
  accountId: string;
  permissions: GuyPermissions;
}

export type StampStyle = 'circular' | 'rectangular';

export type StampInkColor = 'crimson' | 'navy' | 'gold' | 'black';

export interface TeacherStampConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  badgeText: string;
  style: StampStyle;
  inkColor: StampInkColor;
  customImageDataUrl?: string;
}

export type DashboardTab =
  | 'overview'
  | 'students'
  | 'attendance'
  | 'courses'
  | 'guys'
  | 'sheets';
