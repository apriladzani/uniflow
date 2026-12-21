import React, { useState } from 'react';
import { useCMS } from '../../context/CMSContext';
import { localDateKey, shortDate, weekRangeLabel } from '../../utils/date';
import { creditsThisWeek, creditText } from '../../utils/credits';
import { CloseWeekButton } from '../debt/CloseWeekButton';
import { DebtTable } from '../debt/DebtTable';
import { Avatar, PageHeader, Panel, Segmented, linkButton } from '../ui/Page';

const HISTORY_STEP = 12;
const statusText = { awarded: 'Awarded', pending: 'Pending', revoked: 'Revoked' } as const;

export const TeamPerformanceView: React.FC = () => {
  const { debtSummaries, totalTeamDebt, creditHistory, contents } = useCMS();
  const [view, setView] = useState<'results' | 'debt'>('results');
  const [historyCount, setHistoryCount] = useState(HISTORY_STEP);

  const weekCredits = creditsThisWeek(creditHistory);
  const rows = debtSummaries
    .map((summary) => ({ ...summary, week: weekCredits.get(summary.memberId) || 0 }))
    .sort((a, b) => b.week - a.week || a.memberName.localeCompare(b.memberName));
  const earned = rows.reduce((sum, row) => sum + row.week, 0);
  const target = rows.reduce((sum, row) => sum + row.weeklyTarget, 0);
  const reached = rows.filter((row) => row.week >= row.weeklyTarget).length;

  const published = contents.filter((content) => content.status === 'Published');
  const platforms = new Map<string, number>();
  published.forEach((content) => platforms.set(content.platform, (platforms.get(content.platform) || 0) + 1));
  const platformRows = [...platforms].sort((a, b) => b[1] - a[1]);

  const tasks = contents.flatMap((content) => content.tasks);
  const doneTasks = tasks.filter((task) => task.completed).length;
  const overdueTasks = tasks.filter((task) => !task.completed && task.dueDate && task.dueDate < localDateKey()).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${earned} of ${creditText(target)} earned this week`}
        detail={`${weekRangeLabel()}. ${reached} of ${rows.length} members reached their target.`}
      >
        <Segmented
          label="Performance view"
          value={view}
          onChange={setView}
          options={[{ value: 'results', label: 'Results' }, { value: 'debt', label: `Debt ${totalTeamDebt}` }]}
        />
        {view === 'debt' && <CloseWeekButton />}
      </PageHeader>

      {view === 'debt' ? <DebtTable /> : (
        <>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Panel title="Results by member">
              {rows.length === 0 ? <p className="px-5 py-8 text-[13px] text-muted">No members in this workspace yet.</p> : (
                <div className="relative overflow-x-auto pb-1">
                  <table className="w-full min-w-[620px] text-left text-[13px]">
                    <thead className="text-muted">
                      <tr>
                        <th className="px-5 py-2 font-medium">Member</th>
                        <th className="px-3 py-2 font-medium">Credits this week / target</th>
                        <th className="px-3 py-2 text-right font-medium">Credits, all time</th>
                        <th className="px-3 py-2 text-right font-medium">Open content</th>
                        <th className="px-5 py-2 text-right font-medium">Debt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line border-t border-line">
                      {rows.map((row) => (
                        <tr key={row.memberId}>
                          <td className="px-5 py-2.5"><span className="flex items-center gap-3"><Avatar name={row.memberName} src={row.avatar} /><span><span className="block font-medium text-ink">{row.memberName}</span><span className="block text-xs text-muted">{row.role}</span></span></span></td>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-3">
                              <span className="w-12 whitespace-nowrap tabular-nums text-ink">{row.week} / {row.weeklyTarget}</span>
                              <span aria-hidden="true" className="h-2 w-28 rounded-full bg-chip"><span className="block h-full rounded-full bg-primary" style={{ width: `${row.weeklyTarget ? Math.min(100, (row.week / row.weeklyTarget) * 100) : 100}%` }} /></span>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums text-ink">{row.eligibleCredits}</td>
                          <td className="px-3 py-3 text-right tabular-nums text-ink">{row.pendingPublicationCount}</td>
                          <td className={`px-5 py-3 text-right tabular-nums ${row.currentDebt ? 'font-semibold text-rose-700' : 'text-muted'}`}>{row.currentDebt}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>

            <Panel title="Content and tasks">
              <div className="px-5 pb-5 pt-1 text-[13px]">
                <p className="text-ink">{tasks.length ? `${doneTasks} of ${tasks.length} tasks done` : 'No tasks yet'}{overdueTasks > 0 && <span className="font-semibold text-rose-700">, {overdueTasks} overdue</span>}</p>
                <h4 className="mb-2 mt-5 font-semibold text-ink">Published by platform ({published.length})</h4>
                {platformRows.length === 0 ? <p className="text-muted">Nothing published yet.</p> : (
                  <dl className="space-y-2.5">
                    {platformRows.map(([name, count]) => (
                      <div key={name} className="grid grid-cols-[6rem_1fr_2rem] items-center gap-3">
                        <dt className="truncate text-muted">{name}</dt>
                        <dd aria-hidden="true" className="h-2 rounded-full bg-chip"><span className="block h-full rounded-full bg-primary" style={{ width: `${(count / published.length) * 100}%` }} /></dd>
                        <dd className="text-right font-semibold tabular-nums text-ink">{count}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            </Panel>
          </div>

          <Panel title="Credit history">
            {creditHistory.length === 0 ? <p className="px-5 py-8 text-[13px] text-muted">No credits yet. Contributors get credits when content is published.</p> : (
              <>
                <div className="relative overflow-x-auto">
                  <table className="w-full min-w-[620px] text-left text-[13px]">
                    <thead className="text-muted"><tr><th className="px-5 py-2 font-medium">Content</th><th className="px-3 py-2 font-medium">Contributor</th><th className="px-3 py-2 font-medium">Awarded</th><th className="px-3 py-2 font-medium">Status</th><th className="px-5 py-2 text-right font-medium">Credits</th></tr></thead>
                    <tbody className="divide-y divide-line border-t border-line">
                      {creditHistory.slice(0, historyCount).map((credit) => (
                        <tr key={credit.id}>
                          <td className="max-w-[320px] px-5 py-3">
                            {credit.publishedUrl
                              ? <a href={credit.publishedUrl} target="_blank" rel="noreferrer" className="block truncate font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-current">{credit.contentTitle}</a>
                              : <span className="block truncate font-medium text-ink">{credit.contentTitle}</span>}
                            <span className="text-xs text-muted">{credit.platform}</span>
                          </td>
                          <td className="px-3 py-3 text-ink">{credit.userName}</td>
                          <td className="whitespace-nowrap px-3 py-3 text-muted">{credit.awardedAt ? shortDate(credit.awardedAt) : 'Not yet'}</td>
                          <td className={`px-3 py-3 ${credit.status === 'revoked' ? 'text-rose-700' : 'text-muted'}`}>{statusText[credit.status] ?? credit.status}</td>
                          <td className="px-5 py-3 text-right font-semibold tabular-nums text-ink">{credit.credits}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {creditHistory.length > historyCount && (
                  <div className="border-t border-line px-5 py-3"><button type="button" onClick={() => setHistoryCount((count) => count + HISTORY_STEP)} className={linkButton}>Show more ({creditHistory.length - historyCount} left)</button></div>
                )}
              </>
            )}
          </Panel>
        </>
      )}
    </div>
  );
};
