import React, { useState, useEffect } from 'react';
import { Dialog, field, fieldLabel, primaryButton, secondaryButton } from '../ui/Page';
import { useCMS } from '../../context/CMSContext';
import { ContentItem, PlatformType, ContentFormat, PriorityLevel, ProductionStage } from '../../types/cms';
import { localDateKey } from '../../utils/date';

interface ContentModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialData?: ContentItem | null;
  defaultDate?: string;
}

export const ContentModal: React.FC<ContentModalProps> = ({
  isOpen,
  onClose,
  initialData,
  defaultDate,
}) => {
  const { members, settings, addContent, updateContent, showToast } = useCMS();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [platform, setPlatform] = useState<PlatformType>('Instagram');
  const [format, setFormat] = useState<ContentFormat>('Reels');
  const [pillar, setPillar] = useState(settings.contentPillars[0] || 'Career & Internship Tips');
  const [priority, setPriority] = useState<PriorityLevel>('Medium');
  const [status, setStatus] = useState<ProductionStage>('Planning');
  const [picId, setPicId] = useState(members[0]?.id || '');
  const [contributorIds, setContributorIds] = useState<string[]>([members[0]?.id || '']);
  const [targetPublishDate, setTargetPublishDate] = useState(
    defaultDate || localDateKey()
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (initialData) {
      setTitle(initialData.title);
      setDescription(initialData.description || '');
      setPlatform(initialData.platform);
      setFormat(initialData.format);
      setPillar(initialData.pillar);
      setPriority(initialData.priority);
      setStatus(initialData.status);
      setPicId(initialData.picId);
      setContributorIds(initialData.contributorIds);
      setTargetPublishDate(initialData.targetPublishDate);
    } else {
      setTitle('');
      setDescription('');
      setPlatform('Instagram');
      setFormat('Reels');
      setPillar(settings.contentPillars[0] || 'Career & Internship Tips');
      setPriority('Medium');
      setStatus('Planning');
      setPicId(members[0]?.id || '');
      setContributorIds(members[0]?.id ? [members[0].id] : []);
      setTargetPublishDate(defaultDate || localDateKey());
    }
  }, [initialData, isOpen, defaultDate, members, settings]);

  if (!isOpen) return null;

  const toggleContributor = (id: string) => {
    setContributorIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setFormError('');
    try {
      if (initialData) {
        const saved = await updateContent(initialData.id, {
          title,
          description,
          platform,
          format,
          pillar,
          priority,
          status,
          picId,
          contributorIds,
          targetPublishDate,
        });
        if (!saved) return;
        showToast('success', 'Changes saved', `“${title}” is up to date.`);
      } else {
        await addContent({
        title,
        description,
        platform,
        format,
        pillar,
        priority,
        status,
        picId,
        contributorIds,
        targetPublishDate,
        });
      }
      onClose();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Content could not be saved.');
      showToast('error', 'Content could not be saved', error instanceof Error ? error.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const formatOptions: Record<PlatformType, ContentFormat[]> = {
    Instagram: ['Reels', 'Carousel', 'Infographic Post'],
    TikTok: ['Shorts'],
    YouTube: ['Long-form Video', 'Shorts'],
    LinkedIn: ['Infographic Post', 'Carousel'],
    'X (Twitter)': ['Thread', 'Infographic Post'],
  };

  return (
    <Dialog title={initialData ? 'Edit content' : 'New content'} onClose={onClose} keepOnBackdrop wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{formError}</p>}

        <div>
          <label htmlFor="content-title" className={fieldLabel}>Title</label>
          <input id="content-title" type="text" required value={title} onChange={(e) => setTitle(e.target.value)} className={field} />
        </div>

        <div>
          <label htmlFor="content-description" className={fieldLabel}>Description</label>
          <textarea id="content-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is it about, and who is it for?" className={field} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="content-platform" className={fieldLabel}>Platform</label>
            <select
              id="content-platform"
              value={platform}
              onChange={(e) => {
                const newPlat = e.target.value as PlatformType;
                setPlatform(newPlat);
                const availableFormats = formatOptions[newPlat] || ['Reels'];
                setFormat(availableFormats[0]);
              }}
              className={field}
            >
              {settings.platforms.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="content-format" className={fieldLabel}>Format</label>
            <select id="content-format" value={format} onChange={(e) => setFormat(e.target.value as ContentFormat)} className={field}>
              {(formatOptions[platform] || ['Reels']).map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="content-pillar" className={fieldLabel}>Content pillar</label>
            <select id="content-pillar" value={pillar} onChange={(e) => setPillar(e.target.value)} className={field}>
              {settings.contentPillars.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="content-priority" className={fieldLabel}>Priority</label>
            <select id="content-priority" value={priority} onChange={(e) => setPriority(e.target.value as PriorityLevel)} className={field}>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </div>
          <div>
            <label htmlFor="content-owner" className={fieldLabel}>Owner (PIC)</label>
            <select
              id="content-owner"
              value={picId}
              onChange={(e) => {
                const newPic = e.target.value;
                setPicId(newPic);
                if (!contributorIds.includes(newPic)) {
                  setContributorIds((prev) => [...prev, newPic]);
                }
              }}
              className={field}
            >
              {members.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.role})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="content-date" className={fieldLabel}>Target publish date</label>
            <input id="content-date" type="date" required value={targetPublishDate} onChange={(e) => setTargetPublishDate(e.target.value)} className={field} />
          </div>
          <div>
            <label htmlFor="content-stage" className={fieldLabel}>Stage</label>
            <select id="content-stage" value={status} disabled={status === 'Published'} onChange={(e) => setStatus(e.target.value as ProductionStage)} className={field}>
              {['Planning', 'Scripting', 'Shooting', 'Editing', 'Review', 'Revision', 'Approved', 'Scheduled'].map((stage) => <option key={stage} value={stage}>{stage}</option>)}
              {status === 'Published' && <option value="Published">Published</option>}
            </select>
            {status === 'Published' && <p className="mt-1 text-[13px] text-muted">Published content stays in this stage.</p>}
          </div>
        </div>

        <fieldset>
          <legend className={fieldLabel}>Contributors</legend>
          <p className="mb-2 text-[13px] text-muted">Each contributor gets 1 credit when this is published. {contributorIds.length} chosen.</p>
          <div className="grid max-h-44 grid-cols-1 overflow-y-auto rounded-lg border border-line p-1 sm:grid-cols-2">
            {members.map((m) => (
              <label key={m.id} className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm text-ink hover:bg-chip">
                <input type="checkbox" checked={contributorIds.includes(m.id)} onChange={() => toggleContributor(m.id)} className="h-4 w-4 accent-primary" />
                <span className="min-w-0 truncate">{m.name} <span className="text-[13px] text-muted">{m.role}</span></span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={secondaryButton}>Cancel</button>
          <button type="submit" disabled={saving} className={primaryButton}>{saving ? 'Saving…' : initialData ? 'Save changes' : 'Create content'}</button>
        </div>
      </form>
    </Dialog>
  );
};
