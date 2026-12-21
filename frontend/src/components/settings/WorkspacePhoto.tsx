import React, { useRef, useState } from 'react';
import { useCMS } from '../../context/CMSContext';
import { AvatarCropModal } from '../profile/AvatarCropModal';
import { WorkspaceMark } from '../ui/WorkspaceMark';
import { secondaryButton } from '../ui/Page';

const MAX_BYTES = 5 * 1024 * 1024;
const HINT = 'JPG or PNG, up to 5 MB. Everyone in this workspace sees it.';
const CROP_LABELS = { title: 'Position the photo', close: 'Close', hint: 'Drag the photo to move it.', cancel: 'Cancel', confirm: 'Use photo' };

export const WorkspacePhoto: React.FC<{ canManage: boolean }> = ({ canManage }) => {
  const { currentWorkspace, updateWorkspaceImage } = useCMS();
  const fileInput = useRef<HTMLInputElement>(null);
  const [cropImage, setCropImage] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!currentWorkspace) return null;

  const openFile = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png'].includes(file.type)) return setError('Use a JPG or PNG image.');
    if (file.size > MAX_BYTES) return setError('This photo is larger than 5 MB.');
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => { setError(''); setCropImage(image); };
      image.onerror = () => setError('This photo cannot be read. Try another file.');
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const save = async (dataUrl: string | null) => {
    setCropImage(null);
    setBusy(true);
    await updateWorkspaceImage(dataUrl);
    setBusy(false);
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <WorkspaceMark workspace={currentWorkspace} className="h-16 w-16 rounded-xl text-xl" />
      {canManage && (
        <div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => fileInput.current?.click()} className={secondaryButton}>{busy ? 'Saving…' : currentWorkspace.imageUrl ? 'Change photo' : 'Upload photo'}</button>
            {currentWorkspace.imageUrl && <button type="button" disabled={busy} onClick={() => void save(null)} className={`${secondaryButton} text-rose-700`}>Remove</button>}
          </div>
          <p role={error ? 'alert' : undefined} className={`mt-1.5 text-[13px] ${error ? 'text-rose-600' : 'text-muted'}`}>{error || HINT}</p>
          <input ref={fileInput} type="file" accept="image/jpeg,image/png" aria-label="Workspace photo" className="hidden" onChange={(event) => { openFile(event.target.files?.[0]); event.target.value = ''; }} />
        </div>
      )}
      {cropImage && <AvatarCropModal image={cropImage} shape="square" keepTransparency labels={CROP_LABELS} onCancel={() => setCropImage(null)} onConfirm={(dataUrl) => void save(dataUrl)} />}
    </div>
  );
};
