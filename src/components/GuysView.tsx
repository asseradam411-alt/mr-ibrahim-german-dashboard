import React, { useMemo, useState } from 'react';
import {
  Check,
  Lock,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  X,
} from 'lucide-react';
import {
  DEFAULT_GUY_PERMISSIONS,
  FULL_ADMIN_PERMISSIONS,
  GUY_PERMISSION_OPTIONS,
  countEnabledPermissions,
  formatAccountUsername,
  resolveAccountPermissions,
} from '../lib/domain.ts';
import type {
  AccountRole,
  AuthenticatedSession,
  ClientDatabaseState,
  GuyPermissions,
} from '../lib/types.ts';

interface GuysViewProps {
  db: ClientDatabaseState;
  session: AuthenticatedSession;
  onCreateOperator: (input: {
    name: string;
    role: AccountRole;
    password: string;
    department?: string;
    permissions?: Partial<GuyPermissions>;
  }) => Promise<unknown>;
  onToggleStatus: (accountId: string) => Promise<void>;
  onUpdatePermissions: (
    accountId: string,
    permissions: GuyPermissions
  ) => Promise<void>;
}

export const GuysView: React.FC<GuysViewProps> = ({
  db,
  session,
  onCreateOperator,
  onToggleStatus,
  onUpdatePermissions,
}) => {
  const [roleFilter, setRoleFilter] = useState<'all' | AccountRole>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingPermAccountId, setSavingPermAccountId] = useState<string | null>(null);
  const [permStatus, setPermStatus] = useState('');

  const [name, setName] = useState('');
  const [role, setRole] = useState<AccountRole>('guy');
  const [password, setPassword] = useState('');
  const [department, setDepartment] = useState('');
  const [initialPermissions, setInitialPermissions] = useState<GuyPermissions>({
    ...DEFAULT_GUY_PERMISSIONS,
  });
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');

  const guyAccounts = useMemo(
    () => db.guys.filter((g) => g.role === 'guy'),
    [db.guys]
  );

  const filteredGuys = useMemo(() => {
    if (roleFilter === 'all') return db.guys;
    return db.guys.filter((g) => g.role === roleFilter);
  }, [db.guys, roleFilter]);

  const handleToggleStatus = async (accountId: string) => {
    setActionError('');
    try {
      await onToggleStatus(accountId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update operator status.'
      );
    }
  };

  const handleSavePermissions = async (
    accountId: string,
    username: string,
    nextPermissions: GuyPermissions
  ) => {
    setActionError('');
    setPermStatus('');
    setSavingPermAccountId(accountId);
    try {
      await onUpdatePermissions(accountId, nextPermissions);
      const count = countEnabledPermissions(nextPermissions);
      setPermStatus(
        `Updated permissions for ${username}: ${count} of ${GUY_PERMISSION_OPTIONS.length} extra permissions enabled.`
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update guy permissions.'
      );
    } finally {
      setSavingPermAccountId(null);
    }
  };

  const openAddModal = (defaultRole: AccountRole = 'guy') => {
    setFormError('');
    setRole(defaultRole);
    setInitialPermissions({ ...DEFAULT_GUY_PERMISSIONS });
    setShowAddModal(true);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await onCreateOperator({
        name,
        role,
        password,
        department,
        permissions: role === 'guy' ? initialPermissions : undefined,
      });
      setName('');
      setPassword('');
      setDepartment('');
      setInitialPermissions({ ...DEFAULT_GUY_PERMISSIONS });
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const previewUsername = formatAccountUsername(name, role);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          className="inline-flex items-center p-1 bg-zinc-900 border border-zinc-800 rounded-lg w-fit"
          role="tablist"
          aria-label="Filter accounts by role"
        >
          {(
            [
              { id: 'all', label: `All (${db.guys.length})` },
              {
                id: 'guy',
                label: `Guys .guy (${guyAccounts.length})`,
              },
              {
                id: 'admin',
                label: `Admins .admin (${db.guys.filter((g) => g.role === 'admin').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={roleFilter === tab.id}
              onClick={() => setRoleFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                roleFilter === tab.id
                  ? 'bg-zinc-800 text-[#FFCE00]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => openAddModal('guy')}
          className="px-4 py-2 bg-[#C8102E] hover:bg-[#DC143C] text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Guy / Admin</span>
        </button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-950/60 border border-red-800/70 text-sm text-red-300 font-medium"
        >
          {actionError}
        </div>
      )}

      {permStatus && (
        <div
          role="status"
          className="px-4 py-3 rounded-lg bg-emerald-950/60 border border-emerald-800/70 text-xs text-emerald-300 font-medium flex items-center justify-between"
        >
          <span>{permStatus}</span>
          <button
            type="button"
            onClick={() => setPermStatus('')}
            aria-label="Dismiss permission status"
            className="text-emerald-300 hover:text-emerald-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Admin Guy Permissions Board */}
      <section
        aria-labelledby="guy-permissions-board-title"
        className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-zinc-950/60">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-zinc-900 border border-zinc-700 text-[#FFCE00] flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="guy-permissions-board-title"
                className="text-sm sm:text-base font-bold text-zinc-50"
              >
                Guy Permissions Board
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Grant or revoke extra permissions for <span className="font-mono text-zinc-200">.guy</span> accounts. Passwords and account admin controls stay private to Admins.
              </p>
            </div>
          </div>

          <span className="text-xs text-zinc-400 font-mono tabular-nums shrink-0">
            {guyAccounts.length} .guy {guyAccounts.length === 1 ? 'account' : 'accounts'}
          </span>
        </div>

        {guyAccounts.length === 0 ? (
          <div className="py-10 px-6 text-center space-y-3">
            <p className="text-sm font-medium text-zinc-100">
              No .guy accounts registered yet
            </p>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              Create a .guy teaching assistant account to assign custom permissions for Overview, Student Levels, Courses, Excel Sheets, or Excel Exports.
            </p>
            <button
              type="button"
              onClick={() => openAddModal('guy')}
              className="px-4 py-2 bg-[#C8102E] hover:bg-[#DC143C] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Register First Guy (.guy)</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-zinc-800">
            {guyAccounts.map((guy) => {
              const perms = resolveAccountPermissions('guy', guy.permissions);
              const enabledCount = countEnabledPermissions(perms);
              const isSaving = savingPermAccountId === guy.accountId;

              return (
                <div key={guy.accountId} className="p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-zinc-50">
                          {guy.fullName}
                        </span>
                        <span className="font-mono text-xs font-medium text-[#FFCE00]">
                          {guy.username}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            guy.status === 'Active' ? 'text-emerald-400' : 'text-zinc-500'
                          }`}
                        >
                          · {guy.status}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {guy.accountId} · {guy.department} ·{' '}
                        <span className="font-mono text-zinc-300 tabular-nums">
                          {enabledCount}/{GUY_PERMISSION_OPTIONS.length} extra permissions
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        disabled={isSaving || enabledCount === 0}
                        onClick={() =>
                          handleSavePermissions(guy.accountId, guy.username, {
                            ...DEFAULT_GUY_PERMISSIONS,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-medium border border-zinc-700 bg-zinc-950 text-zinc-300 hover:bg-zinc-800 hover:text-white disabled:opacity-45 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        Standard (2 tabs)
                      </button>
                      <button
                        type="button"
                        disabled={
                          isSaving || enabledCount === GUY_PERMISSION_OPTIONS.length
                        }
                        onClick={() =>
                          handleSavePermissions(guy.accountId, guy.username, {
                            ...FULL_ADMIN_PERMISSIONS,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#FFCE00]/60 bg-amber-500/10 text-[#FFCE00] hover:bg-amber-500/20 disabled:opacity-45 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        {isSaving ? 'Saving...' : 'Grant All (5)'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {GUY_PERMISSION_OPTIONS.map((option) => {
                      const isEnabled = perms[option.key];
                      return (
                        <button
                          key={option.key}
                          type="button"
                          aria-pressed={isEnabled}
                          disabled={isSaving}
                          onClick={() =>
                            handleSavePermissions(guy.accountId, guy.username, {
                              ...perms,
                              [option.key]: !isEnabled,
                            })
                          }
                          className={`text-left p-3 rounded-lg border transition-colors cursor-pointer disabled:opacity-60 flex flex-col justify-between gap-2 ${
                            isEnabled
                              ? 'border-[#FFCE00]/75 bg-[#FFCE00]/10 text-zinc-50'
                              : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className={`text-xs font-semibold leading-snug ${
                                isEnabled ? 'text-[#FFCE00]' : 'text-zinc-200'
                              }`}
                            >
                              {option.label}
                            </span>
                            {isEnabled ? (
                              <Check
                                className="w-3.5 h-3.5 text-[#FFCE00] shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <Lock
                                className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <p className="text-[11px] leading-snug text-zinc-400">
                            {option.description}
                          </p>
                          <span
                            className={`text-[11px] font-mono font-semibold ${
                              isEnabled ? 'text-emerald-400' : 'text-zinc-500'
                            }`}
                          >
                            {isEnabled ? 'Allowed' : 'Restricted'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Guys Sheet Directory */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-50">
            Guys Sheet Directory
          </h2>
          <span className="text-xs text-zinc-400 font-mono tabular-nums">
            {filteredGuys.length} accounts
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-xs text-zinc-400 bg-zinc-950/60">
                <th className="py-2.5 px-4 font-medium">Account ID</th>
                <th className="py-2.5 px-4 font-medium">Full Name</th>
                <th className="py-2.5 px-4 font-medium">Username</th>
                <th className="py-2.5 px-4 font-medium">Role</th>
                <th className="py-2.5 px-4 font-medium">Permissions</th>
                <th className="py-2.5 px-4 font-medium">Department</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
                <th className="py-2.5 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {filteredGuys.map((guy) => {
                const isSelf = guy.username === session.username;
                const resolved = resolveAccountPermissions(guy.role, guy.permissions);
                const extraCount = countEnabledPermissions(resolved);
                return (
                  <tr key={guy.accountId} className="hover:bg-zinc-800/50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-zinc-100 tabular-nums whitespace-nowrap">
                      {guy.accountId}
                    </td>
                    <td className="py-3 px-4 font-medium text-zinc-100">
                      {guy.fullName}
                      {isSelf && (
                        <span className="ml-2 text-xs font-normal text-[#FFCE00]">
                          (Current)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-zinc-200 whitespace-nowrap">
                      {guy.username}
                    </td>
                    <td className="py-3 px-4 text-xs text-zinc-300 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        {guy.role === 'admin' ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-[#FFCE00]" aria-hidden="true" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                        )}
                        <span>{guy.role === 'admin' ? 'Admin' : 'Guy'}</span>
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono whitespace-nowrap">
                      {guy.role === 'admin' ? (
                        <span className="text-[#FFCE00]">Full (Admin)</span>
                      ) : extraCount === 0 ? (
                        <span className="text-zinc-400">Standard (2 tabs)</span>
                      ) : (
                        <span className="text-emerald-400">
                          {extraCount}/{GUY_PERMISSION_OPTIONS.length} extra
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-zinc-300">{guy.department}</td>
                    <td className="py-3 px-4 text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          guy.status === 'Active'
                            ? 'text-emerald-400'
                            : 'text-zinc-500'
                        }
                      >
                        {guy.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isSelf ? (
                        <span className="text-xs text-zinc-500">Active session</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(guy.accountId)}
                          className="text-xs font-medium text-[#FFCE00] hover:text-amber-300 cursor-pointer"
                        >
                          {guy.status === 'Active' ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Guy / Admin Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-guy-title"
        >
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="h-[3px] w-full de-flag-bar" aria-hidden="true" />
            <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between sticky top-0 bg-zinc-900 z-10">
              <h2 id="add-guy-title" className="text-base font-bold text-zinc-50">
                Register New Guy or Admin
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close register account modal"
                className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="p-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="staff-name"
                  className="block text-sm font-medium text-zinc-200 mb-1"
                >
                  Full Name *
                </label>
                <input
                  id="staff-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Frau Anna Becker"
                  className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                />
              </div>

              <div>
                <span className="block text-sm font-medium text-zinc-200 mb-1">
                  Account Type *
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole('guy')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      role === 'guy'
                        ? 'border-[#FFCE00] bg-[#FFCE00]/10 text-[#FFCE00]'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                    }`}
                  >
                    Guy (.guy)
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('admin')}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      role === 'admin'
                        ? 'border-[#FFCE00] bg-[#FFCE00]/10 text-[#FFCE00]'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                    }`}
                  >
                    Admin (.admin)
                  </button>
                </div>
              </div>

              <div className="px-3 py-2 bg-zinc-950 border border-zinc-800 rounded-lg text-xs text-zinc-400">
                Username:{' '}
                <span className="font-mono font-semibold text-[#FFCE00]">
                  {previewUsername || `username.${role}`}
                </span>
              </div>

              <div>
                <label
                  htmlFor="staff-dept"
                  className="block text-sm font-medium text-zinc-200 mb-1"
                >
                  Department
                </label>
                <input
                  id="staff-dept"
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Deutsch A1–B2 Supervision"
                  className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                />
              </div>

              <div>
                <label
                  htmlFor="staff-password"
                  className="block text-sm font-medium text-zinc-200 mb-1"
                >
                  Unique Password *
                </label>
                <input
                  id="staff-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Must be unique in usernames&passwords"
                  className="w-full px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 bg-zinc-950 border border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#FFCE00] focus:border-[#FFCE00]"
                />
              </div>

              {role === 'guy' && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-zinc-200">
                      Initial Extra Permissions
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const allOn =
                          countEnabledPermissions(initialPermissions) ===
                          GUY_PERMISSION_OPTIONS.length;
                        setInitialPermissions(
                          allOn
                            ? { ...DEFAULT_GUY_PERMISSIONS }
                            : { ...FULL_ADMIN_PERMISSIONS }
                        );
                      }}
                      className="text-[11px] font-medium text-[#FFCE00] hover:text-amber-300 cursor-pointer"
                    >
                      {countEnabledPermissions(initialPermissions) ===
                      GUY_PERMISSION_OPTIONS.length
                        ? 'Reset to Standard'
                        : 'Select All'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {GUY_PERMISSION_OPTIONS.map((option) => {
                      const checked = initialPermissions[option.key];
                      return (
                        <label
                          key={option.key}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#FFCE00]/70 bg-[#FFCE00]/10 text-zinc-100'
                              : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <span className="font-medium">{option.label}</span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setInitialPermissions((prev) => ({
                                ...prev,
                                [option.key]: e.target.checked,
                              }))
                            }
                            className="accent-[#FFCE00] w-3.5 h-3.5 cursor-pointer"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="px-3.5 py-2.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-300 font-medium"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] hover:bg-[#DC143C] disabled:opacity-60 rounded-lg cursor-pointer transition-colors"
                >
                  {submitting ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
