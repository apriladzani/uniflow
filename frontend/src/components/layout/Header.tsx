import React, { useEffect, useRef, useState } from 'react';
import { Menu, Plus, Moon, Sun } from 'lucide-react';
import { toggleTheme, useTheme } from '../../theme';
import { useCMS } from '../../context/CMSContext';
import { avatarSrc } from '../../api/client';

interface HeaderProps {
  onOpenCreateModal: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenCreateModal }) => {
  const { activeTab, setActiveTab, setSidebarOpen, userProfile } = useCMS();
  const userInitials = userProfile.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('') || '?';

  const getPageTitle = (tab: string) => {
    switch (tab) {
      case 'dashboard':
        return 'Dashboard';
      case 'calendar':
        return 'Calendar';
      case 'kanban':
        return 'Production';
      case 'workspace':
        return 'Workspace';
      case 'workspace-management':
        return 'Workspaces';
      case 'storyboard':
        return 'Workspace';
      case 'media':
        return 'Media Library';
      case 'ai':
        return 'AI Assistant';
      case 'performance':
        return 'Performance';
      case 'debt':
        return 'Content Debt';
      case 'team':
        return 'Team';
      case 'settings':
        return 'Settings';
      case 'admin':
        return 'Admin';
      case 'profile':
        return 'Profile';
      default:
        return 'UniFlow';
    }
  };

  return (
    <header className="relative z-30 flex h-16 shrink-0 items-center justify-between gap-3 px-4 lg:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={() => setSidebarOpen(true)}
          className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <h1 className="truncate text-xl font-medium tracking-[-.02em] text-ink sm:text-2xl">{getPageTitle(activeTab)}</h1>
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
        <ContentSearch />
        <ThemeButton />
        <button
          onClick={onOpenCreateModal}
          className="flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-action px-3.5 text-[13px] font-semibold text-on-action transition-colors hover:bg-action-hover"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>New<span className="max-sm:sr-only"> content</span></span>
        </button>

        <button
          onClick={() => setActiveTab('profile')}
          className="ml-1 h-9 w-9 shrink-0 overflow-hidden rounded-full ring-1 ring-line transition hover:ring-2 hover:ring-primary"
          aria-label={`Profile: ${userProfile.name}`}
          title={userProfile.name}
        >
          {userProfile.avatarUrl ? (
            <img
              src={avatarSrc(userProfile.avatarUrl)}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-primary text-xs font-bold text-on-primary">{userInitials}</span>
          )}
        </button>
      </div>
    </header>
  );
};

/** Light/dark switch: moon in light mode, sun in dark mode. */
const ThemeButton: React.FC = () => {
  const theme = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-chip text-ink transition-colors hover:bg-line"
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-pressed={dark}
      title={dark ? 'Light mode' : 'Dark mode'}
    >
      {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
    </button>
  );
};

const SHORTCUT = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';

/** Finds content in this workspace by title and opens it. */
const ContentSearch: React.FC = () => {
  const { contents, activeWorkspaceId, setActiveTab, setSelectedContentId } = useCMS();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const term = query.trim().toLowerCase();
  const matches = term.length < 2 ? [] : contents
    .filter((content) => content.workspaceId === activeWorkspaceId && content.title.toLowerCase().includes(term))
    .slice(0, 8);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onShortcut = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return;
      // Leave the keyboard alone while a dialog is open or the field is hidden (phones).
      if (document.querySelector('[role="dialog"]') || !inputRef.current?.offsetParent) return;
      event.preventDefault();
      inputRef.current.focus();
      inputRef.current.select();
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onShortcut);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onShortcut);
    };
  }, []);

  const openContent = (id: string) => {
    setSelectedContentId(id);
    setActiveTab('workspace');
    setQuery('');
    setOpen(false);
  };

  return (
    <div
      ref={boxRef}
      className="relative hidden w-full max-w-64 md:block"
      onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false); }}
      onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}
    >
      <input
        ref={inputRef}
        type="search"
        aria-keyshortcuts="Meta+K Control+K"
        aria-label="Search content by title"
        placeholder="Search content"
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(event) => { setQuery(event.target.value); setOpen(true); }}
        onKeyDown={(event) => { if (event.key === 'Enter' && matches[0]) openContent(matches[0].id); }}
        className="peer h-9 w-full rounded-full border border-line bg-surface pl-4 pr-14 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50"
      />
      {!query && <kbd aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-chip px-1.5 py-0.5 font-sans text-xs text-muted peer-focus:hidden">{SHORTCUT}</kbd>}
      {open && term.length >= 2 && (
        <div className="absolute right-0 top-[calc(100%+6px)] w-80 rounded-xl border border-line bg-surface p-1 shadow-lg">
          {matches.length === 0 ? <p className="px-3 py-2 text-[13px] text-muted">No content with this title.</p> : (
            <ul>
              {matches.map((content) => (
                <li key={content.id}>
                  <button type="button" onClick={() => openContent(content.id)} className="flex w-full items-baseline justify-between gap-3 rounded-md px-3 py-2 text-left text-[13px] hover:bg-chip focus-visible:bg-chip">
                    <span className="truncate font-medium text-ink">{content.title}</span>
                    <span className="shrink-0 text-xs text-muted">{content.status}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
