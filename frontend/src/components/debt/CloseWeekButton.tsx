import React, { useState } from 'react';
import { useCMS } from '../../context/CMSContext';
import { Dialog, primaryButton, secondaryButton } from '../ui/Page';

/** Recalculates debt on this screen only: the server has no endpoint that closes a week. */
export const CloseWeekButton: React.FC = () => {
  const { closeWeeklyPeriod, debtSummaries } = useCMS();
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <button type="button" disabled={!debtSummaries.length} onClick={() => setConfirming(true)} className={secondaryButton}>Preview week close</button>
      {confirming && (
        <Dialog title="Preview the week close?" onClose={() => setConfirming(false)}>
          <p className="text-sm leading-6 text-muted">
            Each member's debt goes up by their weekly target and down by all credits they have earned so far.
            This only changes the numbers on your screen. Nothing is saved, and a page reload brings the old numbers back.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={() => setConfirming(false)} className={secondaryButton}>Cancel</button>
            <button type="button" onClick={() => { closeWeeklyPeriod(); setConfirming(false); }} className={primaryButton}>Show preview</button>
          </div>
        </Dialog>
      )}
    </>
  );
};
