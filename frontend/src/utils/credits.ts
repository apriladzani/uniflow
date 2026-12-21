import type { ContentCreditHistory } from '../context/CMSContext';
import { parseLocalDateTime, startOfWeek } from './date';

/** Credits awarded to each member since Monday, keyed by member id. */
export const creditsThisWeek = (history: ContentCreditHistory[]): Map<string, number> => {
  const weekStart = startOfWeek();
  const totals = new Map<string, number>();
  history.forEach((credit) => {
    if (credit.status !== 'awarded' || !credit.awardedAt) return;
    if (parseLocalDateTime(credit.awardedAt) < weekStart) return;
    totals.set(credit.userId, (totals.get(credit.userId) || 0) + credit.credits);
  });
  return totals;
};

export const creditText = (count: number): string => `${count} ${count === 1 ? 'credit' : 'credits'}`;
