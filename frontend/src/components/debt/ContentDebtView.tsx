import React from 'react';
import { useCMS } from '../../context/CMSContext';
import { creditText } from '../../utils/credits';
import { PageHeader } from '../ui/Page';
import { CloseWeekButton } from './CloseWeekButton';
import { DebtTable } from './DebtTable';

export const ContentDebtView: React.FC = () => {
  const { debtSummaries, totalTeamDebt } = useCMS();
  const inDebt = debtSummaries.filter((summary) => summary.currentDebt > 0).length;
  return (
    <div className="space-y-5">
      <PageHeader
        title={totalTeamDebt ? `The team owes ${creditText(totalTeamDebt)}` : 'The team has no content debt'}
        detail={`${inDebt} of ${debtSummaries.length} members have debt. Missed weekly targets carry over; credits from published content reduce them.`}
      >
        <CloseWeekButton />
      </PageHeader>
      <DebtTable />
    </div>
  );
};
