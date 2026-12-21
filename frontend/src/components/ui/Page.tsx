import React, { useEffect, useId, useRef, useState } from 'react';
import { X, type LucideIcon } from 'lucide-react';
import { avatarSrc } from '../../api/client';

/** Page title with an optional line of facts and the page's actions. The top bar holds the h1. */
export const PageHeader: React.FC<{ title: string; detail?: React.ReactNode; children?: React.ReactNode }> = ({ title, detail, children }) => (
  <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
    <div className="min-w-0">
      <h2 className="text-[17px] font-medium leading-6 text-ink">{title}</h2>
      {detail && <p className="mt-0.5 text-[13px] leading-5 text-muted">{detail}</p>}
    </div>
    {children && <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">{children}</div>}
  </div>
);

export const Panel: React.FC<{ title: string; action?: React.ReactNode; className?: string; children: React.ReactNode }> = ({ title, action, className = '', children }) => (
  <section className={`min-w-0 rounded-xl bg-surface shadow-card ${className}`}>
    <div className="flex min-h-13 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 pt-3">
      <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
      {action}
    </div>
    {children}
  </section>
);

type Tone = 'good' | 'warn' | 'bad' | 'plain';
const TONES: Record<Tone, string> = {
  good: 'bg-primary-soft text-emerald-800',
  warn: 'bg-amber-50 text-amber-800',
  bad: 'bg-rose-100 text-rose-800',
  plain: 'bg-chip text-muted',
};

/** Small status label next to a figure or on a card. */
export const Tag: React.FC<{ tone?: Tone; children: React.ReactNode }> = ({ tone = 'plain', children }) => (
  <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums ${TONES[tone]}`}>{children}</span>
);

export interface Stat { label: string; value: number; unit?: string; icon: LucideIcon; tag?: { text: string; tone: Tone } }

/** One white strip with the page's main figures. */
export const StatStrip: React.FC<{ label: string; stats: Stat[] }> = ({ label, stats }) => (
  <dl aria-label={label} className="grid grid-cols-2 rounded-2xl bg-surface px-1 py-1 shadow-card sm:px-2 sm:py-2 xl:grid-cols-4">
    {stats.map(({ label: name, value, unit, icon: Icon, tag }, index) => (
      <div key={name} className={`flex items-center gap-3 border-line px-3 py-3 sm:px-4 xl:not-first:border-l ${index % 2 ? 'max-xl:border-l' : ''}`}>
        <span aria-hidden="true" className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-action text-on-action sm:flex"><Icon className="h-[18px] w-[18px]" /></span>
        <div className="min-w-0 flex-1">
          <dt className="truncate text-[13px] leading-5 text-muted">{name}</dt>
          <dd className="flex items-center justify-between gap-2">
            <span className="whitespace-nowrap text-[15px] text-muted"><span className="text-xl font-medium tabular-nums text-ink">{value}</span>{unit && ` ${unit}`}</span>
            {tag && <Tag tone={tag.tone}>{tag.text}</Tag>}
          </dd>
        </div>
      </div>
    ))}
  </dl>
);

const AVATAR_COLORS = ['#0F8A7E', '#C2562B', '#3E63C4', '#B8417C', '#7A4BC2', '#B23B3B', '#8A6A14', '#2F7D4F'];

/** Profile photo, or initials on a steady colour when there is no photo or it fails to load. */
export const Avatar: React.FC<{ name: string; src?: string; small?: boolean }> = ({ name, src, small }) => {
  const [failedSrc, setFailedSrc] = useState('');
  if (src && src !== failedSrc) {
    return <img src={avatarSrc(src)} alt="" referrerPolicy="no-referrer" onError={() => setFailedSrc(src)} className={`shrink-0 rounded-full object-cover ${small ? 'h-6 w-6' : 'h-8 w-8'}`} />;
  }
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || '?';
  const hash = Array.from(name).reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: AVATAR_COLORS[hash % AVATAR_COLORS.length] }}
      className={`flex shrink-0 items-center justify-center rounded-full font-medium text-[#ffffff] ${small ? 'h-6 w-6 text-[10px]' : 'h-8 w-8 text-xs'}`}
    >
      {initials}
    </span>
  );
};

/** Quick filter: outlined when off, charcoal when on, with the number of matching items. */
export const FilterPill: React.FC<{ active: boolean; count?: number; onClick: () => void; children: React.ReactNode }> = ({ active, count, onClick, children }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-medium transition-colors ${active ? 'bg-action text-on-action' : 'bg-surface text-ink ring-1 ring-inset ring-line hover:bg-chip'}`}
  >
    {children}
    {count !== undefined && <span className={`-mr-1 min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] leading-4 tabular-nums ${active ? 'bg-on-action/20' : 'bg-chip text-muted'}`}>{count}</span>}
  </button>
);

/** Native select drawn as a pill, for filter rows. */
export const pillSelect = 'h-8! min-h-8! w-auto max-w-44 truncate rounded-full! text-[13px] font-medium text-ink';

export const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-action px-3.5 py-2 text-[13px] font-semibold text-on-action transition-colors hover:bg-action-hover disabled:cursor-not-allowed disabled:opacity-50';
export const secondaryButton =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3.5 py-2 text-[13px] font-semibold text-ink transition-colors hover:bg-chip disabled:cursor-not-allowed disabled:opacity-50';
export const field = 'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:bg-chip disabled:text-muted';
export const fieldLabel = 'mb-1 block text-[13px] text-muted';
export const linkButton =
  'rounded text-[13px] font-medium text-muted underline decoration-line underline-offset-4 transition-colors hover:text-ink hover:decoration-current';

/** Two or more views of the same data. Counts are part of the label. */
export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-lg bg-chip p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`whitespace-nowrap rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
            value === option.value ? 'bg-surface text-ink shadow-xs' : 'text-muted hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Centered dialog: Escape or the backdrop closes it, and focus goes back to the opener. Use keepOnBackdrop for forms. */
export const Dialog: React.FC<{ title: string; onClose: () => void; keepOnBackdrop?: boolean; wide?: boolean; children: React.ReactNode }> = ({ title, onClose, keepOnBackdrop, wide, children }) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { closeRef.current(); return; }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const items = panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select, textarea');
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      opener?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !keepOnBackdrop) onClose(); }}
    >
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`max-h-[90dvh] w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} overflow-y-auto rounded-xl bg-surface shadow-card p-5 shadow-xl outline-none`}>
        <div className="mb-4 flex items-start justify-between gap-4">
          <h3 id={titleId} className="text-base font-semibold text-ink">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 rounded-md p-1.5 text-muted hover:bg-chip hover:text-ink"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
};
