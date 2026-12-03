import React from 'react';
import {
  BookOpen,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Users,
  UserCog,
  X,
} from 'lucide-react';
import { canAccessTab } from '../lib/domain';
import type { AuthenticatedSession, DashboardTab } from '../lib/types';

interface SidebarProps {
  session: AuthenticatedSession;
  activeTab: DashboardTab;
  onSelectTab: (tab: DashboardTab) => void;
  onExportWorkbook: () => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: DashboardTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'students', label: 'Students & Parents', icon: Users },
  { id: 'attendance', label: 'Take Attendance', icon: ClipboardCheck },
  { id: 'courses', label: 'Courses & Sessions', icon: BookOpen },
  { id: 'guys', label: 'Guys & Accounts', icon: UserCog },
  { id: 'sheets', label: 'Excel Sheets DB', icon: FileSpreadsheet },
];

export const Sidebar: React.FC<SidebarProps> = ({
  session,
  activeTab,
  onSelectTab,
  onExportWorkbook,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}) => {
  const visibleItems = NAV_ITEMS.filter((item) =>
    canAccessTab(session.role, session.permissions, item.id)
  );
  const canExport = session.role === 'admin' || session.permissions.exportExcel;

  const navContent = (
    <div className="flex flex-col h-full bg-zinc-900 border-r border-zinc-800 w-64">
      <div className="h-[3px] w-full de-flag-bar shrink-0" aria-hidden="true" />
      <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-zinc-950 border border-zinc-700 text-[#FFCE00] flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
          </div>
          <span className="text-base font-bold tracking-tight text-zinc-50 truncate font-[var(--font-display)]">
            AcademiSheet
          </span>
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="md:hidden p-1.5 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-5 py-4 border-b border-zinc-800">
        <p className="text-sm font-semibold text-zinc-100 truncate">
          {session.fullName}
        </p>
        <p className="text-xs text-zinc-400 font-mono truncate mt-0.5">
          {session.username}
          <span aria-hidden="true"> · </span>
          <span>{session.role === 'admin' ? 'Admin' : 'Guy'}</span>
        </p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer border ${
                isActive
                  ? 'bg-zinc-800 border-zinc-700 text-white'
                  : 'border-transparent text-zinc-300 hover:text-white hover:bg-zinc-800/60'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-[#FFCE00]' : 'text-zinc-400'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-zinc-800 space-y-1.5">
        {canExport && (
          <button
            type="button"
            onClick={onExportWorkbook}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[#FFCE00] bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#FFCE00] shrink-0" aria-hidden="true" />
            <span>Export Excel (.xlsx)</span>
          </button>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-400 hover:text-red-300 hover:bg-red-950/50 transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Sign Out / Switch</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden md:block shrink-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
};
