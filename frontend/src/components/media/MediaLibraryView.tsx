import React, { useEffect, useRef, useState } from 'react';
import { Folder, Search } from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { api, apiUrl, ApiError } from '../../api/client';
import { MediaAsset } from '../../types/cms';
import { Dialog, PageHeader, Segmented, linkButton, primaryButton, secondaryButton } from '../ui/Page';

const fieldClass = 'w-full rounded-lg border border-line bg-surface px-3 py-2 text-[13px] text-ink placeholder:text-subtle focus:outline-none focus:ring-2 focus:ring-primary/50';
const crumbClass = 'rounded font-medium text-ink hover:underline';
const formatSize = (mb: number) => {
  if (!mb) return 'size unknown';
  if (mb < 1) return `${Math.max(1, Math.round(mb * 1024))} KB`;
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(1)} GB`;
};
const typeLabels: Record<string, string> = { video: 'Video', audio: 'Audio', image: 'Image', document: 'Document' };

type CdnFolder = { id: string; name: string; parentId?: string | null };
type ThumbnailState = { status: 'loading' | 'ready' | 'failed'; url?: string };

export const MediaLibraryView: React.FC = () => {
  const { contents, showToast, activeWorkspaceId } = useCMS();
  const activeWorkspaceIdRef = useRef(activeWorkspaceId);
  activeWorkspaceIdRef.current = activeWorkspaceId;
  const workspaceRootRequestSequence = useRef(0);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0, hasNext: false, hasPrev: false });

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [physicalBrowsePath, setPhysicalBrowsePath] = useState<CdnFolder[]>([]);
  const [physicalChildren, setPhysicalChildren] = useState<CdnFolder[]>([]);
  const [physicalChildrenLoading, setPhysicalChildrenLoading] = useState(false);
  const [physicalChildrenError, setPhysicalChildrenError] = useState('');
  const [workspaceCdnRoot, setWorkspaceCdnRoot] = useState<CdnFolder | null>(null);
  const [workspaceRootLoading, setWorkspaceRootLoading] = useState(false);
  const [workspaceRootError, setWorkspaceRootError] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected asset for detail drawer or preview modal
  const [detailAsset, setDetailAsset] = useState<MediaAsset | null>(null);
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showConnectRootModal, setShowConnectRootModal] = useState(false);
  const [connectingWorkspaceRoot, setConnectingWorkspaceRoot] = useState(false);
  const [connectRootError, setConnectRootError] = useState('');
  const [uploadFolderId, setUploadFolderId] = useState('');
  const [uploadFolderName, setUploadFolderName] = useState('');
  const [cdnFolderPath, setCdnFolderPath] = useState<CdnFolder[]>([]);
  const [cdnFolders, setCdnFolders] = useState<CdnFolder[]>([]);
  const [cdnFoldersLoading, setCdnFoldersLoading] = useState(false);
  const [cdnFoldersError, setCdnFoldersError] = useState('');
  const [cdnAssetBrowseFolderId, setCdnAssetBrowseFolderId] = useState('');
  const [cdnAssetBrowseFolderName, setCdnAssetBrowseFolderName] = useState('');
  const [attachContentId, setAttachContentId] = useState(contents[0]?.id || '');

  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const uploadAttempt = useRef<{ signature: string; key: string } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [detailPreviewUrl, setDetailPreviewUrl] = useState('');
  const [detailPreviewLoading, setDetailPreviewLoading] = useState(false);
  const [detailPreviewError, setDetailPreviewError] = useState('');
  const [thumbnailStates, setThumbnailStates] = useState<Record<string, ThumbnailState>>({});
  const signedPreviewCache = useRef(new Map<string, { url: string; expiresAt: number }>());
  const signedPreviewRequests = useRef(new Map<string, Promise<string>>());
  const thumbnailRetryKeys = useRef(new Set<string>());
  const detailPreviewRetryKeys = useRef(new Set<string>());
  const detailRequestSequence = useRef(0);
  const [metadata, setMetadata] = useState<Record<string, unknown> | null>(null);

  const loadAssets = async (page = pagination.page, search = searchQuery, type = selectedType, physicalFolderId = cdnAssetBrowseFolderId) => {
    if (!activeWorkspaceId) return;
    const workspaceId = activeWorkspaceId;
    setLoading(true);
    setLoadError('');
    const query = new URLSearchParams({ page: String(page), limit: String(pagination.limit) });
    if (search.trim()) query.set('search', search.trim());
    if (type !== 'all') query.set('type', type === 'document' ? 'application' : type);
    if (physicalFolderId.trim()) query.set('folderId', physicalFolderId.trim());
    try {
      const result = await api<{ assets: Array<Record<string, unknown>>; pagination: typeof pagination }>(`/workspaces/${encodeURIComponent(workspaceId)}/media?${query}`);
      if (activeWorkspaceIdRef.current !== workspaceId) return;
      setMediaAssets(result.assets.map((asset) => {
        const mimeType = String(asset.mimeType || '');
        const typeValue = mimeType.startsWith('video/') ? 'video' : mimeType.startsWith('audio/') ? 'audio' : mimeType.startsWith('image/') ? 'image' : 'document';
        const size = Number(asset.size || 0);
        // Asset metadata URLs can point to Kroombox's Google Drive storage origin.
        // Previewable media always gets a signed CDN delivery URL on demand.
        return { id: String(asset.id), repositoryFileId: String(asset.repositoryFileId || ''), name: String(asset.name || 'Unnamed asset'), type: typeValue, folder: String(asset.parentId || 'Root'), parentId: asset.parentId ? String(asset.parentId) : null, mimeType, sizeBytes: size, fileSizeMb: size / (1024 * 1024), url: '', cdnProvider: 'Kroombox CDN', uploadedAt: String(asset.createdAt || ''), duration: '', resolution: '' };
      }));
      setPagination(result.pagination || { page, limit: pagination.limit, total: 0, totalPages: 0, hasNext: false, hasPrev: page > 1 });
    } catch (error) {
      if (activeWorkspaceIdRef.current !== workspaceId) return;
      const message = error instanceof ApiError ? error.message : 'Could not load Kroombox assets.';
      setLoadError(message);
      setMediaAssets([]);
    } finally { if (activeWorkspaceIdRef.current === workspaceId) setLoading(false); }
  };

  const loadCdnFolders = async (parentId = '', forRootSelection = false) => {
    if (!activeWorkspaceId) return;
    setCdnFoldersLoading(true); setCdnFoldersError('');
    try {
      const query = new URLSearchParams({ page: '1', limit: '100' });
      if (parentId) query.set('folderId', parentId);
      if (forRootSelection) query.set('connect', '1');
      const result = await api<{ folders: CdnFolder[] }>(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/cdn-folders?${query}`);
      setCdnFolders(result.folders || []);
    } catch (error) {
      setCdnFolders([]);
      setCdnFoldersError(error instanceof Error ? error.message : 'Kroombox folders could not be loaded.');
    } finally { setCdnFoldersLoading(false); }
  };

  const loadPhysicalChildren = async (parentId = '') => {
    if (!activeWorkspaceId) return [] as CdnFolder[];
    const workspaceId = activeWorkspaceId;
    setPhysicalChildrenLoading(true); setPhysicalChildrenError('');
    try {
      const collected: CdnFolder[] = [];
      let page = 1; let hasNext = true;
      while (hasNext) {
        const query = new URLSearchParams({ page: String(page), limit: '100' });
        if (parentId) query.set('folderId', parentId);
        const result = await api<{ folders: CdnFolder[]; pagination?: { hasNext?: boolean; totalPages?: number } }>(`/workspaces/${encodeURIComponent(workspaceId)}/media/cdn-folders?${query}`);
        collected.push(...(result.folders || []));
        hasNext = Boolean(result.pagination?.hasNext) && page < (result.pagination?.totalPages || page);
        page += 1;
      }
      if (activeWorkspaceIdRef.current !== workspaceId) return null;
      setPhysicalChildren([...new Map(collected.map((folder) => [folder.id, folder])).values()]);
      return [...new Map(collected.map((folder) => [folder.id, folder])).values()];
    } catch (error) {
      if (activeWorkspaceIdRef.current !== workspaceId) return null;
      setPhysicalChildren([]);
      setPhysicalChildrenError(error instanceof Error ? error.message : 'Kroombox folders could not be loaded.');
      return null;
    } finally { if (activeWorkspaceIdRef.current === workspaceId) setPhysicalChildrenLoading(false); }
  };

  const openPhysicalFolder = (folder: CdnFolder, path = [...physicalBrowsePath, folder]) => {
    setPhysicalBrowsePath(path);
    setCdnAssetBrowseFolderId(folder.id); setCdnAssetBrowseFolderName(path.map((item) => item.name).join(' / '));
    void loadPhysicalChildren(folder.id);
    void loadAssets(1, searchQuery, selectedType, folder.id);
  };

  const openPhysicalRoot = () => {
    if (!workspaceCdnRoot) return;
    setPhysicalBrowsePath([workspaceCdnRoot]);
    setCdnAssetBrowseFolderId(workspaceCdnRoot.id); setCdnAssetBrowseFolderName(workspaceCdnRoot.name);
    void loadPhysicalChildren(workspaceCdnRoot.id);
    void loadAssets(1, searchQuery, selectedType, workspaceCdnRoot.id);
  };

  const loadWorkspaceCdnRoot = async (workspaceId: string, requestSequence: number) => {
    if (!workspaceId) {
      setWorkspaceCdnRoot(null); setPhysicalBrowsePath([]); setMediaAssets([]); setPhysicalChildren([]); setLoading(false); setWorkspaceRootLoading(false);
      return;
    }
    setWorkspaceRootLoading(true); setWorkspaceRootError('');
    setLoading(false);
    setWorkspaceCdnRoot(null); setPhysicalBrowsePath([]); setCdnAssetBrowseFolderId(''); setCdnAssetBrowseFolderName('');
    setShowUploadModal(false); setShowConnectRootModal(false); setConnectingWorkspaceRoot(false);
    setDetailAsset(null); setPreviewAsset(null); setPreviewUrl(''); setDetailPreviewUrl(''); setThumbnailStates({});
    setPhysicalChildrenError(''); setPagination((current) => ({ page: 1, limit: current.limit, total: 0, totalPages: 0, hasNext: false, hasPrev: false }));
    setMediaAssets([]); setPhysicalChildren([]); setLoadError('');
    try {
      const result = await api<{ folder: CdnFolder | null }>(`/workspaces/${encodeURIComponent(workspaceId)}/media/cdn-root`);
      if (workspaceRootRequestSequence.current !== requestSequence || activeWorkspaceIdRef.current !== workspaceId) return;
      setWorkspaceCdnRoot(result.folder);
      if (result.folder) {
        const rootPath = [result.folder];
        setPhysicalBrowsePath(rootPath);
        setCdnAssetBrowseFolderId(result.folder.id); setCdnAssetBrowseFolderName(result.folder.name);
        await Promise.all([
          loadPhysicalChildren(result.folder.id),
          loadAssets(1, searchQuery, selectedType, result.folder.id),
        ]);
      } else {
        setPhysicalBrowsePath([]); setCdnAssetBrowseFolderId(''); setCdnAssetBrowseFolderName('');
      }
    } catch (error) {
      if (workspaceRootRequestSequence.current !== requestSequence || activeWorkspaceIdRef.current !== workspaceId) return;
      setWorkspaceCdnRoot(null);
      setWorkspaceRootError(error instanceof Error ? error.message : 'Workspace CDN folder could not be loaded.');
    } finally { if (workspaceRootRequestSequence.current === requestSequence && activeWorkspaceIdRef.current === workspaceId) setWorkspaceRootLoading(false); }
  };

  const openConnectRootModal = () => {
    setConnectingWorkspaceRoot(true); setConnectRootError(''); setCdnFolderPath([]);
    setShowConnectRootModal(true);
    void loadCdnFolders('', true);
  };

  const connectWorkspaceRoot = async () => {
    const selected = cdnFolderPath.at(-1);
    if (!activeWorkspaceId || !selected) return;
    const workspaceId = activeWorkspaceId;
    setConnectRootError('');
    try {
      const result = await api<{ folder: CdnFolder }>(`/workspaces/${encodeURIComponent(workspaceId)}/media/cdn-root`, {
        method: 'PUT', body: JSON.stringify({ cdnFolderId: selected.id }),
      });
      if (activeWorkspaceIdRef.current !== workspaceId) return;
      setWorkspaceCdnRoot(result.folder);
      setShowConnectRootModal(false); setConnectingWorkspaceRoot(false);
      setPhysicalBrowsePath([result.folder]);
      setCdnAssetBrowseFolderId(result.folder.id); setCdnAssetBrowseFolderName(result.folder.name);
      await Promise.all([loadPhysicalChildren(result.folder.id), loadAssets(1, searchQuery, selectedType, result.folder.id)]);
      showToast('success', 'Folder connected', `This workspace now stores its files in ${result.folder.name}.`);
    } catch (error) {
      setConnectRootError(error instanceof Error ? error.message : 'Could not connect this Kroombox folder.');
    }
  };

  /* Opens the mapped workspace root instead of the account-wide Kroombox root. */
  const browsePhysicalBreadcrumb = (index: number) => {
    const path = physicalBrowsePath.slice(0, index + 1);
    const folder = path.at(-1);
    if (folder) openPhysicalFolder(folder, path);
    else openPhysicalRoot();
  };

  const refreshCurrentFolder = () => {
    const parentId = physicalBrowsePath.at(-1)?.id || '';
    void loadPhysicalChildren(parentId);
    void loadAssets(1, searchQuery, selectedType, parentId);
  };

  const openUploadModal = () => {
    if (!workspaceCdnRoot) return;
    setConnectingWorkspaceRoot(false);
    const initialPath = [workspaceCdnRoot];
    setCdnFolderPath(initialPath); setUploadFolderId(''); setUploadFolderName('');
    setShowUploadModal(true);
    void loadCdnFolders(initialPath.at(-1)?.id || '');
  };

  const openCdnFolder = (folder: CdnFolder) => {
    setCdnFolderPath((path) => [...path, folder]);
    void loadCdnFolders(folder.id, connectingWorkspaceRoot);
  };

  const selectUploadDestination = () => {
    const selected = cdnFolderPath[cdnFolderPath.length - 1];
    if (!selected) return;
    setUploadFolderId(selected.id);
    setUploadFolderName(cdnFolderPath.map((folder) => folder.name).join(' / '));
  };

  useEffect(() => {
    const requestSequence = ++workspaceRootRequestSequence.current;
    void loadWorkspaceCdnRoot(activeWorkspaceId || '', requestSequence);
    return () => { if (workspaceRootRequestSequence.current === requestSequence) workspaceRootRequestSequence.current += 1; };
  }, [activeWorkspaceId]);
  const filteredAssets = mediaAssets;

  const handleCopyUrl = (url: string) => {
    navigator.clipboard?.writeText(url);
    showToast('success', 'Link copied', url);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadFile || !activeWorkspaceId) return;
    const form = new FormData();
    form.append('file', uploadFile);
    if (!uploadFolderId) { showToast('error', 'Choose a folder', 'Choose where to upload the file first.'); return; }
    setIsUploading(true);
    try {
      const signature = `${uploadFile.name}:${uploadFile.size}:${uploadFile.lastModified}:${uploadFolderId}`;
      if (uploadAttempt.current?.signature !== signature) uploadAttempt.current = { signature, key: crypto.randomUUID() };
      const idempotencyKey = uploadAttempt.current?.key;
      if (!idempotencyKey) throw new Error('Could not prepare a safe upload retry key.');
      await api(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/upload?parentId=${encodeURIComponent(uploadFolderId)}`, { method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: form });
      setShowUploadModal(false);
      setUploadFile(null);
      uploadAttempt.current = null;
      setPhysicalBrowsePath(cdnFolderPath);
      setCdnAssetBrowseFolderId(uploadFolderId); setCdnAssetBrowseFolderName(uploadFolderName);
      await loadPhysicalChildren(uploadFolderId);
      showToast('success', 'File uploaded', 'It is still being processed. Refresh the library in a moment to see it.');
      await loadAssets(1, searchQuery, selectedType, uploadFolderId);
    } catch (error) {
      showToast('error', 'Upload failed', error instanceof Error ? error.message : 'Please try again.');
    } finally { setIsUploading(false); }
  };

  const getSignedPreviewUrl = (assetId: string, refresh = false): Promise<string> => {
    if (!activeWorkspaceId) return Promise.reject(new Error('Select a workspace before previewing media.'));
    const cacheKey = `${activeWorkspaceId}:${assetId}`;
    const cached = signedPreviewCache.current.get(cacheKey);
    if (refresh) signedPreviewCache.current.delete(cacheKey);
    else if (cached && cached.expiresAt > Date.now() + 30_000) return Promise.resolve(cached.url);
    const inFlight = signedPreviewRequests.current.get(cacheKey);
    if (inFlight) return inFlight;
    const request = api<{ url: string; expiresAt?: string; expiresIn?: number }>(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/${encodeURIComponent(assetId)}/preview`)
      .then((result) => {
        if (!result.url) throw new Error('Kroombox did not return a preview URL.');
        const expiry = result.expiresAt ? Date.parse(result.expiresAt) : Number.NaN;
        const fallbackLifetime = Math.max(60, Number(result.expiresIn) || 3600) * 1000;
        signedPreviewCache.current.set(cacheKey, { url: result.url, expiresAt: Number.isFinite(expiry) ? expiry : Date.now() + fallbackLifetime });
        return result.url;
      })
      .finally(() => { signedPreviewRequests.current.delete(cacheKey); });
    signedPreviewRequests.current.set(cacheKey, request);
    return request;
  };

  useEffect(() => {
    let cancelled = false;
    const previewable = mediaAssets.filter((asset) => asset.type === 'image' || asset.type === 'video');
    if (!previewable.length || !activeWorkspaceId) {
      setThumbnailStates({});
      return () => { cancelled = true; };
    }
    setThumbnailStates((current) => {
      const next = { ...current };
      for (const asset of previewable) {
        const cacheKey = `${activeWorkspaceId}:${asset.id}`;
        const cached = signedPreviewCache.current.get(cacheKey);
        next[asset.id] = cached && cached.expiresAt > Date.now() + 30_000
          ? { status: 'ready', url: cached.url }
          : { status: 'loading' };
      }
      return next;
    });
    for (const asset of previewable) {
      getSignedPreviewUrl(asset.id).then((url) => {
        if (!cancelled) setThumbnailStates((current) => ({ ...current, [asset.id]: { status: 'ready', url } }));
      }).catch(() => {
        if (!cancelled) setThumbnailStates((current) => ({ ...current, [asset.id]: { status: 'failed' } }));
      });
    }
    return () => { cancelled = true; };
  }, [activeWorkspaceId, mediaAssets]);

  const retryThumbnail = (asset: MediaAsset) => {
    const cacheKey = `${activeWorkspaceId}:${asset.id}`;
    if (!activeWorkspaceId || thumbnailRetryKeys.current.has(cacheKey)) {
      setThumbnailStates((current) => ({ ...current, [asset.id]: { status: 'failed' } }));
      return;
    }
    thumbnailRetryKeys.current.add(cacheKey);
    setThumbnailStates((current) => ({ ...current, [asset.id]: { status: 'loading' } }));
    void getSignedPreviewUrl(asset.id, true).then((url) => {
      setThumbnailStates((current) => ({ ...current, [asset.id]: { status: 'ready', url } }));
    }).catch(() => {
      setThumbnailStates((current) => ({ ...current, [asset.id]: { status: 'failed' } }));
    });
  };

  const openPreview = async (asset: MediaAsset) => {
    if (!activeWorkspaceId) { setPreviewError('Select a workspace before previewing media.'); return; }
    setPreviewAsset(asset); setPreviewUrl(''); setPreviewError(''); setPreviewLoading(true);
    try {
      setPreviewUrl(await getSignedPreviewUrl(asset.id));
    } catch (error) { setPreviewError(error instanceof Error ? error.message : 'Preview could not be prepared.'); }
    finally { setPreviewLoading(false); }
  };

  const copyAssetCdnUrl = async (asset: MediaAsset) => {
    try { handleCopyUrl(await getSignedPreviewUrl(asset.id)); }
    catch (error) { showToast('error', 'Preview not available', error instanceof Error ? error.message : 'Please try again.'); }
  };

  const refreshDetailPreview = async (asset: MediaAsset) => {
    const cacheKey = `${activeWorkspaceId}:${asset.id}`;
    if (!activeWorkspaceId || detailPreviewRetryKeys.current.has(cacheKey)) {
      setDetailPreviewError('Preview could not be loaded. Try closing and reopening this asset.');
      return;
    }
    detailPreviewRetryKeys.current.add(cacheKey);
    const requestSequence = detailRequestSequence.current;
    setDetailPreviewLoading(true); setDetailPreviewError('');
    try {
      const url = await getSignedPreviewUrl(asset.id, true);
      if (requestSequence === detailRequestSequence.current) setDetailPreviewUrl(url);
    } catch {
      if (requestSequence === detailRequestSequence.current) setDetailPreviewError('Preview could not be loaded. Try closing and reopening this asset.');
    } finally {
      if (requestSequence === detailRequestSequence.current) setDetailPreviewLoading(false);
    }
  };

  const openDetails = async (asset: MediaAsset) => {
    if (!activeWorkspaceId) { showToast('error', 'No workspace selected', 'Choose a workspace first.'); return; }
    const requestSequence = ++detailRequestSequence.current;
    detailPreviewRetryKeys.current.delete(`${activeWorkspaceId}:${asset.id}`);
    setDetailAsset(asset); setMetadata(null); setDetailPreviewUrl(''); setDetailPreviewError(''); setDetailPreviewLoading(true);
    const [metadataResult, previewResult] = await Promise.allSettled([
      api<{ asset: Record<string, unknown> }>(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/${encodeURIComponent(asset.id)}/metadata`),
      getSignedPreviewUrl(asset.id),
    ]);
    if (requestSequence !== detailRequestSequence.current) return;
    if (metadataResult.status === 'fulfilled') setMetadata(metadataResult.value.asset);
    else showToast('error', 'File details not available', metadataResult.reason instanceof Error ? metadataResult.reason.message : 'Please try again.');
    if (previewResult.status === 'fulfilled') setDetailPreviewUrl(previewResult.value);
    else setDetailPreviewError(previewResult.reason instanceof Error ? previewResult.reason.message : 'Could not prepare the signed CDN preview.');
    setDetailPreviewLoading(false);
  };

  const deleteAsset = async () => {
    if (!detailAsset || !activeWorkspaceId || !confirm(`Delete ${detailAsset.name} from Kroombox?`)) return;
    try {
      await api(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/${encodeURIComponent(detailAsset.id)}`, { method: 'DELETE' });
      setDetailAsset(null);
      showToast('success', 'File deleted', 'The file was removed from storage.');
      await loadAssets(1);
    } catch (error) { showToast('error', 'Delete failed', error instanceof Error ? error.message : 'Please try again.'); }
  };

  const attachAsset = async () => {
    if (!detailAsset?.repositoryFileId || !attachContentId || !activeWorkspaceId) return;
    try {
      await api(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/${encodeURIComponent(detailAsset.repositoryFileId)}/attach`, { method: 'POST', body: JSON.stringify({ contentId: attachContentId }) });
      showToast('success', 'File linked', 'You can now find it in the content you chose.');
    } catch (error) { showToast('error', 'File not linked', error instanceof Error ? error.message : 'Please try again.'); }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={workspaceCdnRoot ? workspaceCdnRoot.name : 'No media folder connected'}
        detail={loadError || workspaceRootError
          ? 'Media could not be loaded.'
          : workspaceRootLoading ? 'Checking the media folder…'
            : workspaceCdnRoot ? `${pagination.total} ${pagination.total === 1 ? 'file' : 'files'} in this location, stored on Kroombox`
              : 'Connect a Kroombox folder to browse and upload files for this workspace.'}
      >
        <button type="button" onClick={openConnectRootModal} disabled={workspaceRootLoading} className={workspaceCdnRoot ? secondaryButton : primaryButton}>
          {workspaceCdnRoot ? 'Change folder' : 'Connect folder'}
        </button>
        {workspaceCdnRoot && <button type="button" onClick={openUploadModal} className={primaryButton}>Upload file</button>}
      </PageHeader>

      {!workspaceCdnRoot && workspaceRootError && <p role="alert" className="rounded-lg bg-rose-50 p-4 text-[13px] text-rose-700">{workspaceRootError}</p>}

      {workspaceCdnRoot && (
        <section className="rounded-xl bg-surface shadow-card">
          <div className="flex flex-wrap items-center gap-2 p-3">
            <label className="relative min-w-[220px] flex-1">
              <span className="sr-only">Search files</span>
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') void loadAssets(1, searchQuery); }}
                placeholder="File name, then Enter"
                className={`${fieldClass} pl-9`}
              />
            </label>
            <select
              aria-label="File type"
              value={selectedType}
              onChange={(e) => { setSelectedType(e.target.value); void loadAssets(1, searchQuery, e.target.value); }}
              className={`${fieldClass} !w-auto`}
            >
              <option value="all">All file types</option>
              <option value="video">Video</option>
              <option value="audio">Audio</option>
              <option value="image">Image</option>
              <option value="document">Document</option>
            </select>
            <Segmented label="File layout" value={viewMode} onChange={setViewMode} options={[{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }]} />
            <button type="button" disabled={loading} onClick={refreshCurrentFolder} className={secondaryButton}>Refresh</button>
          </div>

          <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1.5 border-t border-line px-4 py-2.5 text-[13px]">
            <button type="button" onClick={openPhysicalRoot} className={crumbClass}>{workspaceCdnRoot.name}</button>
            {physicalBrowsePath.slice(1).map((folder, index) => (
              <React.Fragment key={folder.id}>
                <span className="text-subtle">/</span>
                <button type="button" onClick={() => browsePhysicalBreadcrumb(index + 1)} className={crumbClass}>{folder.name}</button>
              </React.Fragment>
            ))}
          </nav>

          {physicalChildrenLoading ? <p className="px-4 pb-4 text-[13px] text-muted">Loading folders…</p>
            : physicalChildrenError ? <p role="alert" className="px-4 pb-4 text-[13px] text-rose-700">{physicalChildrenError}</p>
              : physicalChildren.length > 0 && (
                <ul className="grid gap-1 px-2 pb-3 sm:grid-cols-2 lg:grid-cols-4">
                  {physicalChildren.map((folder) => (
                    <li key={folder.id}>
                      <button type="button" onClick={() => openPhysicalFolder(folder)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[13px] font-medium text-ink hover:bg-chip">
                        <Folder className="h-4 w-4 shrink-0 text-muted" /><span className="truncate">{folder.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
        </section>
      )}

      {workspaceCdnRoot && (loadError || loading || filteredAssets.length === 0) && (
        <p role={loadError ? 'alert' : undefined} className={`text-[13px] ${loadError ? 'text-rose-700' : 'text-muted'}`}>
          {loading ? 'Loading files…' : loadError || (searchQuery || selectedType !== 'all' ? 'No files match this search and type.' : 'No files in this folder.')}
          {loadError && <button type="button" onClick={() => void loadAssets(1)} className="ml-3 font-semibold underline">Try again</button>}
        </p>
      )}

      {viewMode === 'grid' && (
        <ul className="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
          {filteredAssets.map((asset) => {
            const thumbnail = thumbnailStates[asset.id];
            const hasThumb = thumbnail?.status === 'ready' && Boolean(thumbnail.url);
            return (
              <li key={asset.id} className="min-w-0">
                <button
                  type="button"
                  onClick={() => void openPreview(asset)}
                  aria-label={`Preview ${asset.name}`}
                  className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border border-line bg-chip hover:border-subtle"
                >
                  {hasThumb && asset.type === 'image' ? (
                    <img
                      src={apiUrl(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/${encodeURIComponent(asset.id)}/preview/content`)}
                      alt=""
                      onLoad={() => thumbnailRetryKeys.current.delete(`${activeWorkspaceId}:${asset.id}`)}
                      onError={() => retryThumbnail(asset)}
                      className="h-full w-full object-cover"
                    />
                  ) : hasThumb && asset.type === 'video' ? (
                    <video
                      src={thumbnail?.url}
                      muted
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={(event) => {
                        const video = event.currentTarget;
                        video.currentTime = Math.min(1, Math.max(0, video.duration * 0.1));
                      }}
                      onLoadedData={() => thumbnailRetryKeys.current.delete(`${activeWorkspaceId}:${asset.id}`)}
                      onError={() => retryThumbnail(asset)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-[13px] text-muted">
                      {thumbnail?.status === 'loading' ? 'Loading preview…' : thumbnail?.status === 'failed' ? 'No preview' : typeLabels[asset.type] ?? 'File'}
                    </span>
                  )}
                  {(asset.type === 'video' || asset.duration) && (
                    <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 py-0.5 text-xs tabular-nums text-[#ffffff]">{asset.duration || 'Video'}</span>
                  )}
                </button>
                <p className="mt-2 truncate text-[13px] font-medium text-ink" title={asset.name}>{asset.name}</p>
                <p className="text-xs text-muted">{typeLabels[asset.type] ?? 'File'}, {formatSize(asset.fileSizeMb)}</p>
                <div className="mt-1.5 flex gap-4">
                  <button type="button" onClick={() => void openDetails(asset)} className={linkButton}>See details</button>
                  <button type="button" onClick={() => void copyAssetCdnUrl(asset)} className={linkButton}>Copy link</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {viewMode === 'list' && filteredAssets.length > 0 && (
        <div className="relative overflow-x-auto rounded-xl bg-surface shadow-card">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead className="text-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-3 py-3 font-medium">Folder</th>
                <th className="px-3 py-3 font-medium">Type</th>
                <th className="px-3 py-3 text-right font-medium">Size</th>
                <th className="px-3 py-3 font-medium">Uploaded</th>
                <th className="px-5 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line border-t border-line">
              {filteredAssets.map((asset) => (
                <tr key={asset.id}>
                  <td className="max-w-sm px-5 py-3"><span className="block truncate font-medium text-ink" title={asset.name}>{asset.name}</span></td>
                  <td className="px-3 py-3 text-muted">{asset.folder}</td>
                  <td className="px-3 py-3 text-muted">{typeLabels[asset.type] ?? 'File'}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-ink">{formatSize(asset.fileSizeMb)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-muted">{asset.uploadedAt}</td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-4 whitespace-nowrap">
                      <button type="button" onClick={() => void openPreview(asset)} className={linkButton}>Preview</button>
                      <button type="button" onClick={() => void openDetails(asset)} className={linkButton}>See details</button>
                      <button type="button" onClick={() => void copyAssetCdnUrl(asset)} className={linkButton}>Copy link</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(pagination.hasPrev || pagination.hasNext) && (
        <div className="flex items-center justify-between text-[13px] text-muted">
          <span>Page {pagination.page}{pagination.totalPages ? ` of ${pagination.totalPages}` : ''}</span>
          <div className="flex gap-2">
            <button type="button" disabled={!pagination.hasPrev || loading} onClick={() => void loadAssets(pagination.page - 1)} className={secondaryButton}>Previous page</button>
            <button type="button" disabled={!pagination.hasNext || loading} onClick={() => void loadAssets(pagination.page + 1)} className={secondaryButton}>Next page</button>
          </div>
        </div>
      )}

      {showUploadModal && (
        <Dialog title="Upload a file" onClose={() => setShowUploadModal(false)}>
          <form onSubmit={handleUpload} className="space-y-4 text-[13px]">
            <div>
              <label htmlFor="media-upload-file" className="mb-1 block font-medium text-ink">File</label>
              <input
                id="media-upload-file"
                type="file"
                required
                onChange={(event) => { setUploadFile(event.target.files?.[0] || null); uploadAttempt.current = null; }}
                className={`${fieldClass} file:mr-3 file:rounded file:border-0 file:bg-chip file:px-2 file:py-1 file:text-ink`}
              />
              {uploadFile && <p className="mt-1 text-xs text-muted">{(uploadFile.size / (1024 * 1024)).toFixed(2)} MB</p>}
            </div>
            <div>
              <p className="mb-1 font-medium text-ink">Save to</p>
              <FolderPicker
                rootLabel={workspaceCdnRoot?.name || 'Workspace folder'}
                path={cdnFolderPath.slice(1)}
                folders={cdnFolders}
                loading={cdnFoldersLoading}
                error={cdnFoldersError}
                onRoot={() => { setCdnFolderPath(workspaceCdnRoot ? [workspaceCdnRoot] : []); void loadCdnFolders(workspaceCdnRoot?.id || ''); }}
                onCrumb={(index) => { const next = cdnFolderPath.slice(0, index + 2); setCdnFolderPath(next); void loadCdnFolders(next[next.length - 1].id); }}
                onOpen={openCdnFolder}
                onRetry={() => void loadCdnFolders(cdnFolderPath.at(-1)?.id || '')}
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="min-w-0 truncate text-muted">{uploadFolderId ? `Saving to ${uploadFolderName}` : 'Open a folder, then choose it.'}</span>
                <button type="button" disabled={!cdnFolderPath.length || cdnFoldersLoading} onClick={selectUploadDestination} className={`${secondaryButton} shrink-0`}>Use this folder</button>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button type="button" onClick={() => setShowUploadModal(false)} className={secondaryButton}>Cancel</button>
              <button type="submit" disabled={isUploading || !uploadFile || !uploadFolderId || Boolean(cdnFoldersError)} className={primaryButton}>{isUploading ? 'Uploading…' : 'Upload file'}</button>
            </div>
          </form>
        </Dialog>
      )}

      {showConnectRootModal && (
        <Dialog title="Choose the media folder" onClose={() => { setShowConnectRootModal(false); setConnectingWorkspaceRoot(false); }}>
          <p className="mb-4 text-[13px] leading-5 text-muted">This workspace will only show files inside the folder you connect. To use a new folder, create it in Kroombox first.</p>
          <FolderPicker
            rootLabel="All folders"
            path={cdnFolderPath}
            folders={cdnFolders}
            loading={cdnFoldersLoading}
            error={cdnFoldersError}
            onRoot={() => { setCdnFolderPath([]); void loadCdnFolders('', true); }}
            onCrumb={(index) => { const next = cdnFolderPath.slice(0, index + 1); setCdnFolderPath(next); void loadCdnFolders(next[next.length - 1].id, true); }}
            onOpen={openCdnFolder}
            onRetry={() => void loadCdnFolders(cdnFolderPath.at(-1)?.id || '', true)}
          />
          {connectRootError && <p role="alert" className="mt-3 text-[13px] text-rose-700">{connectRootError}</p>}
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="min-w-0 truncate text-[13px] text-muted">{cdnFolderPath.at(-1)?.name ?? 'Open a folder to connect it.'}</span>
            <button type="button" disabled={!cdnFolderPath.length || cdnFoldersLoading} onClick={() => void connectWorkspaceRoot()} className={`${primaryButton} shrink-0`}>Connect folder</button>
          </div>
        </Dialog>
      )}

      {detailAsset && (
        <Dialog title={detailAsset.name} onClose={() => setDetailAsset(null)}>
          <div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-[#0b0f17] text-[13px] text-[#cbd5e1]">
            {detailPreviewLoading ? 'Loading preview…' : detailPreviewError ? <span className="p-4 text-center">{detailPreviewError}</span> : detailAsset.type === 'image' && detailPreviewUrl ? <img src={apiUrl(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/${encodeURIComponent(detailAsset.id)}/preview/content`)} alt={detailAsset.name} onLoad={() => detailPreviewRetryKeys.current.delete(`${activeWorkspaceId}:${detailAsset.id}`)} onError={() => void refreshDetailPreview(detailAsset)} className="h-full w-full object-contain" /> : detailAsset.type === 'video' && detailPreviewUrl ? <video src={apiUrl(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/${encodeURIComponent(detailAsset.id)}/preview/content`)} controls playsInline preload="metadata" onLoadedData={() => detailPreviewRetryKeys.current.delete(`${activeWorkspaceId}:${detailAsset.id}`)} onError={() => void refreshDetailPreview(detailAsset)} className="h-full w-full object-contain" /> : typeLabels[detailAsset.type] ?? 'File'}
          </div>
          <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-[13px]">
            <dt className="text-muted">Folder</dt><dd className="text-ink">{detailAsset.folder || 'Main folder'}</dd>
            <dt className="text-muted">Size</dt><dd className="tabular-nums text-ink">{formatSize(detailAsset.fileSizeMb)}</dd>
            <dt className="text-muted">File type</dt><dd className="break-words text-ink">{detailAsset.mimeType || 'Unknown'}</dd>
            {metadata?.status != null && <><dt className="text-muted">Status</dt><dd className="text-ink">{String(metadata.status)}</dd></>}
            <dt className="text-muted">File ID</dt><dd className="break-all text-ink">{detailAsset.id}</dd>
          </dl>
          <div className="mt-5 border-t border-line pt-4">
            <label htmlFor="media-attach" className="mb-1 block text-[13px] font-medium text-ink">Attach to content</label>
            <div className="flex gap-2">
              <select id="media-attach" value={attachContentId} onChange={(e) => setAttachContentId(e.target.value)} className={`${fieldClass} min-w-0 flex-1`}>
                {contents.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              <button type="button" onClick={() => void attachAsset()} className={`${secondaryButton} shrink-0`}>Attach file</button>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => void deleteAsset()} className="rounded-lg px-2 py-2 text-[13px] font-semibold text-rose-700 hover:bg-rose-50">Delete file</button>
            <div className="flex gap-2">
              <button type="button" disabled={!detailPreviewUrl} onClick={() => detailPreviewUrl && handleCopyUrl(detailPreviewUrl)} className={secondaryButton}>Copy link</button>
              <button type="button" onClick={() => { const asset = detailAsset; setDetailAsset(null); void openPreview(asset); }} className={secondaryButton}>Open preview</button>
            </div>
          </div>
        </Dialog>
      )}

      {previewAsset && (
        <Dialog title={previewAsset.name} onClose={() => { setPreviewAsset(null); setPreviewUrl(''); }}>
          <div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-[#0b0f17] text-[13px] text-[#cbd5e1]">
            {previewLoading ? 'Loading preview…' : previewError ? <span className="p-4 text-center">{previewError}</span> : previewUrl && previewAsset.type === 'image' ? <img src={apiUrl(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/${encodeURIComponent(previewAsset.id)}/preview/content`)} alt={previewAsset.name} className="h-full w-full object-contain" /> : previewUrl && previewAsset.type === 'audio' ? <audio src={previewUrl} controls className="w-[90%]" /> : previewUrl && previewAsset.type === 'video' ? <video src={apiUrl(`/workspaces/${encodeURIComponent(activeWorkspaceId)}/media/${encodeURIComponent(previewAsset.id)}/preview/content`)} controls className="h-full w-full" /> : previewUrl ? <a href={previewUrl} target="_blank" rel="noreferrer" className="text-primary underline">Open document</a> : null}
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="truncate text-[13px] text-muted">{previewAsset.mimeType}</span>
            <button type="button" disabled={!previewUrl} onClick={() => previewUrl && handleCopyUrl(previewUrl)} className={secondaryButton}>Copy link</button>
          </div>
        </Dialog>
      )}
    </div>
  );
};

const FolderPicker: React.FC<{
  rootLabel: string;
  path: CdnFolder[];
  folders: CdnFolder[];
  loading: boolean;
  error: string;
  onRoot: () => void;
  onCrumb: (index: number) => void;
  onOpen: (folder: CdnFolder) => void;
  onRetry: () => void;
}> = ({ rootLabel, path, folders, loading, error, onRoot, onCrumb, onOpen, onRetry }) => (
  <div className="rounded-lg border border-line p-2 text-[13px]">
    <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1.5 px-2 py-1">
      <button type="button" onClick={onRoot} className={crumbClass}>{rootLabel}</button>
      {path.map((folder, index) => (
        <React.Fragment key={folder.id}>
          <span className="text-subtle">/</span>
          <button type="button" onClick={() => onCrumb(index)} className={crumbClass}>{folder.name}</button>
        </React.Fragment>
      ))}
    </nav>
    {loading ? <p className="p-2 text-muted">Loading folders…</p>
      : error ? <p role="alert" className="p-2 text-rose-700">{error}<button type="button" onClick={onRetry} className="ml-2 font-semibold underline">Try again</button></p>
        : folders.length === 0 ? <p className="p-2 text-muted">No folders inside this one.</p>
          : (
            <ul className="max-h-60 overflow-y-auto">
              {folders.map((folder) => (
                <li key={folder.id}>
                  <button type="button" onClick={() => onOpen(folder)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left font-medium text-ink hover:bg-chip">
                    <Folder className="h-4 w-4 shrink-0 text-muted" /><span className="truncate">{folder.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
  </div>
);
