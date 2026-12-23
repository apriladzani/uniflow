import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Clapperboard, Clock, ReceiptText, Target } from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { localDateKey, parseLocalDateTime, shortDate, startOfWeek, weekRangeLabel } from '../../utils/date';
import { isOverdue } from '../../utils/content';
import { creditsThisWeek, creditText } from '../../utils/credits';
import { Avatar, PageHeader, Panel, StatStrip, Tag, Segmented, linkButton, secondaryButton } from '../ui/Page';

type QueueView = 'overdue' | 'review' | 'upcoming';

const QUEUE_LIMIT = 7;
const TEAM_LIMIT = 6;

export const DashboardView: React.FC = () => {
  const {
    contents, activeWorkspaceId, members, weeklyCreditHistory, creditHistory, totalTeamDebt,
    activityLogs, debtSummaries, setActiveTab, setSelectedContentId,
  } = useCMS();
  const [chosenView, setChosenView] = useState<QueueView | null>(null);

  const workspaceContents = contents.filter((content) => content.workspaceId === activeWorkspaceId);
  const published = workspaceContents.filter((content) => content.status === 'Published');
  const today = localDateKey();
  const open = workspaceContents
    .filter((content) => content.status !== 'Published')
    .sort((a, b) => a.targetPublishDate.localeCompare(b.targetPublishDate));

  const queues: Record<QueueView, typeof open> = {
    overdue: open.filter((content) => isOverdue(content, today)),
    review: open.filter((content) => content.status === 'Review' || content.status === 'Revision'),
    upcoming: open.filter((content) => content.targetPublishDate >= today),
  };
  const view: QueueView = chosenView ?? (queues.overdue.length ? 'overdue' : queues.review.length ? 'review' : 'upcoming');
  const queue = queues[view];
  const emptyText: Record<QueueView, string> = {
    overdue: 'Nothing is overdue.',
    review: 'Nothing is waiting for review.',
    upcoming: 'No content is planned from today on.',
  };

  const weeklyTarget = debtSummaries.reduce((sum, summary) => sum + summary.weeklyTarget, 0);
  const weekStart = startOfWeek();
  const creditsByWeek = new Map(weeklyCreditHistory.map((week) => [week.weekStart, week.credits]));
  const teamCredits = creditsByWeek.get(localDateKey(weekStart)) || 0;
  const memberCredits = creditsThisWeek(creditHistory);

  const chartData = Array.from({ length: 4 }, (_, index) => {
    const start = new Date(weekStart);
    start.setDate(start.getDate() - (3 - index) * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return {
      week: index === 3 ? 'This week' : shortDate(localDateKey(start)),
      credits: creditsByWeek.get(localDateKey(start)) || 0,
      published: published.filter((content) => {
        if (!content.actualPublishDate) return false;
        const date = parseLocalDateTime(content.actualPublishDate);
        return date >= start && date < end;
      }).length,
    };
  });

  const countOf = (...stages: string[]) => workspaceContents.filter((content) => stages.includes(content.status)).length;
  const stages = [
    { label: 'Planning', count: countOf('Planning') },
    { label: 'Scripting', count: countOf('Scripting') },
    { label: 'Shooting', count: countOf('Shooting') },
    { label: 'Editing', count: countOf('Editing') },
    { label: 'Review and revision', count: countOf('Review', 'Revision') },
    { label: 'Approved and scheduled', count: countOf('Approved', 'Scheduled') },
    { label: 'Published', count: published.length },
  ];
  const largestStage = Math.max(1, ...stages.map((stage) => stage.count));

  const openContent = (id: string) => {
    setSelectedContentId(id);
    setActiveTab('workspace');
  };

  return (
    <div className="space-y-5">
      <PageHeader title={`Week of ${weekRangeLabel()}`} detail={`${open.length} open, ${published.length} published`}>
        <button type="button" onClick={() => setActiveTab('calendar')} className={secondaryButton}>Open calendar</button>
      </PageHeader>

      <StatStrip
        label="Workspace figures"
        stats={[
          { label: 'Credits this week', value: teamCredits, unit: `of ${weeklyTarget}`, icon: Target, tag: weeklyTarget ? (teamCredits >= weeklyTarget ? { text: 'On target', tone: 'good' } : { text: `${weeklyTarget - teamCredits} to go`, tone: 'warn' }) : undefined },
          { label: 'Open content', value: open.length, unit: open.length === 1 ? 'item' : 'items', icon: Clapperboard },
          { label: 'Overdue content', value: queues.overdue.length, icon: Clock, tag: queues.overdue.length ? { text: 'Overdue', tone: 'bad' } : { text: 'On time', tone: 'good' } },
          { label: 'Team debt', value: totalTeamDebt, unit: totalTeamDebt === 1 ? 'credit' : 'credits', icon: ReceiptText },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel
          title="Content to follow up"
          action={(
            <Segmented
              label="Show content"
              value={view}
              onChange={setChosenView}
              options={[
                { value: 'overdue', label: `Overdue ${queues.overdue.length}` },
                { value: 'review', label: `In review ${queues.review.length}` },
                { value: 'upcoming', label: `Upcoming ${queues.upcoming.length}` },
              ]}
            />
          )}
        >
          {queue.length === 0 ? (
            <p className="px-5 py-10 text-[13px] text-muted">{emptyText[view]}</p>
          ) : (
            <ul className="mt-2 divide-y divide-line border-t border-line">
              {queue.slice(0, QUEUE_LIMIT).map((content) => {
                const owner = members.find((member) => member.id === content.picId);
                const late = isOverdue(content, today);
                return (
                  <li key={content.id}>
                    <button type="button" onClick={() => openContent(content.id)} className="flex w-full items-center gap-3 px-5 py-2.5 text-left transition-colors hover:bg-surface-muted">
                      <Avatar name={owner?.name ?? '?'} src={owner?.avatar} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-ink">{content.title}</span>
                        <span className="mt-0.5 block truncate text-[13px] text-muted">
                          {[content.platform, content.status, owner?.name ?? 'No owner'].join(', ')}
                        </span>
                      </span>
                      <Tag tone={late ? 'bad' : 'plain'}><Clock aria-hidden="true" className="h-3 w-3" />{shortDate(content.targetPublishDate)}</Tag>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {queue.length > QUEUE_LIMIT && (
            <div className="border-t border-line px-5 py-3">
              <button type="button" onClick={() => setActiveTab('kanban')} className={linkButton}>
                {queue.length - QUEUE_LIMIT} more on the production board
              </button>
            </div>
          )}
        </Panel>

        <Panel title="Credits by week" action={<button type="button" onClick={() => setActiveTab('performance')} className={linkButton}>Open performance</button>}>
          <div className="px-5 pb-4 pt-1">
            <button type="button" onClick={() => setActiveTab('debt')} className={linkButton}>
              {totalTeamDebt ? `${creditText(totalTeamDebt)} of team debt` : 'No team debt'}
            </button>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 18, right: 4, left: -28, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis dataKey="week" tick={{ fontSize: 12, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} />
                  <YAxis allowDecimals={false} domain={[0, (max: number) => Math.max(max, weeklyTarget, 1)]} tick={{ fontSize: 12, fill: 'var(--color-muted)' }} tickLine={false} axisLine={false} />
                  <Tooltip cursor={{ fill: 'var(--color-chip)' }} contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-line)', borderRadius: 8, color: 'var(--color-ink)', fontSize: 13 }} itemStyle={{ color: 'var(--color-ink)' }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} formatter={(label) => <span className="text-muted">{label}</span>} />
                  {weeklyTarget > 0 && <ReferenceLine y={weeklyTarget} stroke="var(--color-muted)" strokeDasharray="4 4" label={{ value: `Target now ${weeklyTarget}`, position: 'insideTopRight', dy: -16, fontSize: 12, fill: 'var(--color-muted)' }} />}
                  <Bar dataKey="credits" name="Credits" fill="var(--color-primary)" radius={[3, 3, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="published" name="Published content" fill="var(--color-subtle)" radius={[3, 3, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Panel title={`Content by stage (${workspaceContents.length})`} action={<button type="button" onClick={() => setActiveTab('kanban')} className={linkButton}>Open board</button>}>
          <dl className="space-y-2.5 px-5 pb-5 pt-2">
            {stages.map((stage) => (
              <div key={stage.label} className="grid grid-cols-[minmax(0,10rem)_1fr_2rem] items-center gap-3 text-[13px]">
                <dt className="text-muted">{stage.label}</dt>
                <dd aria-hidden="true" className="h-2 rounded-full bg-chip">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(stage.count / largestStage) * 100}%` }} />
                </dd>
                <dd className="text-right font-semibold tabular-nums text-ink">{stage.count}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="Team this week" action={debtSummaries.length > TEAM_LIMIT ? <button type="button" onClick={() => setActiveTab('performance')} className={linkButton}>See all {debtSummaries.length} members</button> : undefined}>
          {debtSummaries.length === 0 ? <p className="px-5 py-8 text-[13px] text-muted">No members in this workspace yet.</p> : (
            <div className="relative overflow-x-auto pb-2">
              <table className="w-full min-w-[440px] text-left text-[13px]">
                <thead className="text-muted">
                  <tr>
                    <th className="px-5 py-2 font-medium">Member</th>
                    <th className="px-3 py-2 text-right font-medium">Credits / target</th>
                    <th className="px-3 py-2 text-right font-medium">Open content</th>
                    <th className="px-5 py-2 text-right font-medium">Debt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-t border-line">
                  {debtSummaries.slice(0, TEAM_LIMIT).map((summary) => (
                    <tr key={summary.memberId}>
                      <td className="px-5 py-2.5"><span className="flex items-center gap-3"><Avatar name={summary.memberName} src={summary.avatar} /><span><span className="block font-medium text-ink">{summary.memberName}</span><span className="block text-xs text-muted">{summary.role}</span></span></span></td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-ink">{memberCredits.get(summary.memberId) || 0} / {summary.weeklyTarget}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-ink">{summary.pendingPublicationCount}</td>
                      <td className={`px-5 py-2.5 text-right tabular-nums ${summary.currentDebt ? 'font-semibold text-rose-700' : 'text-muted'}`}>{summary.currentDebt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {activityLogs.length > 0 && (
        <Panel title="Recent activity in this browser">
          <ul className="grid gap-x-8 gap-y-3 px-5 pb-5 pt-2 md:grid-cols-2">
            {activityLogs.slice(0, 6).map((log) => (
              <li key={log.id} className="text-[13px] leading-5">
                <p className="text-ink"><span className="font-semibold">{log.actorName}</span> {log.action}</p>
                <p className="text-xs text-muted">{log.timestamp}</p>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
};
