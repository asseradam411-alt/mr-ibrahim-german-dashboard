import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Cloud,
  Database,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { formatAccountUsername } from '../lib/domain.ts';
import type { AccountRole, ClientDatabaseState } from '../lib/types.ts';

interface AuthGateProps {
  authReady: boolean;
  firebaseUser: User | null;
  workspaceLoading: boolean;
  db: ClientDatabaseState | null;
  authError: string;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onCreateAccount: (input: {
    name: string;
    role: AccountRole;
    password: string;
    department?: string;
  }) => Promise<void>;
  onSignInAccount: (input: { username: string; password: string }) => Promise<void>;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  authReady,
  firebaseUser,
  workspaceLoading,
  db,
  authError,
  onGoogleSignIn,
  onGoogleSignOut,
  onCreateAccount,
  onSignInAccount,
}) => {
  const hasAccounts = (db?.guys.length ?? 0) > 0;
  const [mode, setMode] = useState<'create' | 'signin'>('create');

  // Flowchart account creation state
  const [name, setName] = useState('');
  const [role, setRole] = useState<AccountRole>('admin');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [createError, setCreateError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Sign in state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');

  const previewUsername = formatAccountUsername(name, role);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setSubmitting(true);
    try {
      await onCreateAccount({ name, role, password, department });
    } catch (err) {
      setCreateError(
        err instanceof Error ? err.message : 'Unable to create account.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setSubmitting(true);
    try {
      await onSignInAccount({
        username: loginUsername,
        password: loginPassword,
      });
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const coreSheets = [
    {
      name: 'student level',
      rows: db ? `${db.studentLevels.length} rows` : '0 rows',
      desc: 'German CEFR levels (A1–C2) & class capacity',
    },
    {
      name: 'students',
      rows: db ? `${db.students.length} rows` : '0 rows',
      desc: 'Student IDs, QR passes, levels & parent contacts',
    },
    {
      name: 'usernames&passwords',
      rows: db
        ? db.credentials.length > 0
          ? `${db.credentials.length} protected`
          : '0 rows'
        : '0 rows',
      desc: 'Salted PBKDF2 hashes · synced to Cloud Firestore',
    },
    {
      name: 'guys',
      rows: db ? `${db.guys.length} rows` : '0 rows',
      desc: 'Registered .admin & .guy teachers/assistants',
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <div className="h-[3px] w-full de-flag-bar shrink-0" aria-hidden="true" />
      <header className="border-b border-zinc-800 bg-zinc-900">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-zinc-950 border border-zinc-700 text-[#FFCE00] flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            </div>
            <span className="text-lg font-bold tracking-tight text-zinc-50 font-[var(--font-display)]">
              AcademiSheet
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-zinc-300 whitespace-nowrap shrink-0">
            <Cloud className="w-3.5 h-3.5 text-[#FFCE00] shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Cloud Firestore Persistence</span>
            <span className="sm:hidden">Cloud Firestore</span>
            {firebaseUser && (
              <>
                <span aria-hidden="true" className="hidden sm:inline text-zinc-600">
                  ·
                </span>
                <span className="hidden sm:inline font-mono text-zinc-200 truncate max-w-[180px]">
                  {firebaseUser.email}
                </span>
                <button
                  type="button"
                  onClick={onGoogleSignOut}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-700 bg-zinc-950 text-zinc-200 hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  <span>Switch</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left context & database sheet inventory */}
        <section className="order-2 lg:order-1 lg:col-span-6 space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-semibold tracking-wide text-[#FFCE00]">
              German Teaching &amp; Student Operations
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-50 leading-tight [text-wrap:balance]">
              German class sheets, student QR passes, and live cloud sync.
            </h1>
            <p className="text-base text-zinc-300 leading-relaxed max-w-xl">
              {!firebaseUser
                ? 'Sign in with Google to connect your private Cloud Firestore workbook for Deutschkurs rosters, CEFR levels, QR attendance, and Excel exports.'
                : hasAccounts
                ? 'Sign in with your .admin or .guy account, or create a new one validated against the encrypted usernames&passwords sheet.'
                : 'Your Cloud Firestore workbook starts empty with zero rows. Create your first .admin or .guy account to begin.'}
            </p>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between bg-zinc-950/60">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#FFCE00]" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-zinc-50">
                  Database Excel Sheets
                </h2>
              </div>
              <span className="text-xs text-zinc-400 font-mono tabular-nums">
                4 core sheets
              </span>
            </div>

            <ul className="divide-y divide-zinc-800">
              {coreSheets.map((sheet) => (
                <li
                  key={sheet.name}
                  className="px-5 py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-sm font-medium text-zinc-100 truncate">
                      {sheet.name}
                    </p>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">
                      {sheet.desc}
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-zinc-300 shrink-0">
                    {sheet.rows}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-2">
            <h2 className="text-sm font-semibold text-zinc-50">
              Cloud Privacy &amp; Role Safeguards
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              All records persist in Cloud Firestore under strict owner verification rules, and passwords are salted and hashed via PBKDF2 before storage. Guy accounts (<span className="font-mono text-zinc-200">.guy</span>) default to student records and attendance unless granted extra permissions by an Admin on the Permissions Board, keeping credentials private to Admins (<span className="font-mono text-zinc-200">.admin</span>).
            </p>
          </div>
        </section>

        {/* Right card: Google Auth Gate OR Flowchart Onboarding/Sign In */}
        <section className="order-1 lg:order-2 lg:col-span-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="h-[3px] w-full de-flag-bar" aria-hidden="true" />
            <div className="p-6 sm:p-8">
              {!authReady || (firebaseUser && workspaceLoading) ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-sm font-semibold text-zinc-50">
                    Connecting to Cloud Firestore...
                  </p>
                  <p className="text-xs text-zinc-400">
                    Verifying authentication and loading your database sheets.
                  </p>
                </div>
              ) : !firebaseUser ? (
                <div className="space-y-6">
                  <div className="space-y-2 pb-5 border-b border-zinc-800">
                    <h2 className="text-xl font-bold text-zinc-50">
                      Connect Your Cloud Workspace
                    </h2>
                    <p className="text-sm text-zinc-400">
                      Sign in with Google to save your Excel database sheets permanently in Cloud Firestore across published deployments.
                    </p>
                  </div>

                  {authError && (
                    <div
                      role="alert"
                      className="px-4 py-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-300 font-medium"
                    >
                      {authError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={onGoogleSignIn}
                    className="w-full py-3 px-4 bg-[#C8102E] hover:bg-[#DC143C] text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <Cloud className="w-4 h-4" aria-hidden="true" />
                    <span>Continue with Google</span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-4 pb-6 border-b border-zinc-800">
                    <div>
                      <h2 className="text-xl font-bold text-zinc-50">
                        {mode === 'create' ? 'Create Account' : 'Sign In'}
                      </h2>
                      <p className="text-sm text-zinc-400 mt-1">
                        {mode === 'create'
                          ? 'Generates your .admin or .guy username and verifies password uniqueness.'
                          : 'Enter your private .admin or .guy credentials.'}
                      </p>
                    </div>

                    <div
                      className="inline-flex items-center p-1 bg-zinc-950 border border-zinc-800 rounded-lg shrink-0"
                      role="tablist"
                      aria-label="Authentication Mode"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'create'}
                        onClick={() => {
                          setMode('create');
                          setLoginError('');
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          mode === 'create'
                            ? 'bg-zinc-800 text-[#FFCE00]'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        Create Account
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'signin'}
                        onClick={() => {
                          setMode('signin');
                          setCreateError('');
                        }}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          mode === 'signin'
                            ? 'bg-zinc-800 text-[#FFCE00]'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        Sign In
                      </button>
                    </div>
                  </div>

                  {mode === 'create' ? (
                    <form onSubmit={handleCreateSubmit} className="mt-6 space-y-5" noValidate>
                      <div>
                        <label
                          htmlFor="onboard-name"
                          className="block text-sm font-medium text-zinc-200 mb-1.5"
                        >
                          1. What&apos;s your name?
                        </label>
                        <input
                          id="onboard-name"
                          type="text"
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            if (createError) setCreateError('');
                          }}
                          placeholder="e.g. Lukas Weber"
                          autoComplete="name"
                          className="w-full px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                        />
                      </div>

                      <div>
                        <span className="block text-sm font-medium text-zinc-200 mb-1.5">
                          2. Are you admin or guy?
                        </span>
                        <div className="grid grid-cols-2 gap-3">
                          <button
                            type="button"
                            onClick={() => setRole('admin')}
                            aria-pressed={role === 'admin'}
                            className={`flex items-center gap-2.5 px-4 py-3 rounded-lg border text-left transition-colors cursor-pointer ${
                              role === 'admin'
                                ? 'border-[#FFCE00] bg-[#FFCE00]/10 text-white'
                                : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                            }`}
                          >
                            <ShieldCheck
                              className={`w-4 h-4 shrink-0 ${
                                role === 'admin' ? 'text-[#FFCE00]' : 'text-zinc-500'
                              }`}
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-sm font-semibold whitespace-nowrap">Admin</p>
                              <p className="text-xs font-mono text-zinc-400">.admin</p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => setRole('guy')}
                            aria-pressed={role === 'guy'}
                            className={`flex items-center gap-2.5 px-4 py-3 rounded-lg border text-left transition-colors cursor-pointer ${
                              role === 'guy'
                                ? 'border-[#FFCE00] bg-[#FFCE00]/10 text-white'
                                : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                            }`}
                          >
                            <UserCheck
                              className={`w-4 h-4 shrink-0 ${
                                role === 'guy' ? 'text-[#FFCE00]' : 'text-zinc-500'
                              }`}
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-sm font-semibold whitespace-nowrap">Guy</p>
                              <p className="text-xs font-mono text-zinc-400">.guy</p>
                            </div>
                          </button>
                        </div>
                      </div>

                      <div className="px-4 py-3 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-4">
                        <div>
                          <p className="text-xs text-zinc-400">
                            Generated username (saved to <span className="font-mono text-zinc-200">guys</span> sheet)
                          </p>
                          <p
                            data-testid="generated-username-preview"
                            className="text-sm font-mono font-semibold text-[#FFCE00] mt-0.5"
                          >
                            {previewUsername || `username.${role}`}
                          </p>
                        </div>
                        <span className="text-xs font-mono text-zinc-400 whitespace-nowrap shrink-0">
                          suffix: .{role}
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor="onboard-department"
                          className="block text-sm font-medium text-zinc-200 mb-1.5"
                        >
                          Department / Section <span className="text-zinc-500 font-normal">(optional)</span>
                        </label>
                        <input
                          id="onboard-department"
                          type="text"
                          value={department}
                          onChange={(e) => setDepartment(e.target.value)}
                          placeholder={
                            role === 'admin' ? 'Deutschunterricht (A1–C1)' : 'Attendance & QR Check-In'
                          }
                          className="w-full px-3.5 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="onboard-password"
                          className="block text-sm font-medium text-zinc-200 mb-1.5"
                        >
                          3. Create a password
                        </label>
                        <div className="relative">
                          <input
                            id="onboard-password"
                            type={showCreatePassword ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              if (createError) setCreateError('');
                            }}
                            placeholder="Minimum 4 characters, checked for uniqueness"
                            autoComplete="new-password"
                            className="w-full px-3.5 py-2.5 pr-11 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowCreatePassword((v) => !v)}
                            aria-label={showCreatePassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                          >
                            {showCreatePassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {createError && (
                        <div
                          role="alert"
                          className="px-4 py-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-300 font-medium"
                        >
                          {createError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 px-4 bg-[#C8102E] hover:bg-[#DC143C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>{submitting ? 'Creating Account...' : 'Open Dashboard'}</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleLoginSubmit} className="mt-6 space-y-5" noValidate>
                      <div>
                        <label
                          htmlFor="signin-username"
                          className="block text-sm font-medium text-zinc-200 mb-1.5"
                        >
                          Username (.admin or .guy)
                        </label>
                        <input
                          id="signin-username"
                          type="text"
                          value={loginUsername}
                          onChange={(e) => {
                            setLoginUsername(e.target.value);
                            if (loginError) setLoginError('');
                          }}
                          placeholder="e.g. lukas_weber.admin or anna.guy"
                          autoComplete="username"
                          className="w-full px-3.5 py-2.5 text-sm font-mono text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="signin-password"
                          className="block text-sm font-medium text-zinc-200 mb-1.5"
                        >
                          Password
                        </label>
                        <div className="relative">
                          <input
                            id="signin-password"
                            type={showLoginPassword ? 'text' : 'password'}
                            value={loginPassword}
                            onChange={(e) => {
                              setLoginPassword(e.target.value);
                              if (loginError) setLoginError('');
                            }}
                            placeholder="Enter your password"
                            autoComplete="current-password"
                            className="w-full px-3.5 py-2.5 pr-11 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowLoginPassword((v) => !v)}
                            aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                          >
                            {showLoginPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      {loginError && (
                        <div
                          role="alert"
                          className="px-4 py-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-300 font-medium"
                        >
                          {loginError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-2.5 px-4 bg-[#C8102E] hover:bg-[#DC143C] disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4" aria-hidden="true" />
                        <span>{submitting ? 'Signing In...' : 'Sign In to Dashboard'}</span>
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
