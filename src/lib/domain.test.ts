import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyClientDatabase } from './seed.ts';
import {
  DEFAULT_GUY_PERMISSIONS,
  FULL_ADMIN_PERMISSIONS,
  addCourseOrSessionRecord,
  addStudentLevelRecord,
  addStudentRecord,
  canAccessTab,
  countEnabledPermissions,
  deleteSheetRow,
  detectAccountSuffix,
  formatAccountUsername,
  formatPermissionsSummary,
  getDefaultTabForSession,
  getSheetRows,
  importRowsIntoSheet,
  makeUniqueUsername,
  recordAttendanceMark,
  resolveAccountPermissions,
  sanitizeSpreadsheetCell,
  updateGuyPermissionsRecord,
  updateSheetRow,
} from './domain.ts';
import { projectDbForRole } from './firestoreStore.ts';
import {
  computePasswordFingerprintWeb,
  generateHexSalt,
  hashPasswordWeb,
  verifyPasswordWeb,
} from './webCrypto.ts';

test('database starts completely empty with zero rows across all sheets', () => {
  const empty = createEmptyClientDatabase();
  assert.equal(empty.studentLevels.length, 0);
  assert.equal(empty.students.length, 0);
  assert.equal(empty.credentials.length, 0);
  assert.equal(empty.guys.length, 0);
  assert.equal(empty.courses.length, 0);
  assert.equal(empty.attendance.length, 0);
});

test('formatAccountUsername and makeUniqueUsername handle .guy/.admin suffixes cleanly', () => {
  assert.equal(formatAccountUsername('Omar', 'guy'), 'omar.guy');
  assert.equal(formatAccountUsername('Sara Ali', 'admin'), 'sara_ali.admin');
  assert.equal(formatAccountUsername('omar.guy', 'guy'), 'omar.guy');
  assert.equal(detectAccountSuffix('sara_ali.admin'), 'admin');
  assert.equal(detectAccountSuffix('omar.guy'), 'guy');

  const empty = createEmptyClientDatabase();
  assert.equal(makeUniqueUsername(empty, 'Asser', 'admin'), 'asser.admin');
});

test('WebCrypto PBKDF2 hashing, HMAC uniqueness fingerprint, and RBAC projection work cleanly', async () => {
  const workspaceSalt = generateHexSalt(32);
  const hash1 = await hashPasswordWeb('StrongAdmin#2026');
  assert.ok(hash1.startsWith('pbkdf2$'));
  assert.equal(await verifyPasswordWeb('StrongAdmin#2026', hash1), true);
  assert.equal(await verifyPasswordWeb('WrongPass', hash1), false);

  const fp1 = await computePasswordFingerprintWeb('StrongAdmin#2026', workspaceSalt);
  const fp2 = await computePasswordFingerprintWeb('StrongAdmin#2026', workspaceSalt);
  const fpOther = await computePasswordFingerprintWeb('OmarGuy#2026', workspaceSalt);
  assert.equal(fp1, fp2);
  assert.notEqual(fp1, fpOther);

  const fullDb = createEmptyClientDatabase();
  fullDb.credentials.push({
    username: 'asser.admin',
    passwordStatus: 'Protected (PBKDF2)',
    role: 'admin',
    createdAt: '2026-12-02',
  });
  fullDb.guys.push({
    accountId: 'ACC-001',
    fullName: 'Asser',
    username: 'asser.admin',
    role: 'admin',
    department: 'Administration',
    joinedAt: '2026-12-02',
    status: 'Active',
  });

  const guyProjected = projectDbForRole(fullDb, 'guy');
  assert.equal(guyProjected.credentials.length, 0);
  assert.equal(guyProjected.guys.length, 0);
  assert.equal(projectDbForRole(fullDb, 'admin').guys.length, 1);
});

test('addStudentRecord and addCourseOrSessionRecord auto-register new student levels on empty DB', () => {
  const db0 = createEmptyClientDatabase();
  const stuRes = addStudentRecord(db0, {
    studentId: 'STU-1001',
    studentName: 'Lina Youssef',
    studentLevel: 'Grade 10',
    studentEmail: 'lina@edu.org',
    studentPhone: '0100111222',
    parentName: 'Heba Youssef',
    parentRelation: 'Mother',
    parentPhone: '0100333444',
    parentEmail: 'heba@mail.com',
  });
  assert.equal(stuRes.ok, true);
  assert.equal(stuRes.db?.studentLevels.length, 1);
  assert.equal(stuRes.db?.studentLevels[0].levelName, 'Grade 10');

  const sesRes = addCourseOrSessionRecord(stuRes.db!, {
    title: 'Algebra Revision',
    kind: 'Session',
    gradeLevel: 'Grade 11',
    instructor: 'Dr. Hany',
    schedule: 'Mon 10:00 AM',
    room: 'Room 12',
  });
  assert.equal(sesRes.ok, true);
  assert.equal(sesRes.db?.studentLevels.length, 2);

  const attRes = recordAttendanceMark(sesRes.db!, {
    date: '2026-12-02',
    studentId: 'STU-1001',
    courseOrSessionId: sesRes.item!.courseId,
    status: 'Absent',
    takenBy: 'asser.admin',
  });
  assert.equal(attRes.ok, true);
  assert.equal(attRes.db?.attendance[0].status, 'Absent');
});

test('updateSheetRow, deleteSheetRow, importRowsIntoSheet, and formula sanitization work accurately', () => {
  let db = createEmptyClientDatabase();
  db = addStudentLevelRecord(db, {
    levelName: 'Grade 9',
    code: 'G9',
    leadInstructor: 'Ms. Nadia',
    capacity: 30,
  }).db!;

  const editRes = updateSheetRow(db, 'student level', 'LVL-01', {
    leadInstructor: 'Dr. Nadia Mansour',
    capacity: 42,
  });
  assert.equal(editRes.ok, true);
  assert.equal(editRes.db?.studentLevels[0].capacity, 42);
  assert.equal(editRes.db?.studentLevels[0].leadInstructor, 'Dr. Nadia Mansour');

  const impRes = importRowsIntoSheet(editRes.db!, 'students', [
    {
      studentId: 'STU-2001',
      studentName: 'Mariam Samir',
      studentLevel: 'Grade 9',
      parentName: 'Samir Nabil',
      parentPhone: '010999888',
    },
  ]);
  assert.equal(impRes.ok, true);
  assert.equal(impRes.added, 1);
  assert.equal(getSheetRows(impRes.db!, 'students').rows.length, 1);

  const delRes = deleteSheetRow(impRes.db!, 'students', 'STU-2001', 'asser.admin');
  assert.equal(delRes.ok, true);
  assert.equal(delRes.db?.students.length, 0);

  assert.equal(sanitizeSpreadsheetCell('=CMD()'), "'=CMD()");
  assert.equal(sanitizeSpreadsheetCell('Normal Text'), 'Normal Text');
});

test('GuyPermissions resolve cleanly, gate tabs accurately, and update guy records without exposing admin board', () => {
  const stdGuy = resolveAccountPermissions('guy');
  assert.deepEqual(stdGuy, DEFAULT_GUY_PERMISSIONS);
  assert.equal(countEnabledPermissions(stdGuy), 0);
  assert.equal(canAccessTab('guy', stdGuy, 'students'), true);
  assert.equal(canAccessTab('guy', stdGuy, 'attendance'), true);
  assert.equal(canAccessTab('guy', stdGuy, 'overview'), false);
  assert.equal(canAccessTab('guy', stdGuy, 'courses'), false);
  assert.equal(canAccessTab('guy', stdGuy, 'sheets'), false);
  assert.equal(canAccessTab('guy', stdGuy, 'guys'), false);
  assert.equal(getDefaultTabForSession('guy', stdGuy), 'students');

  const adminPerms = resolveAccountPermissions('admin', DEFAULT_GUY_PERMISSIONS);
  assert.deepEqual(adminPerms, FULL_ADMIN_PERMISSIONS);
  assert.equal(canAccessTab('admin', adminPerms, 'guys'), true);
  assert.equal(getDefaultTabForSession('admin', adminPerms), 'overview');

  const db = createEmptyClientDatabase();
  db.guys.push(
    {
      accountId: 'ACC-001',
      fullName: 'Asser',
      username: 'asser.admin',
      role: 'admin',
      department: 'Administration',
      joinedAt: '2026-12-03',
      status: 'Active',
      permissions: FULL_ADMIN_PERMISSIONS,
    },
    {
      accountId: 'ACC-002',
      fullName: 'Omar',
      username: 'omar.guy',
      role: 'guy',
      department: 'Deutsch A1',
      joinedAt: '2026-12-03',
      status: 'Active',
      permissions: DEFAULT_GUY_PERMISSIONS,
    }
  );

  // Admin accounts cannot be downgraded via guy permissions board
  const adminUpdate = updateGuyPermissionsRecord(db, 'ACC-001', { viewOverview: false });
  assert.equal(adminUpdate.ok, false);

  // Grant extra permissions to Omar (.guy)
  const guyUpdate = updateGuyPermissionsRecord(db, 'ACC-002', {
    viewOverview: true,
    manageCourses: true,
    exportExcel: true,
  });
  assert.equal(guyUpdate.ok, true);
  assert.equal(countEnabledPermissions(guyUpdate.permissions!), 3);
  assert.equal(canAccessTab('guy', guyUpdate.permissions!, 'overview'), true);
  assert.equal(canAccessTab('guy', guyUpdate.permissions!, 'courses'), true);
  assert.equal(canAccessTab('guy', guyUpdate.permissions!, 'sheets'), false);
  assert.equal(canAccessTab('guy', guyUpdate.permissions!, 'guys'), false);
  assert.equal(getDefaultTabForSession('guy', guyUpdate.permissions!), 'overview');

  const guysSheet = getSheetRows(guyUpdate.db!, 'guys');
  assert.equal(guysSheet.rows[0].permissions, 'Full (Admin)');
  assert.match(String(guysSheet.rows[1].permissions), /^3\/5/);
  assert.equal(formatPermissionsSummary('guy', DEFAULT_GUY_PERMISSIONS), 'Standard (Students & Attendance)');
});
