import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  PASSWORD_TAKEN_ERROR,
  addCourseOrSessionRecord,
  addStudentLevelRecord,
  addStudentRecord,
  deleteSheetRow,
  detectAccountSuffix,
  importRowsIntoSheet,
  makeUniqueUsername,
  recordAttendanceMark,
  resolveAccountPermissions,
  todayIsoDate,
  updateGuyPermissionsRecord,
  updateSheetRow,
} from './domain.ts';
import { firestoreDb } from './firebase.ts';
import { OperationType, handleFirestoreError } from './firestoreErrors.ts';
import {
  createDefaultSecondaryStamp,
  createDefaultTeacherStamp,
  normalizeTeacherStamp,
  sanitizeStampForFirestore,
} from './stamp.ts';
import type {
  AccountRole,
  AttendanceRow,
  AttendanceStatus,
  AuthenticatedSession,
  ClientDatabaseState,
  CourseKind,
  CourseOrSessionRow,
  CredentialRecord,
  GuyPermissions,
  GuyRow,
  SheetKey,
  StudentLevelRow,
  StudentRow,
  TeacherStampConfig,
} from './types.ts';
import {
  computePasswordFingerprintWeb,
  generateHexSalt,
  hashPasswordWeb,
  verifyPasswordWeb,
} from './webCrypto.ts';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'asser.adam411@gmail.com';

export interface WorkspaceSnapshotData {
  workspaceId: string;
  workspaceSalt: string;
  stamp: TeacherStampConfig;
  secondaryStamp: TeacherStampConfig;
  rawCredentials: (CredentialRecord & { accountId: string })[];
  db: ClientDatabaseState;
}

export function getWorkspaceIdForUser(user: User): string {
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
    return 'main';
  }
  return user.uid;
}

function clamp(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function sanitizeId(raw: string, maxLen = 64): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || `ID_${Date.now()}`).slice(0, maxLen);
}

export async function ensureWorkspaceDocument(user: User): Promise<{
  workspaceId: string;
  salt: string;
}> {
  const workspaceId = getWorkspaceIdForUser(user);
  const wsPath = `workspaces/${workspaceId}`;
  const wsRef = doc(firestoreDb, 'workspaces', workspaceId);
  try {
    const snap = await getDoc(wsRef);
    if (snap.exists()) {
      const data = snap.data() as { salt?: string };
      return {
        workspaceId,
        salt: typeof data.salt === 'string' && data.salt ? data.salt : generateHexSalt(32),
      };
    }

    const salt = generateHexSalt(32);
    await setDoc(wsRef, {
      workspaceId,
      ownerUid: user.uid,
      ownerEmail: clamp(user.email ?? '', 200),
      salt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { workspaceId, salt };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, wsPath);
  }
}

export function subscribeWorkspaceDatabase(
  user: User,
  workspaceId: string,
  workspaceSalt: string,
  onUpdate: (snapshot: WorkspaceSnapshotData) => void,
  onError: (err: Error) => void
): () => void {
  let stamp: TeacherStampConfig = createDefaultTeacherStamp(user.email ?? undefined);
  let secondaryStamp: TeacherStampConfig = createDefaultSecondaryStamp();
  let studentLevels: StudentLevelRow[] = [];
  let students: StudentRow[] = [];
  let rawCredentials: (CredentialRecord & { accountId: string })[] = [];
  let guys: GuyRow[] = [];
  let courses: CourseOrSessionRow[] = [];
  let attendance: AttendanceRow[] = [];

  const loaded = {
    workspace: false,
    studentLevels: false,
    students: false,
    credentials: false,
    guys: false,
    courses: false,
    attendance: false,
  };

  const emitIfReady = () => {
    if (
      !loaded.workspace ||
      !loaded.studentLevels ||
      !loaded.students ||
      !loaded.credentials ||
      !loaded.guys ||
      !loaded.courses ||
      !loaded.attendance
    ) {
      return;
    }

    onUpdate({
      workspaceId,
      workspaceSalt,
      stamp,
      secondaryStamp,
      rawCredentials,
      db: {
        studentLevels,
        students,
        credentials: rawCredentials.map((c) => ({
          username: c.username,
          passwordStatus: 'Protected (PBKDF2)',
          role: c.role,
          createdAt: c.createdAt,
        })),
        guys,
        courses,
        attendance,
      },
    });
  };

  const handleSubError =
    (path: string, op: OperationType = OperationType.LIST) =>
    (err: unknown) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

  const basePath = `workspaces/${workspaceId}`;

  const unsubWorkspace = onSnapshot(
    doc(firestoreDb, 'workspaces', workspaceId),
    (snap) => {
      const data = snap.data() as
        | { ownerEmail?: string; stamp?: unknown; secondaryStamp?: unknown }
        | undefined;
      stamp = normalizeTeacherStamp(
        data?.stamp,
        data?.ownerEmail ?? user.email ?? undefined,
        'primary'
      );
      secondaryStamp = normalizeTeacherStamp(
        data?.secondaryStamp,
        undefined,
        'secondary'
      );
      loaded.workspace = true;
      emitIfReady();
    },
    handleSubError(basePath, OperationType.GET)
  );

  const unsubLevels = onSnapshot(
    query(collection(firestoreDb, basePath, 'studentLevels'), where('ownerUid', '==', user.uid)),
    (snap) => {
      studentLevels = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            levelId: String(data.levelId ?? d.id),
            levelName: String(data.levelName ?? ''),
            code: String(data.code ?? ''),
            leadInstructor: String(data.leadInstructor ?? ''),
            capacity: Number(data.capacity ?? 35),
            createdAt: String(data.displayDate ?? todayIsoDate()),
          };
        })
        .sort((a, b) => a.levelId.localeCompare(b.levelId));
      loaded.studentLevels = true;
      emitIfReady();
    },
    handleSubError(`${basePath}/studentLevels`)
  );

  const unsubStudents = onSnapshot(
    query(collection(firestoreDb, basePath, 'students'), where('ownerUid', '==', user.uid)),
    (snap) => {
      students = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            studentId: String(data.studentId ?? d.id),
            studentName: String(data.studentName ?? ''),
            studentLevel: String(data.studentLevel ?? ''),
            studentEmail: String(data.studentEmail ?? ''),
            studentPhone: String(data.studentPhone ?? ''),
            parentName: String(data.parentName ?? ''),
            parentRelation: String(data.parentRelation ?? 'Guardian'),
            parentPhone: String(data.parentPhone ?? ''),
            parentEmail: String(data.parentEmail ?? ''),
            enrollmentDate: String(data.enrollmentDate ?? todayIsoDate()),
            notes: typeof data.notes === 'string' && data.notes ? data.notes : undefined,
          };
        })
        .sort((a, b) => b.studentId.localeCompare(a.studentId));
      loaded.students = true;
      emitIfReady();
    },
    handleSubError(`${basePath}/students`)
  );

  const unsubCredentials = onSnapshot(
    query(collection(firestoreDb, basePath, 'credentials'), where('ownerUid', '==', user.uid)),
    (snap) => {
      rawCredentials = snap.docs.map((d) => {
        const data = d.data();
        return {
          accountId: String(data.accountId ?? d.id),
          username: String(data.username ?? ''),
          passwordHash: String(data.passwordHash ?? ''),
          passwordFingerprint: String(data.passwordFingerprint ?? ''),
          role: data.role === 'admin' ? ('admin' as const) : ('guy' as const),
          createdAt: String(data.displayDate ?? todayIsoDate()),
        };
      });
      loaded.credentials = true;
      emitIfReady();
    },
    handleSubError(`${basePath}/credentials`)
  );

  const unsubGuys = onSnapshot(
    query(collection(firestoreDb, basePath, 'guys'), where('ownerUid', '==', user.uid)),
    (snap) => {
      guys = snap.docs
        .map((d) => {
          const data = d.data();
          const role = data.role === 'admin' ? ('admin' as const) : ('guy' as const);
          const rawPerms =
            data.permissions && typeof data.permissions === 'object'
              ? (data.permissions as Partial<GuyPermissions>)
              : undefined;
          return {
            accountId: String(data.accountId ?? d.id),
            fullName: String(data.fullName ?? ''),
            username: String(data.username ?? ''),
            role,
            department: String(data.department ?? ''),
            joinedAt: String(data.joinedAt ?? todayIsoDate()),
            status: data.status === 'Inactive' ? ('Inactive' as const) : ('Active' as const),
            permissions: resolveAccountPermissions(role, rawPerms),
          };
        })
        .sort((a, b) => a.accountId.localeCompare(b.accountId));
      loaded.guys = true;
      emitIfReady();
    },
    handleSubError(`${basePath}/guys`)
  );

  const unsubCourses = onSnapshot(
    query(collection(firestoreDb, basePath, 'courses'), where('ownerUid', '==', user.uid)),
    (snap) => {
      courses = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            courseId: String(data.courseId ?? d.id),
            title: String(data.title ?? ''),
            kind: data.kind === 'Session' ? ('Session' as const) : ('Course' as const),
            gradeLevel: String(data.gradeLevel ?? 'All Grades'),
            instructor: String(data.instructor ?? ''),
            schedule: String(data.schedule ?? 'TBA'),
            room: String(data.room ?? 'Main Campus'),
            createdAt: String(data.displayDate ?? todayIsoDate()),
          };
        })
        .sort((a, b) => b.courseId.localeCompare(a.courseId));
      loaded.courses = true;
      emitIfReady();
    },
    handleSubError(`${basePath}/courses`)
  );

  const unsubAttendance = onSnapshot(
    query(collection(firestoreDb, basePath, 'attendance'), where('ownerUid', '==', user.uid)),
    (snap) => {
      attendance = snap.docs
        .map((d) => {
          const data = d.data();
          const status: AttendanceStatus =
            data.status === 'Present' || data.status === 'Late' ? data.status : 'Absent';
          return {
            recordId: String(data.recordId ?? d.id),
            date: String(data.date ?? todayIsoDate()),
            studentId: String(data.studentId ?? ''),
            studentName: String(data.studentName ?? ''),
            studentLevel: String(data.studentLevel ?? ''),
            courseOrSessionId: String(data.courseOrSessionId ?? ''),
            courseOrSessionTitle: String(data.courseOrSessionTitle ?? ''),
            kind: data.kind === 'Session' ? ('Session' as const) : ('Course' as const),
            status,
            takenBy: String(data.takenBy ?? ''),
            note: typeof data.note === 'string' && data.note ? data.note : undefined,
          };
        })
        .sort((a, b) => b.recordId.localeCompare(a.recordId));
      loaded.attendance = true;
      emitIfReady();
    },
    handleSubError(`${basePath}/attendance`)
  );

  return () => {
    unsubWorkspace();
    unsubLevels();
    unsubStudents();
    unsubCredentials();
    unsubGuys();
    unsubCourses();
    unsubAttendance();
  };
}

export async function updateWorkspaceStampsFirestore(
  snapshot: WorkspaceSnapshotData,
  nextPrimaryStamp: TeacherStampConfig,
  nextSecondaryStamp: TeacherStampConfig
): Promise<void> {
  const wsPath = `workspaces/${snapshot.workspaceId}`;
  const sanitizedPrimary = sanitizeStampForFirestore(nextPrimaryStamp, 'primary');
  const sanitizedSecondary = sanitizeStampForFirestore(nextSecondaryStamp, 'secondary');
  try {
    await updateDoc(doc(firestoreDb, 'workspaces', snapshot.workspaceId), {
      stamp: sanitizedPrimary,
      secondaryStamp: sanitizedSecondary,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, wsPath);
  }
}

export function projectDbForRole(
  db: ClientDatabaseState,
  role: AccountRole
): ClientDatabaseState {
  if (role === 'guy') {
    return {
      studentLevels: db.studentLevels,
      students: db.students,
      credentials: [],
      guys: [],
      courses: db.courses,
      attendance: db.attendance,
    };
  }
  return db;
}

export async function registerWorkspaceAccountFirestore(
  user: User,
  snapshot: WorkspaceSnapshotData,
  input: {
    name: string;
    role: AccountRole;
    password: string;
    department?: string;
    permissions?: Partial<GuyPermissions>;
  }
): Promise<AuthenticatedSession> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error('Please enter your name.');
  }
  if (input.role !== 'admin' && input.role !== 'guy') {
    throw new Error('Please choose either Admin or Guy.');
  }

  const username = makeUniqueUsername(snapshot.db, trimmedName, input.role);
  if (!username) {
    throw new Error('Please enter a valid name using letters or numbers.');
  }
  if (!input.password || input.password.length < 4) {
    throw new Error('Please create a password of at least 4 characters.');
  }

  const fingerprint = await computePasswordFingerprintWeb(
    input.password,
    snapshot.workspaceSalt
  );

  for (const existingCred of snapshot.rawCredentials) {
    if (
      existingCred.passwordFingerprint === fingerprint ||
      (await verifyPasswordWeb(input.password, existingCred.passwordHash))
    ) {
      throw new Error(PASSWORD_TAKEN_ERROR);
    }
  }

  const passwordHash = await hashPasswordWeb(input.password);
  let nextAccNum = snapshot.db.guys.length + 1;
  const existingIds = new Set(snapshot.db.guys.map((g) => g.accountId));
  while (existingIds.has(`ACC-${String(nextAccNum).padStart(3, '0')}`)) {
    nextAccNum += 1;
  }
  const accountId = `ACC-${String(nextAccNum).padStart(3, '0')}`;
  const createdDate = todayIsoDate();
  const cleanFullName = clamp(trimmedName.replace(/\.(admin|guy)$/i, ''), 120);
  const department = clamp(
    input.department?.trim() ||
      (input.role === 'admin' ? 'Administration' : 'Student Operations'),
    100
  );
  const permissions = resolveAccountPermissions(input.role, input.permissions);

  const basePath = `workspaces/${snapshot.workspaceId}`;
  const batch = writeBatch(firestoreDb);

  batch.set(doc(firestoreDb, basePath, 'credentials', accountId), {
    accountId,
    username: clamp(username, 80),
    passwordHash,
    passwordFingerprint: fingerprint,
    role: input.role,
    displayDate: createdDate,
    ownerUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(firestoreDb, basePath, 'guys', accountId), {
    accountId,
    fullName: cleanFullName,
    username: clamp(username, 80),
    role: input.role,
    department,
    joinedAt: createdDate,
    status: 'Active',
    permissions,
    ownerUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${basePath}/credentials/${accountId}`);
  }

  return {
    username,
    fullName: cleanFullName,
    role: input.role,
    accountId,
    permissions,
  };
}

export async function loginWorkspaceAccountFirestore(
  snapshot: WorkspaceSnapshotData,
  input: { username: string; password: string }
): Promise<AuthenticatedSession> {
  const uname = input.username.trim().toLowerCase();
  if (!uname || !input.password) {
    throw new Error('Enter both username and password.');
  }

  const cred = snapshot.rawCredentials.find(
    (c) => c.username.toLowerCase() === uname
  );
  if (!cred || !(await verifyPasswordWeb(input.password, cred.passwordHash))) {
    throw new Error('Invalid username or password.');
  }

  const guyEntry = snapshot.db.guys.find(
    (g) => g.username.toLowerCase() === cred.username.toLowerCase()
  );
  if (guyEntry && guyEntry.status !== 'Active') {
    throw new Error('This account has been deactivated. Contact an administrator.');
  }

  const suffixRole = detectAccountSuffix(cred.username) ?? cred.role;
  return {
    username: cred.username,
    fullName: guyEntry?.fullName ?? cred.username,
    role: suffixRole,
    accountId: guyEntry?.accountId ?? cred.accountId,
    permissions: resolveAccountPermissions(suffixRole, guyEntry?.permissions),
  };
}

function writeLevelToBatch(
  batch: ReturnType<typeof writeBatch>,
  workspaceId: string,
  ownerUid: string,
  level: StudentLevelRow
) {
  const levelId = sanitizeId(level.levelId, 64);
  batch.set(doc(firestoreDb, 'workspaces', workspaceId, 'studentLevels', levelId), {
    levelId,
    levelName: clamp(level.levelName, 80),
    code: clamp(level.code, 40),
    leadInstructor: clamp(level.leadInstructor, 100),
    capacity: Math.max(1, Math.min(2000, Number(level.capacity) || 35)),
    displayDate: level.createdAt,
    ownerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function addStudentFirestore(
  user: User,
  snapshot: WorkspaceSnapshotData,
  input: {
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
  }
): Promise<void> {
  const normalizedInput = {
    ...input,
    studentId: sanitizeId(input.studentId.toUpperCase(), 64),
  };
  const res = addStudentRecord(snapshot.db, normalizedInput);
  if (!res.ok || !res.db || !res.student) {
    throw new Error(res.error ?? 'Could not add student.');
  }

  const batch = writeBatch(firestoreDb);
  const prevLevelIds = new Set(snapshot.db.studentLevels.map((l) => l.levelId));
  for (const lvl of res.db.studentLevels) {
    if (!prevLevelIds.has(lvl.levelId)) {
      writeLevelToBatch(batch, snapshot.workspaceId, user.uid, lvl);
    }
  }

  const s = res.student;
  const studentPayload: Record<string, unknown> = {
    studentId: s.studentId,
    studentName: clamp(s.studentName, 120),
    studentLevel: clamp(s.studentLevel, 80),
    studentEmail: clamp(s.studentEmail, 200),
    studentPhone: clamp(s.studentPhone, 40),
    parentName: clamp(s.parentName, 120),
    parentRelation: clamp(s.parentRelation, 60),
    parentPhone: clamp(s.parentPhone, 40),
    parentEmail: clamp(s.parentEmail, 200),
    enrollmentDate: s.enrollmentDate,
    ownerUid: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (s.notes) {
    studentPayload.notes = clamp(s.notes, 500);
  }

  const stuPath = `workspaces/${snapshot.workspaceId}/students/${s.studentId}`;
  batch.set(
    doc(firestoreDb, 'workspaces', snapshot.workspaceId, 'students', s.studentId),
    studentPayload
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, stuPath);
  }
}

export async function addCourseOrSessionFirestore(
  user: User,
  snapshot: WorkspaceSnapshotData,
  input: {
    title: string;
    kind: CourseKind;
    gradeLevel: string;
    instructor: string;
    schedule: string;
    room: string;
  }
): Promise<void> {
  const res = addCourseOrSessionRecord(snapshot.db, input);
  if (!res.ok || !res.db || !res.item) {
    throw new Error(res.error ?? 'Could not add course or session.');
  }

  const batch = writeBatch(firestoreDb);
  const prevLevelIds = new Set(snapshot.db.studentLevels.map((l) => l.levelId));
  for (const lvl of res.db.studentLevels) {
    if (!prevLevelIds.has(lvl.levelId)) {
      writeLevelToBatch(batch, snapshot.workspaceId, user.uid, lvl);
    }
  }

  const item = res.item;
  const coursePath = `workspaces/${snapshot.workspaceId}/courses/${item.courseId}`;
  batch.set(
    doc(firestoreDb, 'workspaces', snapshot.workspaceId, 'courses', item.courseId),
    {
      courseId: item.courseId,
      title: clamp(item.title, 120),
      kind: item.kind,
      gradeLevel: clamp(item.gradeLevel, 80),
      instructor: clamp(item.instructor, 120),
      schedule: clamp(item.schedule, 120),
      room: clamp(item.room, 80),
      displayDate: item.createdAt,
      ownerUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, coursePath);
  }
}

export async function addStudentLevelFirestore(
  user: User,
  snapshot: WorkspaceSnapshotData,
  input: {
    levelName: string;
    code: string;
    leadInstructor: string;
    capacity: number;
  }
): Promise<void> {
  const res = addStudentLevelRecord(snapshot.db, input);
  if (!res.ok || !res.level) {
    throw new Error(res.error ?? 'Could not add student level.');
  }
  const lvl = res.level;
  const lvlPath = `workspaces/${snapshot.workspaceId}/studentLevels/${lvl.levelId}`;
  try {
    await setDoc(
      doc(firestoreDb, 'workspaces', snapshot.workspaceId, 'studentLevels', lvl.levelId),
      {
        levelId: lvl.levelId,
        levelName: clamp(lvl.levelName, 80),
        code: clamp(lvl.code, 40),
        leadInstructor: clamp(lvl.leadInstructor, 100),
        capacity: Math.max(1, Math.min(2000, Number(lvl.capacity) || 35)),
        displayDate: lvl.createdAt,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, lvlPath);
  }
}

export async function recordAttendanceFirestore(
  user: User,
  snapshot: WorkspaceSnapshotData,
  input: {
    date: string;
    studentId: string;
    courseOrSessionId: string;
    status: AttendanceStatus;
    takenBy: string;
    note?: string;
  }
): Promise<void> {
  const res = recordAttendanceMark(snapshot.db, input);
  if (!res.ok || !res.record) {
    throw new Error(res.error ?? 'Could not record attendance.');
  }
  const rec = res.record;
  const isExisting = snapshot.db.attendance.some((a) => a.recordId === rec.recordId);
  const attPath = `workspaces/${snapshot.workspaceId}/attendance/${rec.recordId}`;
  const attRef = doc(
    firestoreDb,
    'workspaces',
    snapshot.workspaceId,
    'attendance',
    rec.recordId
  );

  try {
    if (isExisting) {
      await updateDoc(attRef, {
        date: rec.date,
        status: rec.status,
        takenBy: clamp(rec.takenBy, 80),
        note: clamp(rec.note ?? '', 300),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(attRef, {
        recordId: rec.recordId,
        date: rec.date,
        studentId: rec.studentId,
        studentName: clamp(rec.studentName, 120),
        studentLevel: clamp(rec.studentLevel, 80),
        courseOrSessionId: rec.courseOrSessionId,
        courseOrSessionTitle: clamp(rec.courseOrSessionTitle, 120),
        kind: rec.kind,
        status: rec.status,
        takenBy: clamp(rec.takenBy, 80),
        note: clamp(rec.note ?? '', 300),
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(
      err,
      isExisting ? OperationType.UPDATE : OperationType.CREATE,
      attPath
    );
  }
}

export async function toggleGuyStatusFirestore(
  snapshot: WorkspaceSnapshotData,
  accountId: string,
  currentUsername: string
): Promise<void> {
  const target = snapshot.db.guys.find((g) => g.accountId === accountId);
  if (!target) {
    throw new Error('Account not found.');
  }
  if (target.username.toLowerCase() === currentUsername.toLowerCase()) {
    throw new Error('You cannot deactivate your own active account.');
  }

  const nextStatus = target.status === 'Active' ? 'Inactive' : 'Active';
  const guyPath = `workspaces/${snapshot.workspaceId}/guys/${accountId}`;
  try {
    await updateDoc(
      doc(firestoreDb, 'workspaces', snapshot.workspaceId, 'guys', accountId),
      {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, guyPath);
  }
}

export async function updateGuyPermissionsFirestore(
  snapshot: WorkspaceSnapshotData,
  accountId: string,
  permissions: Partial<GuyPermissions>
): Promise<void> {
  const res = updateGuyPermissionsRecord(snapshot.db, accountId, permissions);
  if (!res.ok || !res.permissions) {
    throw new Error(res.error ?? 'Unable to update permissions.');
  }

  const guyPath = `workspaces/${snapshot.workspaceId}/guys/${accountId}`;
  try {
    await updateDoc(
      doc(firestoreDb, 'workspaces', snapshot.workspaceId, 'guys', accountId),
      {
        permissions: res.permissions,
        updatedAt: serverTimestamp(),
      }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, guyPath);
  }
}

export async function updateSheetRowFirestore(
  user: User,
  snapshot: WorkspaceSnapshotData,
  sheet: SheetKey,
  rowKey: string,
  updates: Record<string, string | number>
): Promise<void> {
  const res = updateSheetRow(snapshot.db, sheet, rowKey, updates);
  if (!res.ok || !res.db) {
    throw new Error(res.error ?? 'Unable to update row.');
  }

  const batch = writeBatch(firestoreDb);
  const prevLevelIds = new Set(snapshot.db.studentLevels.map((l) => l.levelId));
  for (const lvl of res.db.studentLevels) {
    if (!prevLevelIds.has(lvl.levelId)) {
      writeLevelToBatch(batch, snapshot.workspaceId, user.uid, lvl);
    }
  }

  const basePath = `workspaces/${snapshot.workspaceId}`;
  let targetPath = basePath;

  if (sheet === 'student level') {
    const updated = res.db.studentLevels.find((r) => r.levelId === rowKey)!;
    targetPath = `${basePath}/studentLevels/${rowKey}`;
    batch.update(doc(firestoreDb, basePath, 'studentLevels', rowKey), {
      levelName: clamp(updated.levelName, 80),
      code: clamp(updated.code, 40),
      leadInstructor: clamp(updated.leadInstructor, 100),
      capacity: Math.max(1, Math.min(2000, Number(updated.capacity) || 35)),
      updatedAt: serverTimestamp(),
    });
  } else if (sheet === 'students') {
    const updated = res.db.students.find((r) => r.studentId === rowKey)!;
    targetPath = `${basePath}/students/${rowKey}`;
    batch.update(doc(firestoreDb, basePath, 'students', rowKey), {
      studentName: clamp(updated.studentName, 120),
      studentLevel: clamp(updated.studentLevel, 80),
      studentEmail: clamp(updated.studentEmail, 200),
      studentPhone: clamp(updated.studentPhone, 40),
      parentName: clamp(updated.parentName, 120),
      parentRelation: clamp(updated.parentRelation, 60),
      parentPhone: clamp(updated.parentPhone, 40),
      parentEmail: clamp(updated.parentEmail, 200),
      updatedAt: serverTimestamp(),
    });
  } else if (sheet === 'guys') {
    const updated = res.db.guys.find((r) => r.accountId === rowKey)!;
    targetPath = `${basePath}/guys/${rowKey}`;
    batch.update(doc(firestoreDb, basePath, 'guys', rowKey), {
      fullName: clamp(updated.fullName, 120),
      department: clamp(updated.department, 100),
      status: updated.status,
      updatedAt: serverTimestamp(),
    });
  } else if (sheet === 'courses') {
    const updated = res.db.courses.find((r) => r.courseId === rowKey)!;
    targetPath = `${basePath}/courses/${rowKey}`;
    batch.update(doc(firestoreDb, basePath, 'courses', rowKey), {
      title: clamp(updated.title, 120),
      kind: updated.kind,
      gradeLevel: clamp(updated.gradeLevel, 80),
      instructor: clamp(updated.instructor, 120),
      schedule: clamp(updated.schedule, 120),
      room: clamp(updated.room, 80),
      updatedAt: serverTimestamp(),
    });
  } else if (sheet === 'attendance') {
    const updated = res.db.attendance.find((r) => r.recordId === rowKey)!;
    targetPath = `${basePath}/attendance/${rowKey}`;
    batch.update(doc(firestoreDb, basePath, 'attendance', rowKey), {
      status: updated.status,
      note: clamp(updated.note ?? '', 300),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, targetPath);
  }
}

export async function deleteSheetRowFirestore(
  snapshot: WorkspaceSnapshotData,
  sheet: SheetKey,
  rowKey: string,
  currentUsername: string
): Promise<void> {
  const res = deleteSheetRow(snapshot.db, sheet, rowKey, currentUsername);
  if (!res.ok) {
    throw new Error(res.error ?? 'Unable to delete row.');
  }

  const basePath = `workspaces/${snapshot.workspaceId}`;
  try {
    if (sheet === 'student level') {
      await deleteDoc(doc(firestoreDb, basePath, 'studentLevels', rowKey));
    } else if (sheet === 'students') {
      await deleteDoc(doc(firestoreDb, basePath, 'students', rowKey));
    } else if (sheet === 'courses') {
      await deleteDoc(doc(firestoreDb, basePath, 'courses', rowKey));
    } else if (sheet === 'attendance') {
      await deleteDoc(doc(firestoreDb, basePath, 'attendance', rowKey));
    } else if (sheet === 'guys') {
      const batch = writeBatch(firestoreDb);
      batch.delete(doc(firestoreDb, basePath, 'guys', rowKey));
      batch.delete(doc(firestoreDb, basePath, 'credentials', rowKey));
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${basePath}/${sheet}/${rowKey}`);
  }
}

export async function importSheetRowsFirestore(
  user: User,
  snapshot: WorkspaceSnapshotData,
  sheet: SheetKey,
  rawRows: Record<string, unknown>[]
): Promise<{ added: number; skipped: number }> {
  const res = importRowsIntoSheet(snapshot.db, sheet, rawRows);
  if (!res.ok || !res.db) {
    throw new Error(res.error ?? 'Import failed.');
  }

  const basePath = `workspaces/${snapshot.workspaceId}`;
  const prevLevelIds = new Set(snapshot.db.studentLevels.map((l) => l.levelId));
  const prevStudentIds = new Set(snapshot.db.students.map((s) => s.studentId));
  const prevCourseIds = new Set(snapshot.db.courses.map((c) => c.courseId));

  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

  for (const lvl of res.db.studentLevels) {
    if (!prevLevelIds.has(lvl.levelId)) {
      ops.push((b) => writeLevelToBatch(b, snapshot.workspaceId, user.uid, lvl));
    }
  }

  for (const stu of res.db.students) {
    if (!prevStudentIds.has(stu.studentId)) {
      const sid = sanitizeId(stu.studentId, 64);
      ops.push((b) =>
        b.set(doc(firestoreDb, basePath, 'students', sid), {
          studentId: sid,
          studentName: clamp(stu.studentName, 120),
          studentLevel: clamp(stu.studentLevel, 80),
          studentEmail: clamp(stu.studentEmail, 200),
          studentPhone: clamp(stu.studentPhone, 40),
          parentName: clamp(stu.parentName, 120),
          parentRelation: clamp(stu.parentRelation, 60),
          parentPhone: clamp(stu.parentPhone, 40),
          parentEmail: clamp(stu.parentEmail, 200),
          enrollmentDate: stu.enrollmentDate,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  for (const crs of res.db.courses) {
    if (!prevCourseIds.has(crs.courseId)) {
      const cid = sanitizeId(crs.courseId, 64);
      ops.push((b) =>
        b.set(doc(firestoreDb, basePath, 'courses', cid), {
          courseId: cid,
          title: clamp(crs.title, 120),
          kind: crs.kind,
          gradeLevel: clamp(crs.gradeLevel, 80),
          instructor: clamp(crs.instructor, 120),
          schedule: clamp(crs.schedule, 120),
          room: clamp(crs.room, 80),
          displayDate: crs.createdAt,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(firestoreDb);
      for (const op of ops.slice(i, i + 400)) {
        op(batch);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${basePath}/${sheet}`);
  }

  return { added: res.added, skipped: res.skipped };
}

export async function clearWorkspaceDatabaseFirestore(
  snapshot: WorkspaceSnapshotData,
  mode: 'operational' | 'all'
): Promise<{ wiped: boolean }> {
  const basePath = `workspaces/${snapshot.workspaceId}`;
  const refsToDelete = [
    ...snapshot.db.studentLevels.map((l) =>
      doc(firestoreDb, basePath, 'studentLevels', l.levelId)
    ),
    ...snapshot.db.students.map((s) =>
      doc(firestoreDb, basePath, 'students', s.studentId)
    ),
    ...snapshot.db.courses.map((c) =>
      doc(firestoreDb, basePath, 'courses', c.courseId)
    ),
    ...snapshot.db.attendance.map((a) =>
      doc(firestoreDb, basePath, 'attendance', a.recordId)
    ),
  ];

  if (mode === 'all') {
    for (const g of snapshot.db.guys) {
      refsToDelete.push(doc(firestoreDb, basePath, 'guys', g.accountId));
    }
    for (const c of snapshot.rawCredentials) {
      refsToDelete.push(doc(firestoreDb, basePath, 'credentials', c.accountId));
    }
  }

  try {
    for (let i = 0; i < refsToDelete.length; i += 400) {
      const batch = writeBatch(firestoreDb);
      for (const ref of refsToDelete.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, basePath);
  }

  return { wiped: mode === 'all' };
}
