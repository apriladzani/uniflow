import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { ContentItem } from '../../types/cms';
import { localDateKey as dateKey, parseLocalDateTime, shortDate, startOfWeek, weekRangeLabel } from '../../utils/date';
import { isOverdue } from '../../utils/content';
import { PageHeader, Segmented, pillSelect, linkButton, secondaryButton } from '../ui/Page';

interface CalendarViewProps {
  onOpenCreateWithDate: (date: string) => void;
  onOpenEditModal: (content: ContentItem) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  onOpenCreateWithDate,
  onOpenEditModal,
}) => {
  const {
    contents,
    activeWorkspaceId,
    members,
    settings,
    deleteContent,
    setSelectedContentId,
    setActiveTab,
  } = useCMS();

  // Calendar UI state
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'list'>('month');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('all');
  const [selectedMember, setSelectedMember] = useState<string>('all');
  const [selectedPillar, setSelectedPillar] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Start on the current month, while keeping the existing month navigation.
  const [currentYear, setCurrentYear] = useState<number>(() => new Date().getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(() => new Date().getMonth());
  const [weekStart, setWeekStart] = useState<Date>(() => startOfWeek());

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((y) => y - 1);
    } else {
      setCurrentMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((y) => y + 1);
    } else {
      setCurrentMonth((m) => m + 1);
    }
  };

  // Published items belong on their actual publication date; all other content
  // remains scheduled on its target date.
  const calendarDate = (content: ContentItem) => content.status === 'Published' && content.actualPublishDate
    ? content.actualPublishDate.slice(0, 10)
    : content.targetPublishDate;

  // The API is workspace scoped; apply the active workspace key at the view boundary too.
  const filteredContents = contents.filter((c) => {
    if (c.workspaceId !== activeWorkspaceId) return false;
    if (selectedPlatform !== 'all' && c.platform !== selectedPlatform) return false;
    if (selectedMember !== 'all' && c.picId !== selectedMember && !c.contributorIds.includes(selectedMember)) return false;
    if (selectedPillar !== 'all' && c.pillar !== selectedPillar) return false;
    if (searchQuery.trim() && !c.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  // Calculate calendar days for month view
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay(); // 0 = Sunday

  // Days array (adjusted for Monday start: 0 = Mon, 6 = Sun)
  const startOffset = (firstDayOfWeek + 6) % 7;
  const calendarCells: { dayNumber: number | null; dateString: string }[] = [];

  for (let i = 0; i < startOffset; i++) {
    calendarCells.push({ dayNumber: null, dateString: '' });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(currentMonth + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    const dateString = `${currentYear}-${mm}-${dd}`;
    calendarCells.push({ dayNumber: d, dateString });
  }

  const isPublished = (content: ContentItem) => content.status === 'Published';
  const today = dateKey(new Date());
  const isLate = (content: ContentItem) => isOverdue(content, today);

  const openContent = (id: string) => {
    setSelectedContentId(id);
    setActiveTab('workspace');
  };

  const step = (direction: 1 | -1) => {
    if (viewMode === 'week') {
      setWeekStart((start) => {
        const next = new Date(start);
        next.setDate(next.getDate() + direction * 7);
        return next;
      });
    } else if (direction === 1) handleNextMonth();
    else handlePrevMonth();
  };

  const goToToday = () => {
    const now = new Date();
    setCurrentMonth(now.getMonth());
    setCurrentYear(now.getFullYear());
    setWeekStart(startOfWeek(now));
  };

  const weekDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + index);
    return { date, dateString: dateKey(date) };
  });

  const monthDays = calendarCells.filter((cell) => cell.dayNumber);
  const itemsOn = (key: string) => filteredContents.filter((c) => calendarDate(c) === key);
  const visibleKeys = new Set(viewMode === 'week' ? weekDays.map((day) => day.dateString) : monthDays.map((cell) => cell.dateString));
  const visibleCount = viewMode === 'list' ? filteredContents.length : filteredContents.filter((c) => visibleKeys.has(calendarDate(c))).length;

  const title = viewMode === 'month' ? `${monthNames[currentMonth]} ${currentYear}` : viewMode === 'week' ? weekRangeLabel(weekStart) : 'All content';
  const unit = viewMode === 'week' ? 'week' : 'month';

  const renderItem = (content: ContentItem) => (
    <button
      key={content.id}
      type="button"
      onClick={() => openContent(content.id)}
      className={`block w-full rounded-md px-2 py-1.5 text-left transition-colors ${isLate(content) ? 'bg-rose-50 hover:bg-rose-100' : isPublished(content) ? 'bg-primary-soft hover:bg-primary-border' : 'bg-chip hover:bg-line'}`}
    >
      <span className="line-clamp-2 text-[13px] font-medium leading-[1.35] text-ink">{content.title}</span>
      <span className={`mt-0.5 block text-xs ${isLate(content) ? 'text-rose-700' : 'text-muted'}`}>
        {content.platform}, {isLate(content) ? `overdue in ${content.status}` : content.status}
      </span>
    </button>
  );

  const addButton = (key: string) => (
    <button
      type="button"
      onClick={() => onOpenCreateWithDate(key)}
      aria-label={`Add content on ${shortDate(key)}`}
      className="rounded-md p-1.5 text-muted transition-colors hover:bg-chip hover:text-ink"
    >
      <Plus className="h-4 w-4" />
    </button>
  );

  /** One row per day: the phone layout for month and week. */
  const agenda = (keys: string[]) => (
    <ul className="divide-y divide-line rounded-xl bg-surface shadow-card md:hidden">
      {keys.map((key) => (
        <li key={key} className="flex items-start gap-3 px-4 py-2.5">
          <span className={`w-16 shrink-0 pt-1 text-[13px] ${key === today ? 'font-bold text-ink' : 'text-muted'}`}>
            {parseLocalDateTime(key).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}
          </span>
          <div className="min-w-0 flex-1 space-y-1.5">{itemsOn(key).map(renderItem)}</div>
          {addButton(key)}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-5">
      <PageHeader title={title} detail={`${visibleCount} ${visibleCount === 1 ? 'item' : 'items'}`}>
        {viewMode !== 'list' && (
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => step(-1)} aria-label={`Previous ${unit}`} className={`${secondaryButton} px-2!`}><ChevronLeft className="h-4 w-4" /></button>
            <button type="button" onClick={goToToday} className={secondaryButton}>Today</button>
            <button type="button" onClick={() => step(1)} aria-label={`Next ${unit}`} className={`${secondaryButton} px-2!`}><ChevronRight className="h-4 w-4" /></button>
          </div>
        )}
        <Segmented
          label="Calendar view"
          value={viewMode}
          onChange={setViewMode}
          options={[{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }, { value: 'list', label: 'List' }]}
        />
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        <input type="search" aria-label="Search by title" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search by title" className="h-8 rounded-full border border-line bg-surface px-3.5 text-[13px] text-ink placeholder:text-muted max-sm:w-full sm:w-52" />
        <select aria-label="Filter by platform" value={selectedPlatform} onChange={(e) => setSelectedPlatform(e.target.value)} className={pillSelect}>
          <option value="all">All platforms</option>
          {settings.platforms.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select aria-label="Filter by member" value={selectedMember} onChange={(e) => setSelectedMember(e.target.value)} className={pillSelect}>
          <option value="all">All members</option>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select aria-label="Filter by content pillar" value={selectedPillar} onChange={(e) => setSelectedPillar(e.target.value)} className={pillSelect}>
          <option value="all">All content pillars</option>
          {settings.contentPillars.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      {viewMode === 'month' && (
        <>
          {agenda(monthDays.map((cell) => cell.dateString))}
          <div className="hidden overflow-hidden rounded-xl bg-surface shadow-card md:block">
            <div className="grid grid-cols-7 border-b border-line text-[13px] font-medium text-muted">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <div key={day} className="px-3 py-2">{day}</div>)}
            </div>
            <div className="-mb-px -mr-px grid grid-cols-7">
              {calendarCells.map((cell, idx) => cell.dayNumber ? (
                <div key={cell.dateString} className="min-h-28 min-w-0 border-b border-r border-line p-1.5">
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      aria-current={cell.dateString === today ? 'date' : undefined}
                      className={`flex h-7 min-w-7 items-center justify-center rounded-md text-[13px] tabular-nums ${cell.dateString === today ? 'bg-primary font-bold text-on-primary' : 'text-ink'}`}
                    >
                      {cell.dayNumber}
                    </span>
                    {addButton(cell.dateString)}
                  </div>
                  <div className="max-h-40 space-y-1 overflow-y-auto">{itemsOn(cell.dateString).map(renderItem)}</div>
                </div>
              ) : <div key={`empty-${idx}`} className="border-b border-r border-line bg-surface-muted" />)}
            </div>
          </div>
        </>
      )}

      {viewMode === 'week' && (
        <>
          {agenda(weekDays.map((day) => day.dateString))}
          <div className="hidden overflow-hidden rounded-xl bg-surface shadow-card md:grid md:grid-cols-7">
            {weekDays.map(({ date, dateString }) => (
              <div key={dateString} className="min-h-80 min-w-0 border-r border-line p-2 last:border-r-0">
                <div className="mb-2 flex items-center justify-between">
                  <span aria-current={dateString === today ? 'date' : undefined} className={`rounded-md px-1.5 py-1 text-[13px] ${dateString === today ? 'bg-primary font-bold text-on-primary' : 'text-ink'}`}>
                    {date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}
                  </span>
                  {addButton(dateString)}
                </div>
                <div className="space-y-1.5">{itemsOn(dateString).map(renderItem)}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {viewMode === 'list' && (
        <div className="relative overflow-x-auto rounded-xl bg-surface shadow-card">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[13px] text-muted">
                <th className="px-5 py-3 font-medium">Title</th>
                <th className="px-3 py-3 font-medium">Platform</th>
                <th className="px-3 py-3 font-medium">Stage</th>
                <th className="px-3 py-3 font-medium">Owner</th>
                <th className="px-3 py-3 font-medium">Date</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredContents.map((content) => (
                <tr key={content.id}>
                  <td className="max-w-sm px-5 py-3">
                    <button type="button" onClick={() => openContent(content.id)} className="line-clamp-2 text-left font-medium text-ink underline-offset-4 hover:underline">{content.title}</button>
                    <span className="block text-[13px] text-muted">{content.pillar}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-ink">{content.platform}<span className="block text-[13px] text-muted">{content.format}</span></td>
                  <td className="whitespace-nowrap px-3 py-3 text-ink">{content.status}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-ink">{members.find((m) => m.id === content.picId)?.name || 'No owner'}</td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums text-ink">
                    {shortDate(calendarDate(content))}
                    <span className={`block text-[13px] ${isLate(content) ? 'text-rose-700' : 'text-muted'}`}>{isPublished(content) ? 'Published' : isLate(content) ? 'Overdue' : 'Target'}</span>
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right">
                    <button type="button" onClick={() => onOpenEditModal(content)} aria-label={`Edit ${content.title}`} className={linkButton}>Edit</button>
                    <button
                      type="button"
                      onClick={() => { if (confirm(`Delete "${content.title}"?`)) deleteContent(content.id); }}
                      aria-label={`Delete ${content.title}`}
                      className={`${linkButton} ml-4 text-rose-700!`}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {filteredContents.length === 0 && <tr><td colSpan={6} className="px-5 py-8 text-sm text-muted">No content matches these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
