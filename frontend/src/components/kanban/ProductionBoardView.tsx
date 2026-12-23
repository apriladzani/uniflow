import React, { useState } from 'react';
import { ChevronLeft, CircleAlert, Clock, Clapperboard, Eye, Plus, Send } from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { ProductionStage, ContentItem } from '../../types/cms';
import { localDateKey, parseLocalDateTime, shortDate, startOfWeek } from '../../utils/date';
import { isOverdue as isContentOverdue } from '../../utils/content';
import { Avatar, FilterPill, StatStrip, Tag, pillSelect } from '../ui/Page';

interface ProductionBoardViewProps {
  onOpenPublishModal: (content: ContentItem) => void;
  onOpenCreateModal: () => void;
}

type QuickFilter = 'overdue' | 'week' | 'review' | 'high' | 'unassigned';

const STAGES: ProductionStage[] = ['Planning', 'Scripting', 'Shooting', 'Editing', 'Review', 'Revision', 'Approved', 'Scheduled', 'Published'];
const DAY = 86_400_000;

export const ProductionBoardView: React.FC<ProductionBoardViewProps> = ({ onOpenPublishModal, onOpenCreateModal }) => {
  const {
    contents, activeWorkspaceId, members, settings, userProfile, weeklyCreditHistory, debtSummaries,
    changeContentStatus, setSelectedContentId, setActiveTab,
  } = useCMS();

  const [platformFilter, setPlatformFilter] = useState('all');
  const [memberFilter, setMemberFilter] = useState('all');
  const [quick, setQuick] = useState<QuickFilter | null>(null);
  const [query, setQuery] = useState('');

  const today = localDateKey();
  const weekStart = startOfWeek();
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekEndKey = localDateKey(weekEnd);
  const myMemberId = members.find((member) => member.id === userProfile.id)?.id;

  const isOpen = (content: ContentItem) => content.status !== 'Published';
  const isOverdue = (content: ContentItem) => isContentOverdue(content, today);
  const matchesQuick: Record<QuickFilter, (content: ContentItem) => boolean> = {
    overdue: isOverdue,
    week: (content) => isOpen(content) && content.targetPublishDate >= today && content.targetPublishDate <= weekEndKey,
    review: (content) => content.status === 'Review' || content.status === 'Revision',
    high: (content) => isOpen(content) && content.priority === 'High',
    unassigned: (content) => isOpen(content) && !members.some((member) => member.id === content.picId),
  };

  const workspaceContents = contents.filter((content) => content.workspaceId === activeWorkspaceId);
  const boardContents = workspaceContents.filter((content) => {
    if (platformFilter !== 'all' && content.platform !== platformFilter) return false;
    if (memberFilter !== 'all' && content.picId !== memberFilter && !content.contributorIds.includes(memberFilter)) return false;
    return true;
  });
  const term = query.trim().toLowerCase();
  // The quick filters and the search keep every card in place and fade the ones that do not match.
  const isMatch = (content: ContentItem) => (!quick || matchesQuick[quick](content)) && (!term || content.title.toLowerCase().includes(term));
  const matchCount = boardContents.filter(isMatch).length;

  const open = workspaceContents.filter(isOpen);
  const overdueCount = open.filter(isOverdue).length;
  const reviewCount = open.filter(matchesQuick.review).length;
  const weekCredits = weeklyCreditHistory.find((week) => week.weekStart === localDateKey(weekStart))?.credits ?? 0;
  const weeklyTarget = debtSummaries.reduce((sum, summary) => sum + summary.weeklyTarget, 0);
  const publishedThisWeek = workspaceContents.filter((content) => content.status === 'Published' && content.actualPublishDate && parseLocalDateTime(content.actualPublishDate) >= weekStart).length;

  const quickFilters: { value: QuickFilter; label: string }[] = [
    { value: 'overdue', label: 'Overdue' },
    { value: 'week', label: 'Due this week' },
    { value: 'review', label: 'In review' },
    { value: 'high', label: 'High priority' },
    { value: 'unassigned', label: 'No owner' },
  ];

  const handleMoveStage = async (content: ContentItem, direction: 'next' | 'prev') => {
    const currentIndex = STAGES.indexOf(content.status);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;
    if (targetIndex < 0 || targetIndex >= STAGES.length) return;

    const targetStage = STAGES[targetIndex];

    // Check if moving to Published
    if (targetStage === 'Published') {
      if (!content.publishedUrl || !content.actualPublishDate || !content.verifiedAt || content.contributorIds.length === 0) {
        onOpenPublishModal(content);
        return;
      }
    }

    await changeContentStatus(content.id, targetStage);
  };

  const openContent = (id: string) => {
    setSelectedContentId(id);
    setActiveTab('workspace');
  };

  const daysLate = (content: ContentItem) => Math.round((parseLocalDateTime(today).getTime() - parseLocalDateTime(content.targetPublishDate).getTime()) / DAY);

  const renderCard = (content: ContentItem, stageIndex: number) => {
    const owner = members.find((member) => member.id === content.picId);
    const late = isOverdue(content);
    const previous = STAGES[stageIndex - 1];
    const next = STAGES[stageIndex + 1];
    const soon = isOpen(content) && content.targetPublishDate >= today && content.targetPublishDate <= weekEndKey;
    return (
      <article key={content.id} className={`rounded-xl bg-surface p-3 shadow-card transition-opacity ${isMatch(content) ? '' : 'opacity-40 focus-within:opacity-100 hover:opacity-100'}`}>
        <div className="flex items-start gap-2.5">
          <Avatar name={owner?.name ?? '?'} src={owner?.avatar} />
          <div className="min-w-0">
            <button type="button" onClick={() => openContent(content.id)} className="line-clamp-2 w-full text-left text-sm font-medium leading-[1.35] text-ink underline-offset-4 hover:underline">
              {content.title}
            </button>
            <p className="mt-0.5 truncate text-xs leading-4 text-muted">{owner?.name ?? 'No owner'}</p>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
          <span className="mr-0.5">{content.platform}</span>
          <Tag tone={late ? 'bad' : soon ? 'warn' : 'plain'}>
            <Clock aria-hidden="true" className="h-3 w-3" />
            {isOpen(content) ? shortDate(content.targetPublishDate) : shortDate((content.actualPublishDate || content.targetPublishDate).slice(0, 10))}
          </Tag>
          {content.priority === 'High' && isOpen(content) && <Tag>High priority</Tag>}
        </div>

        {late && (
          <p className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-xs leading-4 text-amber-800">
            <CircleAlert aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0" />
            {daysLate(content)} {daysLate(content) === 1 ? 'day' : 'days'} past the publish date.
          </p>
        )}

        {(previous || next) && isOpen(content) && (
          <div className="mt-3 flex items-center gap-1.5">
            {previous && (
              <button type="button" onClick={() => handleMoveStage(content, 'prev')} aria-label={`Move ${content.title} back to ${previous}`} title={`Back to ${previous}`} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted ring-1 ring-inset ring-line transition-colors hover:bg-chip hover:text-ink">
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
            )}
            {next && (
              <button
                type="button"
                onClick={() => handleMoveStage(content, 'next')}
                aria-label={next === 'Published' ? `Publish ${content.title}` : `Move ${content.title} to ${next}`}
                className={`h-7 min-w-0 flex-1 rounded-full px-3 text-xs font-medium transition-colors ${next === 'Published' ? 'bg-primary text-on-primary hover:bg-primary-hover' : 'text-ink ring-1 ring-inset ring-line hover:bg-chip'}`}
              >
                {next === 'Published' ? 'Publish' : `Move to ${next}`}
              </button>
            )}
          </div>
        )}
        {!isOpen(content) && previous && (
          <button type="button" onClick={() => handleMoveStage(content, 'prev')} aria-label={`Move ${content.title} back to ${previous}`} className="mt-3 h-7 w-full rounded-full px-3 text-xs font-medium text-ink ring-1 ring-inset ring-line transition-colors hover:bg-chip">
            Back to {previous}
          </button>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-4">
      <StatStrip
        label="Production figures"
        stats={[
          { label: 'In production', value: open.length, unit: open.length === 1 ? 'item' : 'items', icon: Clapperboard },
          { label: 'Overdue content', value: overdueCount, icon: Clock, tag: overdueCount ? { text: 'Overdue', tone: 'bad' } : { text: 'On time', tone: 'good' } },
          { label: 'Waiting for review', value: reviewCount, icon: Eye },
          { label: 'Published this week', value: publishedThisWeek, icon: Send },
        ]}
      />

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <FilterPill active={memberFilter === 'all'} onClick={() => setMemberFilter('all')}>Everyone</FilterPill>
          {myMemberId && <FilterPill active={memberFilter === myMemberId} onClick={() => setMemberFilter(myMemberId)}>My content</FilterPill>}
          <select aria-label="Filter by member" value={memberFilter} onChange={(e) => setMemberFilter(e.target.value)} className={pillSelect}>
            <option value="all">All members</option>
            {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <select aria-label="Filter by platform" value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value)} className={pillSelect}>
            <option value="all">All platforms</option>
            {settings.platforms.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <input type="search" aria-label="Find on this board" placeholder="Find on this board" value={query} onChange={(e) => setQuery(e.target.value)} className="h-8 rounded-full border border-line bg-surface px-3.5 text-[13px] text-ink placeholder:text-muted max-sm:w-full sm:ml-auto sm:w-48" />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div role="group" aria-label="Quick filters" className="no-scrollbar -my-1 flex min-w-0 gap-2 overflow-x-auto py-1">
            {quickFilters.map(({ value, label }) => (
              <FilterPill key={value} active={quick === value} count={boardContents.filter(matchesQuick[value]).length} onClick={() => setQuick(quick === value ? null : value)}>{label}</FilterPill>
            ))}
          </div>
          <p aria-live="polite" className="shrink-0 text-[13px] text-muted max-md:hidden">Showing {matchCount} of {workspaceContents.length} items</p>
        </div>
      </div>

      <div className="-mx-4 overflow-x-auto px-4 pb-3 lg:-mx-6 lg:px-6">
        <div className="flex w-max items-start gap-2.5">
          {STAGES.map((stage, stageIndex) => {
            const items = boardContents.filter((content) => content.status === stage);
            const lateItems = items.filter(isOverdue).length;
            const isLast = stage === 'Published';
            return (
              <section key={stage} aria-label={stage} className={`flex w-62 flex-col rounded-xl p-2 ${isLast ? 'bg-primary-soft' : 'bg-column'}`}>
                <h2 className="flex items-center gap-2 px-1.5 pb-2 pt-1 text-sm font-medium text-ink">
                  {stage}
                  <span className="rounded-full bg-ink/8 px-1.5 text-xs leading-5 tabular-nums text-muted">{items.length}</span>
                  {lateItems > 0 && <span className="ml-auto text-xs font-normal text-muted">{lateItems} overdue</span>}
                </h2>

                <div className="space-y-2">
                  {isLast && (
                    <dl className="rounded-xl bg-surface p-3 text-[13px] shadow-card">
                      <dt className="font-medium text-ink">This week so far</dt>
                      <div className="mt-2 flex justify-between"><dt className="text-muted">Published</dt><dd className="font-medium tabular-nums text-ink">{publishedThisWeek}</dd></div>
                      <div className="mt-1.5 flex justify-between"><dt className="text-muted">Team credits</dt><dd className="font-medium tabular-nums text-ink">{weekCredits} of {weeklyTarget}</dd></div>
                      <dd aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-chip"><span className="block h-full rounded-full bg-primary" style={{ width: `${weeklyTarget ? Math.min(100, (weekCredits / weeklyTarget) * 100) : 0}%` }} /></dd>
                    </dl>
                  )}
                  {items.map((content) => renderCard(content, stageIndex))}
                  {items.length === 0 && <p className="px-1.5 py-2 text-[13px] text-muted">No items</p>}
                </div>

                {stage === 'Planning' && (
                  <button type="button" onClick={onOpenCreateModal} className="mt-2 flex h-8 items-center justify-center gap-1 rounded-lg text-[13px] text-slate-600 transition-colors hover:bg-ink/5 hover:text-ink">
                    <Plus className="h-3.5 w-3.5" />Add content
                  </button>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
