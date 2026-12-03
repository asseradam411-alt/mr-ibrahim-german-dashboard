import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { Menu, Stamp } from 'lucide-react';
import { AuthGate } from './components/AuthGate.tsx';
import { AttendanceView } from './components/AttendanceView.tsx';
import { CoursesView } from './components/CoursesView.tsx';
import { ExcelSheetsView } from './components/ExcelSheetsView.tsx';
import { GuysView } from './components/GuysView.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { StampSettingsModal } from './components/StampSettingsModal.tsx';
import { StudentsView } from './components/StudentsView.tsx';
import {
  canAccessTab,
  getDefaultTabForSession,
  resolveAccountPermissions,
} from './lib/domain.ts';
import { exportFullDatabaseWorkbook } from './lib/excel.ts';
import {
  auth,
  googleAuthProvider,
  testFirestoreConnection,
} from './lib/firebase.ts';
import {
  addCourseOrSessionFirestore,
  addStudentFirestore,
  addStudentLevelFirestore,
  clearWorkspaceDatabaseFirestore,
  deleteSheetRowFirestore,
  ensureWorkspaceDocument,
  importSheetRowsFirestore,
  loginWorkspaceAccountFirestore,
  projectDbForRole,
  recordAttendanceFirestore,
  registerWorkspaceAccountFirestore,
  subscribeWorkspaceDatabase,
  toggleGuyStatusFirestore,
  updateGuyPermissionsFirestore,
  updateSheetRowFirestore,
  updateWorkspaceStampsFirestore,
  type WorkspaceSnapshotData,
} from './lib/firestoreStore.ts';
import type {
  AccountRole,
  AttendanceStatus,
  AuthenticatedSession,
  CourseKind,
  DashboardTab,
  SheetKey,
} from './lib/types.ts';

const TAB_TITLES: Record<DashboardTab, { title: string; subtitle: string }> = {
  overview: {
    title: 'Admin Overview',
    subtitle: 'German class summary across students, QR attendance, courses, and Excel sheets.',
  },
  students: {
    title: 'Students & Parents',
    subtitle: 'Register students with ID, CEFR level, QR pass, and parent contact records.',
  },
  attendance: {
    title: 'Take Attendance',
    subtitle: 'Mark Present, Absent, or Late manually or by scanning student QR codes.',
  },
  courses: {
    title: 'Courses & Sessions',
    subtitle: 'Create German courses or level-scoped sessions for attendance tracking.',
  },
  guys: {
    title: 'Guys & Permissions',
    subtitle: 'Manage .guy and .admin accounts and grant extra permissions via the Permissions Board.',
  },
  sheets: {
    title: 'Excel Sheets Database',
    subtitle: 'Edit rows inline across workbook sheets, import files, and export .xlsx or .csv.',
  },
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [googleAuthError, setGoogleAuthError] = useState('');
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspace, setWorkspace] = useState<WorkspaceSnapshotData | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [session, setSession] = useState<AuthenticatedSession | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [activeSheet, setActiveSheet] = useState<SheetKey>('student level');
  const [attendanceCourseId, setAttendanceCourseId] = useState<string | undefined>(
    undefined
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [stampModalOpen, setStampModalOpen] = useState(false);

  if (fatalError) {
    throw fatalError;
  }

  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setWorkspace(null);
        setSession(null);
        setWorkspaceLoading(false);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    let active = true;
    let unsubDb: (() => void) | undefined;
    setWorkspaceLoading(true);

    ensureWorkspaceDocument(firebaseUser)
      .then(({ workspaceId, salt }) => {
        if (!active) return;
        unsubDb = subscribeWorkspaceDatabase(
          firebaseUser,
          workspaceId,
          salt,
          (snapshot) => {
            if (!active) return;
            setWorkspace(snapshot);
            setWorkspaceLoading(false);
          },
          (err) => {
            if (!active) return;
            setFatalError(err);
          }
        );
      })
      .catch((err) => {
        if (!active) return;
        setFatalError(err instanceof Error ? err : new Error(String(err)));
      });

    return () => {
      active = false;
      if (unsubDb) unsubDb();
    };
  }, [firebaseUser]);

  const handleGoogleSignIn = async () => {
    setGoogleAuthError('');
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setGoogleAuthError(
        err instanceof Error ? err.message : 'Google sign-in could not be completed.'
      );
    }
  };

  const handleGoogleSignOut = async () => {
    setSession(null);
    setWorkspace(null);
    setMobileMenuOpen(false);
    await signOut(auth);
  };

  const handleCreateAccount = async (input: {
    name: string;
    role: AccountRole;
    password: string;
    department?: string;
  }) => {
    if (!firebaseUser || !workspace) {
      throw new Error('Cloud workspace is not connected yet.');
    }
    const createdSession = await registerWorkspaceAccountFirestore(
      firebaseUser,
      workspace,
      input
    );
    setSession(createdSession);
    setActiveTab(
      getDefaultTabForSession(createdSession.role, createdSession.permissions)
    );
  };

  const handleSignInAccount = async (input: {
    username: string;
    password: string;
  }) => {
    if (!workspace) {
      throw new Error('Cloud workspace is not connected yet.');
    }
    const signedSession = await loginWorkspaceAccountFirestore(workspace, input);
    setSession(signedSession);
    setActiveTab(
      getDefaultTabForSession(signedSession.role, signedSession.permissions)
    );
  };

  const handleOperatorSignOut = () => {
    setSession(null);
    setMobileMenuOpen(false);
  };

  if (!firebaseUser || !workspace || !session) {
    return (
      <AuthGate
        authReady={authReady}
        firebaseUser={firebaseUser}
        workspaceLoading={workspaceLoading}
        db={workspace?.db ?? null}
        authError={googleAuthError}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleSignOut={handleGoogleSignOut}
        onCreateAccount={handleCreateAccount}
        onSignInAccount={handleSignInAccount}
      />
    );
  }

  const liveGuyRecord = workspace.db.guys.find(
    (g) => g.accountId === session.accountId
  );
  const effectiveSession: AuthenticatedSession = liveGuyRecord
    ? {
        ...session,
        fullName: liveGuyRecord.fullName,
        permissions: resolveAccountPermissions(
          session.role,
          liveGuyRecord.permissions
        ),
      }
    : session;

  const visibleDb = projectDbForRole(workspace.db, effectiveSession.role);

  const effectiveTab: DashboardTab = canAccessTab(
    effectiveSession.role,
    effectiveSession.permissions,
    activeTab
  )
    ? activeTab
    : getDefaultTabForSession(
        effectiveSession.role,
        effectiveSession.permissions
      );

  const headerMeta = TAB_TITLES[effectiveTab];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex">
      <Sidebar
        session={effectiveSession}
        activeTab={effectiveTab}
        onSelectTab={setActiveTab}
        onExportWorkbook={() => exportFullDatabaseWorkbook(visibleDb)}
        onSignOut={handleOperatorSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-[3px] w-full de-flag-bar shrink-0" aria-hidden="true" />
        <header className="bg-zinc-900 border-b border-zinc-800 px-4 sm:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 rounded-lg border border-zinc-700 bg-zinc-950 text-zinc-300 hover:text-white cursor-pointer"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-bold text-zinc-50 truncate">
                {headerMeta.title}
              </h1>
              <p className="text-xs text-zinc-400 truncate hidden sm:block">
                {headerMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono text-zinc-400 hidden sm:inline">
              {effectiveSession.username}
            </span>
            {effectiveSession.role === 'admin' && (
              <button
                type="button"
                onClick={() => setStampModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-zinc-950 border border-zinc-700 hover:border-[#FFCE00]/60 text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Stamp className="w-3.5 h-3.5 text-[#FFCE00]" aria-hidden="true" />
                <span>My Stamps</span>
              </button>
            )}
            {effectiveTab !== 'attendance' && (
              <button
                type="button"
                onClick={() => setActiveTab('attendance')}
                className="hidden sm:inline-flex px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#C8102E] hover:bg-[#DC143C] text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                Take Attendance
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {effectiveTab === 'overview' &&
            canAccessTab(
              effectiveSession.role,
              effectiveSession.permissions,
              'overview'
            ) && (
              <OverviewView
                db={visibleDb}
                session={effectiveSession}
                stamp={workspace.stamp}
                secondaryStamp={workspace.secondaryStamp}
                onNavigate={setActiveTab}
                onOpenSheet={(sheet) => {
                  setActiveSheet(sheet);
                  setActiveTab('sheets');
                }}
                onOpenStampSettings={
                  effectiveSession.role === 'admin'
                    ? () => setStampModalOpen(true)
                    : undefined
                }
              />
            )}

          {effectiveTab === 'students' && (
            <StudentsView
              db={visibleDb}
              stamp={workspace.stamp}
              secondaryStamp={workspace.secondaryStamp}
              canEditLevel={
                effectiveSession.role === 'admin' ||
                effectiveSession.permissions.editStudentLevels
              }
              onAddStudent={(input) => addStudentFirestore(firebaseUser, workspace, input)}
              onUpdateStudentLevel={(studentId, studentLevel) =>
                updateSheetRowFirestore(firebaseUser, workspace, 'students', studentId, {
                  studentLevel,
                })
              }
            />
          )}

          {effectiveTab === 'attendance' && (
            <AttendanceView
              db={visibleDb}
              session={effectiveSession}
              initialCourseId={attendanceCourseId}
              onRecordAttendance={(input: {
                date: string;
                studentId: string;
                courseOrSessionId: string;
                status: AttendanceStatus;
                note?: string;
              }) =>
                recordAttendanceFirestore(firebaseUser, workspace, {
                  ...input,
                  takenBy: effectiveSession.username,
                })
              }
              onNavigate={setActiveTab}
            />
          )}

          {effectiveTab === 'courses' &&
            canAccessTab(
              effectiveSession.role,
              effectiveSession.permissions,
              'courses'
            ) && (
              <CoursesView
                db={visibleDb}
                onAddCourseOrSession={(input: {
                  title: string;
                  kind: CourseKind;
                  gradeLevel: string;
                  instructor: string;
                  schedule: string;
                  room: string;
                }) => addCourseOrSessionFirestore(firebaseUser, workspace, input)}
                onTakeAttendanceForCourse={(courseId) => {
                  setAttendanceCourseId(courseId);
                  setActiveTab('attendance');
                }}
              />
            )}

          {effectiveTab === 'guys' && effectiveSession.role === 'admin' && (
            <GuysView
              db={visibleDb}
              session={effectiveSession}
              onCreateOperator={(input) =>
                registerWorkspaceAccountFirestore(firebaseUser, workspace, input)
              }
              onToggleStatus={(accountId) =>
                toggleGuyStatusFirestore(
                  workspace,
                  accountId,
                  effectiveSession.username
                )
              }
              onUpdatePermissions={(accountId, permissions) =>
                updateGuyPermissionsFirestore(workspace, accountId, permissions)
              }
            />
          )}

          {effectiveTab === 'sheets' &&
            canAccessTab(
              effectiveSession.role,
              effectiveSession.permissions,
              'sheets'
            ) && (
              <ExcelSheetsView
                currentUsername={effectiveSession.username}
                isAdmin={effectiveSession.role === 'admin'}
                canExport={
                  effectiveSession.role === 'admin' ||
                  effectiveSession.permissions.exportExcel
                }
                db={visibleDb}
                activeSheet={activeSheet}
                onSelectSheet={setActiveSheet}
                onAddStudentLevel={(input) =>
                  addStudentLevelFirestore(firebaseUser, workspace, input)
                }
                onAddStudent={(input) =>
                  addStudentFirestore(firebaseUser, workspace, input)
                }
                onAddCourseOrSession={(input) =>
                  addCourseOrSessionFirestore(firebaseUser, workspace, input)
                }
                onUpdateCell={(sheet, rowKey, updates) =>
                  updateSheetRowFirestore(firebaseUser, workspace, sheet, rowKey, updates)
                }
                onDeleteRow={(sheet, rowKey) =>
                  deleteSheetRowFirestore(
                    workspace,
                    sheet,
                    rowKey,
                    effectiveSession.username
                  )
                }
                onImportRows={(sheet, rows) =>
                  importSheetRowsFirestore(firebaseUser, workspace, sheet, rows)
                }
                onClearDatabase={async (mode) => {
                  const res = await clearWorkspaceDatabaseFirestore(workspace, mode);
                  if (res.wiped) {
                    handleOperatorSignOut();
                  }
                  return res;
                }}
              />
            )}
        </main>
      </div>

      {stampModalOpen && effectiveSession.role === 'admin' && (
        <StampSettingsModal
          primaryStamp={workspace.stamp}
          secondaryStamp={workspace.secondaryStamp}
          ownerEmail={firebaseUser.email ?? undefined}
          onSave={(nextPrimary, nextSecondary) =>
            updateWorkspaceStampsFirestore(workspace, nextPrimary, nextSecondary)
          }
          onClose={() => setStampModalOpen(false)}
        />
      )}
    </div>
  );
}
