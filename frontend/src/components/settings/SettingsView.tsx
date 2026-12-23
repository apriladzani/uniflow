import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react';
import { useCMS } from '../../context/CMSContext';
import { api } from '../../api/client';
import { AiProviderId, PlatformType } from '../../types/cms';
import { PageHeader, Panel, Segmented, field, fieldLabel, linkButton, primaryButton, secondaryButton } from '../ui/Page';
import { AiProvidersPanel } from './AiProvidersPanel';
import { WorkspacePhoto } from './WorkspacePhoto';

type SectionId = 'general' | 'pillars' | 'platforms' | 'targets' | 'permissions' | 'cdn' | 'ai';

interface RoleRow {
  id: string;
  key: string;
  name: string;
  locked: boolean;
  permissions: string[];
}

const ALL_PLATFORMS: PlatformType[] = ['Instagram', 'TikTok', 'YouTube', 'LinkedIn', 'X (Twitter)'];

const AI_MODELS: { id: string; label: string; note: string }[] = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: 'Best quality. $4 in, $20 out per 1M tokens' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', note: 'Balanced. $2 in, $10 out per 1M tokens' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: 'Fastest and cheapest. $0.10 in, $0.50 out per 1M tokens' },
];

const GEMINI_MODELS: { id: string; label: string; note?: string }[] = [
  { id: 'gemini-helium', label: 'Gemini Helium', note: 'Recommended by Google for new projects' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite' },
];

const PERMISSION_LABELS: Record<string, { label: string; hint: string }> = {
  'content.read': { label: 'View content', hint: 'See plans, calendar, storyboards' },
  'content.write': { label: 'Create and edit content', hint: 'Plans, scenes, tasks' },
  'media.manage': { label: 'Manage media', hint: 'Upload and delete files' },
  'reviews.manage': { label: 'Review content', hint: 'Approve or ask for changes' },
  'publishing.manage': { label: 'Publish content', hint: 'Mark content as published' },
  'members.manage': { label: 'Manage team', hint: 'Invite members, set roles and targets' },
  'settings.manage': { label: 'Manage settings', hint: 'Everything on this page' },
  'workspace.manage': { label: 'Own workspace', hint: 'Owner only' },
};

const COMMON_TIMEZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'Asia/Singapore', 'Asia/Kuala_Lumpur', 'Asia/Tokyo', 'Europe/London', 'America/New_York', 'UTC'];

const help = 'mt-1 text-[13px] text-muted';
const iconButton = 'rounded-md p-2 text-muted transition-colors hover:bg-chip hover:text-ink disabled:opacity-30';

function isValidTimezone(value: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const SettingsView: React.FC = () => {
  const {
    settings, settingsCanManage: canManage, settingsLoading, updateSettings, resetSettings,
    activeWorkspaceId, currentWorkspace, members, showToast, setActiveTab,
  } = useCMS();

  const [activeSection, setActiveSection] = useState<SectionId>('general');
  const [saving, setSaving] = useState(false);

  // General
  const [orgName, setOrgName] = useState(settings.organizationName);
  const savedDescription = currentWorkspace?.description ?? '';
  const [description, setDescription] = useState(savedDescription);
  const [timezone, setTimezone] = useState(settings.timezone);
  const [productionCycle, setProductionCycle] = useState(settings.productionCycle);
  // Pillars
  const [newPillar, setNewPillar] = useState('');
  const [editingPillar, setEditingPillar] = useState<{ index: number; value: string } | null>(null);
  // Targets
  const [weeklyTarget, setWeeklyTarget] = useState(settings.defaultWeeklyTarget);
  const [applyToMembers, setApplyToMembers] = useState(false);
  // AI
  const [aiProvider, setAiProvider] = useState<AiProviderId>(settings.aiProvider);
  const [aiModel, setAiModel] = useState(settings.aiModel);
  const [geminiModel, setGeminiModel] = useState(settings.geminiModel);
  const [aiTone, setAiTone] = useState(settings.aiDefaultTone);
  // Roles
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [permissionKeys, setPermissionKeys] = useState<string[]>([]);
  const [currentRoleId, setCurrentRoleId] = useState('');
  const [rolesLoading, setRolesLoading] = useState(false);
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  // CDN
  const [cdnFolder, setCdnFolder] = useState<{ id: string; name: string } | null>(null);
  const [cdnLoading, setCdnLoading] = useState(false);

  // Keep the form drafts in sync whenever fresh settings arrive from the server.
  useEffect(() => {
    setOrgName(settings.organizationName);
    setTimezone(settings.timezone);
    setProductionCycle(settings.productionCycle);
    setWeeklyTarget(settings.defaultWeeklyTarget);
    setAiProvider(settings.aiProvider);
    setAiModel(settings.aiModel);
    setGeminiModel(settings.geminiModel);
    setAiTone(settings.aiDefaultTone);
    setEditingPillar(null);
  }, [settings]);

  useEffect(() => { setDescription(savedDescription); }, [activeWorkspaceId, savedDescription]);

  const workspacePath = '/workspaces/' + encodeURIComponent(activeWorkspaceId);

  const loadRoles = async () => {
    if (!activeWorkspaceId) return;
    setRolesLoading(true);
    try {
      const result = await api<{ roles: RoleRow[]; permissions: string[]; currentRoleId: string }>(workspacePath + '/settings/roles');
      setRoles(result.roles);
      setPermissionKeys(result.permissions);
      setCurrentRoleId(result.currentRoleId);
    } catch (error) {
      showToast('error', 'Roles could not be loaded', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setRolesLoading(false);
    }
  };

  const loadCdn = async () => {
    if (!activeWorkspaceId) return;
    setCdnLoading(true);
    try {
      const result = await api<{ folder: { id: string; name: string } | null }>(workspacePath + '/media/cdn-root');
      setCdnFolder(result.folder);
    } catch {
      setCdnFolder(null);
    } finally {
      setCdnLoading(false);
    }
  };

  // Load only when the tab or workspace changes; the loaders are recreated every render.
  useEffect(() => {
    if (activeSection === 'permissions') void loadRoles();
    if (activeSection === 'cdn') void loadCdn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSection, activeWorkspaceId]);

  const save = async (updates: Parameters<typeof updateSettings>[0]) => {
    setSaving(true);
    try {
      return await updateSettings(updates);
    } finally {
      setSaving(false);
    }
  };

  const localTimePreview = useMemo(() => {
    if (!isValidTimezone(timezone)) return null;
    return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  }, [timezone]);

  // ---- General ----
  const generalDirty = description.trim() !== savedDescription || orgName !== settings.organizationName || timezone !== settings.timezone || productionCycle !== settings.productionCycle;
  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (orgName.trim().length < 2) {
      showToast('error', 'Name too short', 'The workspace name must be at least 2 characters.');
      return;
    }
    if (!isValidTimezone(timezone.trim())) {
      showToast('error', 'Invalid timezone', 'Use a name like Asia/Jakarta.');
      return;
    }
    await save({ organizationName: orgName.trim(), description: description.trim(), timezone: timezone.trim(), productionCycle: productionCycle.trim() });
  };

  // ---- Pillars ----
  const pillarExists = (value: string, exceptIndex = -1) =>
    settings.contentPillars.some((pillar, index) => index !== exceptIndex && pillar.toLowerCase() === value.toLowerCase());

  const handleAddPillar = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = newPillar.trim();
    if (!value) return;
    if (pillarExists(value)) {
      showToast('warning', 'Pillar already exists', 'Choose a different name.');
      return;
    }
    if (await save({ contentPillars: [...settings.contentPillars, value] })) setNewPillar('');
  };

  const handleRenamePillar = async () => {
    if (!editingPillar) return;
    const value = editingPillar.value.trim();
    if (!value || value === settings.contentPillars[editingPillar.index]) {
      setEditingPillar(null);
      return;
    }
    if (pillarExists(value, editingPillar.index)) {
      showToast('warning', 'Pillar already exists', 'Choose a different name.');
      return;
    }
    await save({ contentPillars: settings.contentPillars.map((pillar, index) => (index === editingPillar.index ? value : pillar)) });
  };

  const handleMovePillar = (index: number, direction: -1 | 1) => {
    const next = [...settings.contentPillars];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    void save({ contentPillars: next });
  };

  const handleDeletePillar = async (pillar: string) => {
    if (settings.contentPillars.length <= 1) {
      showToast('error', 'Pillar not deleted', 'Keep at least 1 content pillar.');
      return;
    }
    if (!confirm(`Delete the "${pillar}" pillar? Existing content keeps its current pillar label.`)) return;
    await save({ contentPillars: settings.contentPillars.filter((p) => p !== pillar) });
  };

  // ---- Platforms ----
  const handleTogglePlatform = (platform: PlatformType) => {
    const active = settings.platforms.includes(platform);
    if (active && settings.platforms.length <= 1) {
      showToast('error', 'Platform not removed', 'Keep at least 1 platform.');
      return;
    }
    const next = active ? settings.platforms.filter((p) => p !== platform) : [...settings.platforms, platform];
    void save({ platforms: next });
  };

  // ---- Targets ----
  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    if (applyToMembers && !confirm(`Set the weekly target of all ${members.filter((m) => m.active).length} active members to ${weeklyTarget}?`)) return;
    if (await save({ defaultWeeklyTarget: weeklyTarget, applyWeeklyTargetToMembers: applyToMembers })) setApplyToMembers(false);
  };

  // ---- Roles ----
  const handleTogglePermission = async (role: RoleRow, permission: string) => {
    const has = role.permissions.includes(permission);
    let next = has ? role.permissions.filter((p) => p !== permission) : [...role.permissions, permission];
    // Every other permission requires being able to view content.
    if (permission === 'content.read' && has) next = [];
    setSavingRoleId(role.id);
    try {
      const result = await api<{ roles: RoleRow[] }>(workspacePath + '/settings/roles/' + encodeURIComponent(role.id) + '/permissions', {
        method: 'PUT',
        body: JSON.stringify({ permissions: next }),
      });
      setRoles(result.roles);
      showToast('success', 'Permissions updated', `${role.name}: ${PERMISSION_LABELS[permission]?.label || permission} ${has ? 'removed' : 'granted'}.`);
    } catch (error) {
      showToast('error', 'Permissions not updated', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSavingRoleId(null);
    }
  };

  // ---- AI ----
  const aiDirty = aiProvider !== settings.aiProvider || aiModel !== settings.aiModel || geminiModel !== settings.geminiModel || aiTone.trim() !== settings.aiDefaultTone;
  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    await save({ aiProvider, aiModel, geminiModel, aiDefaultTone: aiTone.trim() });
  };

  const sections: { value: SectionId; label: string }[] = [
    { value: 'general', label: 'General' },
    { value: 'pillars', label: 'Pillars' },
    { value: 'platforms', label: 'Platforms' },
    { value: 'targets', label: 'Weekly target' },
    { value: 'permissions', label: 'Roles' },
    { value: 'cdn', label: 'File storage' },
    { value: 'ai', label: 'AI assistant' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title="Workspace settings" detail="These settings apply to everyone in this workspace.">
        {(settingsLoading || saving) && <span role="status" className="text-[13px] text-muted">{saving ? 'Saving…' : 'Loading…'}</span>}
        <button type="button" onClick={() => setActiveTab('profile')} className={linkButton}>Edit your profile</button>
      </PageHeader>

      <Segmented<SectionId> label="Settings section" value={activeSection} options={sections} onChange={setActiveSection} />

      {!canManage && activeSection !== 'cdn' && (
        <p className="text-[13px] text-muted">Only the workspace owner can change these settings.{activeSection === 'ai' && ' Admins can still manage the API keys.'}</p>
      )}

      {activeSection === 'general' && (
        <>
          <Panel title="General">
            <form onSubmit={handleSaveGeneral} className="max-w-xl space-y-4 p-5">
              <WorkspacePhoto canManage={canManage} />
              <div>
                <label htmlFor="settings-name" className={fieldLabel}>Workspace name</label>
                <input id="settings-name" type="text" value={orgName} maxLength={160} disabled={!canManage} onChange={(e) => setOrgName(e.target.value)} className={field} />
                <p className={help}>The workspace URL stays the same.</p>
              </div>
              <div>
                <label htmlFor="settings-description" className={fieldLabel}>Description</label>
                <textarea id="settings-description" rows={3} value={description} maxLength={2000} disabled={!canManage} onChange={(e) => setDescription(e.target.value)} className={field} />
              </div>
              <div>
                <label htmlFor="settings-timezone" className={fieldLabel}>Timezone</label>
                <input id="settings-timezone" type="text" list="settings-timezones" value={timezone} disabled={!canManage} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Jakarta" className={field} />
                <datalist id="settings-timezones">
                  {COMMON_TIMEZONES.map((tz) => <option key={tz} value={tz} />)}
                </datalist>
                <p className={localTimePreview ? help : 'mt-1 text-[13px] text-rose-600'}>
                  {localTimePreview ? `Local time now: ${localTimePreview}` : 'Not a valid timezone. Use a name like Asia/Jakarta.'}
                </p>
              </div>
              <div>
                <label htmlFor="settings-cycle" className={fieldLabel}>Academic year or production cycle</label>
                <input id="settings-cycle" type="text" value={productionCycle} maxLength={160} disabled={!canManage} onChange={(e) => setProductionCycle(e.target.value)} placeholder="2026/2027 Fall Semester" className={field} />
              </div>
              {canManage && <button type="submit" disabled={!generalDirty || saving} className={primaryButton}>Save changes</button>}
            </form>
          </Panel>

          {canManage && (
            <Panel title="Reset settings">
              <div className="max-w-xl space-y-3 p-5 pt-1">
                <p className="text-sm text-muted">Sets the timezone, pillars, platforms, weekly target and AI settings back to their defaults. The workspace name, photo, description, content, members and media stay as they are.</p>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('Reset all workspace settings to their defaults?')) void resetSettings();
                  }}
                  className={`${secondaryButton} text-rose-700`}
                >
                  Reset settings
                </button>
              </div>
            </Panel>
          )}
        </>
      )}

      {activeSection === 'pillars' && (
        <Panel title="Content pillars">
          <div className="max-w-xl p-5 pt-0">
            <p className="text-[13px] text-muted">The topics you can choose when you create content.</p>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {settings.contentPillars.map((pillar, index) => (
                <li key={pillar} className="flex min-h-12 items-center justify-between gap-2 py-1.5">
                  {editingPillar?.index === index ? (
                    <form className="flex flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); void handleRenamePillar(); }}>
                      <input
                        autoFocus
                        aria-label="Pillar name"
                        value={editingPillar.value}
                        maxLength={120}
                        onChange={(e) => setEditingPillar({ index, value: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Escape') setEditingPillar(null); }}
                        className={field}
                      />
                      <button type="submit" className={primaryButton}>Save</button>
                      <button type="button" onClick={() => setEditingPillar(null)} className={secondaryButton}>Cancel</button>
                    </form>
                  ) : (
                    <>
                      <span className="min-w-0 break-words text-sm text-ink">{pillar}</span>
                      {canManage && (
                        <div className="flex shrink-0 items-center">
                          <button type="button" onClick={() => handleMovePillar(index, -1)} disabled={index === 0 || saving} className={iconButton} aria-label={`Move ${pillar} up`}><ArrowUp className="h-4 w-4" /></button>
                          <button type="button" onClick={() => handleMovePillar(index, 1)} disabled={index === settings.contentPillars.length - 1 || saving} className={iconButton} aria-label={`Move ${pillar} down`}><ArrowDown className="h-4 w-4" /></button>
                          <button type="button" onClick={() => setEditingPillar({ index, value: pillar })} className={iconButton} aria-label={`Rename ${pillar}`}><Pencil className="h-4 w-4" /></button>
                          <button type="button" onClick={() => void handleDeletePillar(pillar)} className={iconButton} aria-label={`Delete ${pillar}`}><Trash2 className="h-4 w-4" /></button>
                        </div>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
            {canManage && (
              <form onSubmit={handleAddPillar} className="mt-4">
                <label htmlFor="settings-new-pillar" className={fieldLabel}>New pillar</label>
                <div className="flex gap-2">
                  <input id="settings-new-pillar" type="text" value={newPillar} maxLength={120} onChange={(e) => setNewPillar(e.target.value)} className={field} />
                  <button type="submit" disabled={!newPillar.trim() || saving} className={`${primaryButton} shrink-0`}>Add pillar</button>
                </div>
              </form>
            )}
          </div>
        </Panel>
      )}

      {activeSection === 'platforms' && (
        <Panel title="Platforms">
          <div className="max-w-xl p-5 pt-0">
            <p className="text-[13px] text-muted">The platforms you can choose when you create content. Content you already made keeps its platform.</p>
            <div className="mt-3 divide-y divide-line border-y border-line">
              {ALL_PLATFORMS.map((platform) => (
                <label key={platform} className="flex min-h-12 items-center gap-3 text-sm text-ink">
                  <input type="checkbox" checked={settings.platforms.includes(platform)} disabled={!canManage || saving} onChange={() => handleTogglePlatform(platform)} className="h-4 w-4 accent-primary" />
                  {platform}
                </label>
              ))}
            </div>
          </div>
        </Panel>
      )}

      {activeSection === 'targets' && (
        <Panel title="Weekly target">
          <form onSubmit={handleSaveTargets} className="max-w-xl space-y-4 p-5 pt-1">
            <p className="text-sm text-muted">Each person earns 1 credit for every published piece they worked on. Credits missing at the end of a week become debt and carry over until they are made up.</p>
            <div>
              <label htmlFor="settings-target" className={fieldLabel}>Credits per person, per week</label>
              <input id="settings-target" type="number" min={1} max={10} step={0.5} value={weeklyTarget} disabled={!canManage} onChange={(e) => setWeeklyTarget(Number(e.target.value))} className={`${field} max-w-32`} />
              <p className={help}>New members start with this target. Choose 1 to 10, in steps of 0.5.</p>
            </div>
            {canManage && (
              <label className="flex cursor-pointer items-start gap-3 text-sm text-ink">
                <input type="checkbox" checked={applyToMembers} onChange={(e) => setApplyToMembers(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                <span>
                  Use this target for all active members too
                  <span className="block text-[13px] text-muted">This replaces their own targets. You can change one person's target on the Team page.</span>
                </span>
              </label>
            )}
            {canManage && (
              <button type="submit" disabled={saving || (weeklyTarget === settings.defaultWeeklyTarget && !applyToMembers)} className={primaryButton}>Save target</button>
            )}
          </form>
        </Panel>
      )}

      {activeSection === 'permissions' && (
        <Panel title="Roles and permissions" action={<button type="button" onClick={() => void loadRoles()} disabled={rolesLoading} className={linkButton}>{rolesLoading ? 'Loading…' : 'Reload'}</button>}>
          <p className="px-5 text-[13px] text-muted">Changes save right away. You can't change the Owner role or your own role. Removing “View content” removes every permission from that role.</p>
          {rolesLoading && !roles.length ? (
            <p className="p-5 text-sm text-muted">Loading roles…</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-y border-line text-[13px] text-muted">
                  <tr>
                    <th scope="col" className="px-5 py-2.5 font-medium">Permission</th>
                    {roles.map((role) => (
                      <th key={role.id} scope="col" className="whitespace-nowrap px-3 py-2.5 text-center font-medium">
                        {role.name}{role.id === currentRoleId && ' (you)'}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {permissionKeys.map((permission) => (
                    <tr key={permission}>
                      <th scope="row" className="px-5 py-2.5 font-normal">
                        <span className="block text-ink">{PERMISSION_LABELS[permission]?.label || permission}</span>
                        <span className="text-[13px] text-muted">{PERMISSION_LABELS[permission]?.hint}</span>
                      </th>
                      {roles.map((role) => {
                        const locked = !canManage || role.locked || role.id === currentRoleId || permission === 'workspace.manage';
                        const lockReason = role.locked
                          ? 'The Owner role always has full access.'
                          : role.id === currentRoleId
                            ? 'You cannot change your own role.'
                            : permission === 'workspace.manage'
                              ? 'Only the Owner role can own the workspace.'
                              : undefined;
                        return (
                          <td key={role.id} className="px-3 py-2.5 text-center">
                            <input
                              type="checkbox"
                              aria-label={`${role.name}: ${PERMISSION_LABELS[permission]?.label || permission}`}
                              checked={role.permissions.includes(permission)}
                              disabled={locked || savingRoleId === role.id}
                              title={lockReason}
                              onChange={() => void handleTogglePermission(role, permission)}
                              className="h-4 w-4 accent-primary disabled:opacity-50"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {activeSection === 'cdn' && (
        <Panel title="File storage">
          <div className="max-w-xl space-y-4 p-5 pt-1">
            <p className="text-sm text-muted">Media files for this workspace are stored on Kroombox.</p>
            <div>
              <p className="text-[13px] font-medium text-ink">Workspace folder</p>
              <p className="break-words text-sm text-muted">{cdnLoading ? 'Checking…' : cdnFolder ? cdnFolder.name : 'No folder connected yet.'}</p>
            </div>
            <button type="button" onClick={() => setActiveTab('media')} className={secondaryButton}>
              {cdnFolder ? 'Open media library' : 'Connect a folder'}
            </button>
          </div>
        </Panel>
      )}

      {activeSection === 'ai' && (
        <>
          <AiProvidersPanel settings={settings} />
          <Panel title="AI assistant">
            <form onSubmit={handleSaveAi} className="max-w-xl space-y-4 p-5 pt-1">
              <div>
                <label htmlFor="settings-ai-provider" className={fieldLabel}>Default AI provider</label>
                <select id="settings-ai-provider" value={aiProvider} disabled={!canManage} onChange={(e) => setAiProvider(e.target.value as AiProviderId)} className={field}>
                  <option value="claude">Claude</option>
                  <option value="gemini">Google Gemini</option>
                </select>
                <p className={help}>Used by the AI assistant page unless someone picks the other provider there.</p>
              </div>
              {([
                { legend: 'Claude model', name: 'ai-model', models: AI_MODELS, value: aiModel, onChange: setAiModel },
                { legend: 'Google Gemini model', name: 'gemini-model', models: GEMINI_MODELS, value: geminiModel, onChange: setGeminiModel },
              ]).map((group) => (
                <fieldset key={group.name}>
                  <legend className={fieldLabel}>{group.legend}</legend>
                  <div className="divide-y divide-line border-y border-line">
                    {group.models.map((model) => (
                      <label key={model.id} className="flex items-start gap-3 py-2.5 text-sm text-ink">
                        <input type="radio" name={group.name} checked={group.value === model.id} disabled={!canManage} onChange={() => group.onChange(model.id)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
                        <span>{model.label}{model.note && <span className="block text-[13px] text-muted">{model.note}</span>}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <div>
                <label htmlFor="settings-tone" className={fieldLabel}>Default tone</label>
                <input id="settings-tone" type="text" value={aiTone} maxLength={60} disabled={!canManage} onChange={(e) => setAiTone(e.target.value)} placeholder="Casual, student friendly" className={field} />
                <p className={help}>Used when the tone field on the AI assistant page is empty.</p>
              </div>
              {canManage && <button type="submit" disabled={saving || !aiDirty} className={primaryButton}>Save changes</button>}
            </form>
          </Panel>
        </>
      )}
    </div>
  );
};
