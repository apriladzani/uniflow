import React, { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  ChartColumn,
  Check,
  ChevronDown,
  House,
  Images,
  Layers,
  LayoutGrid,
  LogOut,
  MessageCircle,
  PanelLeft,
  PenLine,
  ReceiptText,
  Settings,
  ShieldCheck,
  SquareKanban,
  UsersRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { BrandLogo } from '../../branding';
import { WorkspaceMark } from '../ui/WorkspaceMark';

export const Sidebar: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    sidebarOpen,
    setSidebarOpen,
    toggleSidebar,
    totalTeamDebt,
    contents,
    currentWorkspace,
    workspaces,
    activeWorkspaceId,
    selectWorkspace,
    logout,
    setShowWorkspacePicker,
    userProfile,
  } = useCMS();

  const [isWorkspaceMenuOpen, setIsWorkspaceMenuOpen] = useState(false);
  const workspaceSwitcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isWorkspaceMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (workspaceSwitcherRef.current && !workspaceSwitcherRef.current.contains(event.target as Node)) {
        setIsWorkspaceMenuOpen(false);
      }
    };

    const handleEscapeKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsWorkspaceMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscapeKey);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscapeKey);
    };
  }, [isWorkspaceMenuOpen]);

  const openCount = contents.filter((content) => content.workspaceId === activeWorkspaceId && content.status !== 'Published').length;

  const openTab = (id: string) => {
    setActiveTab(id);
    if (window.innerWidth < 1024) setSidebarOpen(false);
  };

  const navigationGroups = [
    {
      groupTitle: 'Content',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: House },
        { id: 'calendar', label: 'Calendar', icon: CalendarDays },
        { id: 'workspace', label: 'Workspace', icon: PenLine },
        { id: 'kanban', label: 'Production', icon: SquareKanban, badge: openCount ? String(openCount) : undefined },
      ],
    },
    {
      groupTitle: 'Create',
      items: [
        { id: 'ai', label: 'AI Assistant', icon: MessageCircle },
        { id: 'media', label: 'Media', icon: Images },
      ],
    },
    {
      groupTitle: 'Manage',
      items: [
        { id: 'performance', label: 'Performance', icon: ChartColumn },
        { id: 'debt', label: 'Content Debt', icon: ReceiptText, badge: totalTeamDebt > 0 ? String(totalTeamDebt) : undefined },
        { id: 'team', label: 'Team', icon: UsersRound },
        { id: 'workspace-management', label: 'Workspaces', icon: Layers },
      ],
    },
    ...(userProfile.isPlatformAdmin ? [{
      groupTitle: 'Platform',
      items: [{ id: 'admin', label: 'Admin', icon: ShieldCheck }],
    }] : []),
  ];

  const navItem = (id: string, label: string, Icon: LucideIcon, badge?: string) => {
    const isActive = activeTab === id || (id === 'workspace' && activeTab === 'storyboard');
    return (
      <button
        key={id}
        type="button"
        onClick={() => openTab(id)}
        aria-current={isActive ? 'page' : undefined}
        aria-label={sidebarOpen ? undefined : label}
        title={sidebarOpen ? undefined : label}
        className={`relative flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm transition-colors ${sidebarOpen ? '' : 'justify-center'} ${
          isActive ? 'bg-primary font-medium text-on-primary' : 'text-slate-700 hover:bg-chip hover:text-ink'
        }`}
      >
        <Icon className="h-[17px] w-[17px] shrink-0" />
        {sidebarOpen && <span className="truncate">{label}</span>}
        {badge && sidebarOpen && <span className={`ml-auto rounded-md px-1.5 py-0.5 text-xs tabular-nums ${isActive ? 'bg-on-primary/10' : 'bg-line text-slate-600'}`}>{badge}</span>}
      </button>
    );
  };

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/20 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex max-w-[calc(100vw-1rem)] flex-col overflow-visible bg-canvas text-ink transition-all duration-300 ease-in-out max-lg:shadow-xl lg:static ${
          sidebarOpen ? 'w-[252px] translate-x-0' : '-translate-x-full lg:w-[68px] lg:translate-x-0'
        }`}
      >
        <div ref={workspaceSwitcherRef} className={`relative flex shrink-0 items-center gap-1 px-3 ${sidebarOpen ? 'h-16 justify-between' : 'flex-col pb-1 pt-3.5'}`}>
          <button
            type="button"
            onClick={() => setIsWorkspaceMenuOpen((prev) => !prev)}
            className={`flex min-w-0 items-center gap-2 rounded-lg p-1.5 text-left transition-colors hover:bg-chip ${sidebarOpen ? 'flex-1' : ''}`}
            aria-label={`Switch workspace, now ${currentWorkspace?.name ?? 'none'}`}
            aria-expanded={isWorkspaceMenuOpen}
            title={currentWorkspace?.name}
          >
            {currentWorkspace?.imageUrl
              ? <WorkspaceMark workspace={currentWorkspace} className="h-8 w-8 rounded-lg" />
              : <BrandLogo className="h-7 w-7 shrink-0 rounded-lg" imageClassName={`h-auto max-h-8 w-auto shrink-0 rounded-lg ${sidebarOpen ? 'max-w-16' : 'max-w-8'}`} iconClassName="h-4 w-4" />}
            {sidebarOpen && (
              <>
                <span className="min-w-0 line-clamp-2 text-[15px] font-medium leading-[18px] tracking-[-.01em]">{currentWorkspace?.name ?? 'UniFlow'}</span>
                <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-200 ${isWorkspaceMenuOpen ? 'rotate-180' : ''}`} />
              </>
            )}
          </button>

          <button type="button" onClick={toggleSidebar} className="hidden rounded-md p-2 text-muted transition-colors hover:bg-chip hover:text-ink lg:block" aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}>
            <PanelLeft className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setSidebarOpen(false)} className="rounded-md p-2 text-muted hover:bg-chip hover:text-ink lg:hidden" aria-label="Close navigation">
            <X className="h-4 w-4" />
          </button>

          {isWorkspaceMenuOpen && (
            <div className={`workspace-switcher-menu absolute ${sidebarOpen ? 'inset-x-3 top-[calc(100%-4px)]' : 'left-3 top-14 w-[220px]'} z-[60] max-h-[min(60vh,360px)] overflow-y-auto border shadow-[0_12px_24px_rgba(15,23,42,0.14)]`}>
              {workspaces.map((workspace) => {
                const isActive = workspace.id === activeWorkspaceId;

                return (
                  <button
                    key={workspace.id}
                    type="button"
                    onClick={() => {
                      selectWorkspace(workspace.id);
                      setIsWorkspaceMenuOpen(false);
                    }}
                    className={`workspace-switcher-option flex w-full items-center gap-2.5 text-left transition-colors duration-200 ${
                      isActive ? 'bg-chip text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <WorkspaceMark workspace={workspace} letters={1} className="h-7 w-7 rounded-lg text-xs" initialsClassName={isActive ? 'bg-primary text-on-primary' : 'bg-slate-100 text-slate-500'} />

                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                      {workspace.name}
                    </span>

                    {isActive && <Check className="h-4 w-4 shrink-0 text-ink" />}
                  </button>
                );
              })}
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={() => {
                  setShowWorkspacePicker(true);
                  setIsWorkspaceMenuOpen(false);
                }}
                className="workspace-switcher-option flex w-full items-center gap-2.5 text-left text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                  <LayoutGrid className="h-3.5 w-3.5" />
                </span>
                <span className="truncate">All workspaces</span>
              </button>
            </div>
          )}
        </div>

        <nav className="no-scrollbar flex-1 space-y-5 overflow-y-auto px-3 py-3">
          {navigationGroups.map((group) => (
            <div key={group.groupTitle} className="space-y-0.5">
              {sidebarOpen && <div className="px-3 pb-1.5 text-[13px] text-muted">{group.groupTitle}</div>}
              {group.items.map((item) => navItem(item.id, item.label, item.icon, 'badge' in item ? item.badge : undefined))}
            </div>
          ))}
        </nav>

        <div className="shrink-0 space-y-0.5 px-3 pb-4 pt-2">
          {navItem('settings', 'Settings', Settings)}
          <button
            type="button"
            onClick={logout}
            className={`flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm text-slate-700 transition-colors hover:bg-rose-50 hover:text-rose-700 ${sidebarOpen ? '' : 'justify-center'}`}
            aria-label="Log out"
            title={sidebarOpen ? undefined : 'Log out'}
          >
            <LogOut className="h-[17px] w-[17px] shrink-0" />
            {sidebarOpen && <span>Log out</span>}
          </button>
        </div>
      </aside>
    </>
  );
};
