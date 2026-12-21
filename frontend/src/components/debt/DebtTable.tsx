import React, { useState } from 'react';
import type { DebtSummary } from '../../types/cms';
import { useCMS } from '../../context/CMSContext';
import { creditsThisWeek, creditText } from '../../utils/credits';
import { Dialog, Panel, linkButton } from '../ui/Page';

/** Debt per member. Used on the Content Debt page and in the Performance page's debt view. */
export const DebtTable: React.FC = () => {
  const { debtSummaries, creditHistory } = useCMS();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const weekCredits = creditsThisWeek(creditHistory);
  const selected = debtSummaries.find((summary) => summary.memberId === selectedId);

  return (
    <>
      <Panel title="Debt by member">
        {debtSummaries.length === 0 ? <p className="px-5 py-8 text-[13px] text-muted">No members in this workspace yet.</p> : (
          <div className="relative overflow-x-auto pb-1">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead className="text-muted">
                <tr>
                  <th className="px-5 py-2 font-medium">Member</th>
                  <th className="px-3 py-2 text-right font-medium">Debt now</th>
                  <th className="px-3 py-2 text-right font-medium">Previous debt</th>
                  <th className="px-3 py-2 text-right font-medium">Credits this week / target</th>
                  <th className="px-3 py-2 text-right font-medium">Credits, all time</th>
                  <th className="px-3 py-2 text-right font-medium">Open content</th>
                  <th className="px-5 py-2"><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line border-t border-line">
                {debtSummaries.map((summary) => (
                  <tr key={summary.memberId}>
                    <td className="px-5 py-3"><span className="font-medium text-ink">{summary.memberName}</span><span className="block text-xs text-muted">{summary.role}</span></td>
                    <td className={`px-3 py-3 text-right tabular-nums ${summary.currentDebt ? 'font-semibold text-rose-700' : 'text-muted'}`}>{summary.currentDebt}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-muted">{summary.previousDebt}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-ink">{weekCredits.get(summary.memberId) || 0} / {summary.weeklyTarget}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-ink">{summary.eligibleCredits}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-ink">{summary.pendingPublicationCount}</td>
                    <td className="px-5 py-3 text-right"><button type="button" onClick={() => setSelectedId(summary.memberId)} aria-label={`See debt history for ${summary.memberName}`} className={linkButton}>See history</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {selected && <DebtDialog summary={selected} onClose={() => setSelectedId(null)} />}
    </>
  );
};

const DebtDialog: React.FC<{ summary: DebtSummary; onClose: () => void }> = ({ summary, onClose }) => {
  const latest = summary.history[summary.history.length - 1];
  return (
    <Dialog title={`${summary.memberName}: ${creditText(summary.currentDebt)} of debt`} onClose={onClose}>
      {latest ? (
        <>
          <h4 className="text-[13px] font-semibold text-ink">Last closed week, {latest.week}</h4>
          <dl className="mt-2 space-y-1.5 text-[13px] text-muted">
            <div className="flex justify-between"><dt>Debt before</dt><dd className="tabular-nums text-ink">{summary.previousDebt}</dd></div>
            <div className="flex justify-between"><dt>Target added</dt><dd className="tabular-nums text-ink">+{latest.target}</dd></div>
            <div className="flex justify-between"><dt>Credits earned</dt><dd className="tabular-nums text-ink">−{latest.credits}</dd></div>
            <div className="flex justify-between border-t border-line pt-1.5 font-semibold text-ink"><dt>Debt after</dt><dd className="tabular-nums">{latest.debt}</dd></div>
          </dl>
          <p className="mt-2 text-[13px] text-muted">Debt never goes below 0.</p>
          <h4 className="mb-1 mt-5 text-[13px] font-semibold text-ink">Closed weeks</h4>
          <div className="relative overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-muted"><tr><th className="py-2 pr-3 font-medium">Week</th><th className="px-2 py-2 text-right font-medium">Target</th><th className="px-2 py-2 text-right font-medium">Credits</th><th className="py-2 pl-2 text-right font-medium">Debt</th></tr></thead>
              <tbody className="divide-y divide-line border-t border-line text-ink">
                {[...summary.history].reverse().map((week) => (
                  <tr key={week.week}><td className="py-2 pr-3">{week.week}</td><td className="px-2 py-2 text-right tabular-nums">{week.target}</td><td className="px-2 py-2 text-right tabular-nums">{week.credits}</td><td className="py-2 pl-2 text-right tabular-nums">{week.debt}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : <p className="text-[13px] text-muted">No week has been closed for this member, so there is no history yet.</p>}
    </Dialog>
  );
};
