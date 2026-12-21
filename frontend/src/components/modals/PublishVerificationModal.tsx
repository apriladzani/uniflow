import React, { useState } from 'react';
import { Dialog, field, fieldLabel, primaryButton, secondaryButton } from '../ui/Page';
import { useCMS } from '../../context/CMSContext';
import { ContentItem } from '../../types/cms';
import { localDateTimeValue } from '../../utils/date';

interface PublishVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  content: ContentItem;
}

export const PublishVerificationModal: React.FC<PublishVerificationModalProps> = ({
  isOpen,
  onClose,
  content,
}) => {
  const { members, verifyAndPublishContent } = useCMS();

  const [url, setUrl] = useState(
    content.publishedUrl ||
      (content.platform === 'Instagram'
        ? 'https://www.instagram.com/reel/'
        : content.platform === 'TikTok'
        ? 'https://www.tiktok.com/@uniinsidemedia/video/'
        : content.platform === 'YouTube'
        ? 'https://youtube.com/watch?v='
        : 'https://linkedin.com/posts/')
  );
  const [actualDate, setActualDate] = useState(
    content.actualPublishDate ||
      localDateTimeValue().slice(0, 16)
  );
  const [selectedContributors, setSelectedContributors] = useState<string[]>(
    content.contributorIds.length > 0 ? content.contributorIds : [content.picId]
  );
  const [checkCaption, setCheckCaption] = useState(true);
  const [checkAudio, setCheckAudio] = useState(true);
  const [checkThumb, setCheckThumb] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  if (!isOpen) return null;

  const toggleContributor = (id: string) => {
    setSelectedContributors((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleVerifyPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!checkCaption || !checkAudio || !checkThumb) {
      setErrorMsg('Finish the final check before you publish.');
      return;
    }

    setSaving(true);
    try {
      const res = await verifyAndPublishContent(content.id, url, actualDate, selectedContributors);
      if (!res.success) setErrorMsg(res.error || 'The content could not be published.');
      else onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog title="Publish content" onClose={onClose} keepOnBackdrop>
      <form onSubmit={handleVerifyPublish} className="space-y-5">
        {errorMsg && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{errorMsg}</p>}

        <div>
          <p className="text-sm font-medium text-ink">{content.title}</p>
          <p className="text-[13px] text-muted">{[content.platform, content.format, content.pillar].filter(Boolean).join(', ')}</p>
        </div>

        <div>
          <label htmlFor="publish-url" className={fieldLabel}>Link to the live post</label>
          <input id="publish-url" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} className={field} />
        </div>

        <div>
          <label htmlFor="publish-date" className={fieldLabel}>Published at</label>
          <input id="publish-date" type="text" required value={actualDate} onChange={(e) => setActualDate(e.target.value)} placeholder={localDateTimeValue().slice(0, 16)} className={field} />
          <p className="mt-1 text-[13px] text-muted">Year-month-day, then 24-hour time.</p>
        </div>

        <fieldset>
          <legend className={fieldLabel}>Who gets credit?</legend>
          <p className="mb-2 text-[13px] text-muted">Each person you choose gets 1 credit, which lowers their debt. {selectedContributors.length} chosen.</p>
          <div className="max-h-44 overflow-y-auto rounded-lg border border-line p-1">
            {members.map((m) => (
              <label key={m.id} className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-ink hover:bg-chip">
                <input type="checkbox" checked={selectedContributors.includes(m.id)} onChange={() => toggleContributor(m.id)} className="h-4 w-4 accent-primary" />
                <span className="min-w-0 truncate">{m.name} <span className="text-[13px] text-muted">{m.role}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className={fieldLabel}>Final check</legend>
          <div className="space-y-2">
            {([
              [checkCaption, setCheckCaption, 'Caption, call to action and hashtags are right'],
              [checkAudio, setCheckAudio, 'We have the rights to the audio, and the UIM jingle is in'],
              [checkThumb, setCheckThumb, 'The cover follows the brand colors'],
            ] as const).map(([checked, setChecked, label]) => (
              <label key={label} className="flex cursor-pointer items-start gap-3 text-sm leading-5 text-ink">
                <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
          <button type="submit" disabled={saving} className={primaryButton}>{saving ? 'Saving…' : 'Publish content'}</button>
        </div>
      </form>
    </Dialog>
  );
};
