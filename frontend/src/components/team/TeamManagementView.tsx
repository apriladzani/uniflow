import React, { useEffect, useState } from 'react';
import { useCMS } from '../../context/CMSContext';
import { ApiError } from '../../api/client';
import { Member } from '../../types/cms';
import { Avatar, Dialog, PageHeader, linkButton, primaryButton, secondaryButton } from '../ui/Page';

export const TeamManagementView: React.FC = () => {
  const {
    members,
    addMember,
    updateMember,
    toggleMemberActive,
    contents,
    debtSummaries,
    membersLoading,
    membersLoadError,
    canManageMembers,
    searchMemberCandidates,
    getAssignableMemberRoles,
  } = useCMS();

  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [usernameQuery, setUsernameQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<{ id: string; username: string; name: string; avatar: string } | null>(null);
  const [candidateResults, setCandidateResults] = useState<Array<{ id: string; username: string; name: string; avatar: string }>>([]);
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [roles, setRoles] = useState<Array<{ id: string; role_key: string; name: string }>>([]);
  const [roleId, setRoleId] = useState('');
  const [weeklyTarget, setWeeklyTarget] = useState(2);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const handleOpenAdd = () => {
    setUsernameQuery('');
    setSelectedUser(null);
    setCandidateResults([]);
    setRoles([]);
    setRoleId('');
    setWeeklyTarget(2);
    setEditingMember(null);
    setFormError('');
    setShowAddModal(true);
  };

  const handleOpenEdit = (member: Member) => {
    setEditingMember(member);
    setSelectedUser(null);
    setRoleId(member.roleId || '');
    setWeeklyTarget(member.weeklyTarget || 2);
    setFormError('');
    setShowAddModal(true);
  };

  useEffect(() => {
    if (!showAddModal) return;
    let cancelled = false;
    getAssignableMemberRoles().then((availableRoles) => {
      if (cancelled) return;
      setRoles(availableRoles);
      setRoleId((current) => current || editingMember?.roleId || availableRoles.find((item) => item.role_key === 'member')?.id || availableRoles[0]?.id || '');
    }).catch((error) => {
      if (!cancelled) setFormError(error instanceof ApiError ? error.message : 'Workspace roles could not be loaded.');
    });
    return () => { cancelled = true; };
  }, [showAddModal, editingMember, getAssignableMemberRoles]);

  useEffect(() => {
    if (!showAddModal || editingMember || usernameQuery.trim().length < 2) {
      setCandidateResults([]);
      setCandidateLoading(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setCandidateLoading(true);
      searchMemberCandidates(usernameQuery).then((users) => {
        if (!cancelled) setCandidateResults(users);
      }).catch((error) => {
        if (!cancelled) setFormError(error instanceof ApiError ? error.message : 'User search is unavailable.');
      }).finally(() => {
        if (!cancelled) setCandidateLoading(false);
      });
    }, 250);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [showAddModal, editingMember, usernameQuery, searchMemberCandidates]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!roleId || (!editingMember && !selectedUser)) {
      setFormError('Choose a person and a role.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      if (editingMember) {
        await updateMember(editingMember.id, { roleId, weeklyTarget: Number(weeklyTarget) });
      } else if (selectedUser) {
        await addMember({ userId: selectedUser.id, roleId, weeklyTarget: Number(weeklyTarget) });
      }
      setShowAddModal(false);
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'Member could not be saved.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeCount = members.filter((member) => member.active).length;
  const fieldClass = 'w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink';

  const avatar = (person: { name: string; avatar?: string }) => <Avatar name={person.name} src={person.avatar} />;

  return (
    <div className="space-y-5">
      <PageHeader title="Team" detail={!membersLoading && !membersLoadError ? `${activeCount} active of ${members.length} ${members.length === 1 ? 'member' : 'members'}` : undefined}>
        {canManageMembers && <button type="button" onClick={handleOpenAdd} className={primaryButton}>Add member</button>}
      </PageHeader>

      {!membersLoading && !membersLoadError && !canManageMembers && <p className="text-sm text-muted">Only the workspace owner can manage members.</p>}
      {membersLoading && <p role="status" className="text-sm text-muted">Loading members…</p>}
      {!membersLoading && membersLoadError && <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{membersLoadError}</p>}
      {!membersLoading && !membersLoadError && members.length === 0 && <p className="rounded-xl bg-surface shadow-card px-5 py-8 text-sm text-muted">No members in this workspace yet. Add someone who already has an account.</p>}

      {members.length > 0 && (
        <div className="relative overflow-x-auto rounded-xl bg-surface shadow-card">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[13px] text-muted">
                <th className="px-5 py-3 font-medium">Member</th>
                <th className="px-3 py-3 font-medium">Role</th>
                <th className="px-3 py-3 text-right font-medium">Weekly target</th>
                <th className="px-3 py-3 text-right font-medium">Credits, all time</th>
                <th className="px-3 py-3 text-right font-medium">Debt</th>
                <th className="px-3 py-3 text-right font-medium">Open content</th>
                {canManageMembers && <th className="px-5 py-3"><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {members.map((member) => {
                const summary = debtSummaries.find((s) => s.memberId === member.id);
                const openContents = contents.filter((c) => c.status !== 'Published' && (c.picId === member.id || c.contributorIds.includes(member.id)));
                const debt = summary?.currentDebt || 0;
                return (
                  <tr key={member.id}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        {avatar(member)}
                        <div className="min-w-0">
                          <span className="block font-medium text-ink">{member.name}</span>
                          <span className="block text-[13px] text-muted">{member.username && `@${member.username}`}{!member.active && `${member.username ? ', ' : ''}inactive`}</span>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-ink">{member.role}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-ink">{member.weeklyTarget}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-ink">{summary?.eligibleCredits || 0}</td>
                    <td className={`px-3 py-3 text-right tabular-nums ${debt > 0 ? 'font-medium text-rose-700' : 'text-ink'}`}>{debt}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-ink" title={openContents.map((c) => c.title).join('\n') || undefined}>{openContents.length}</td>
                    {canManageMembers && <td className="whitespace-nowrap px-5 py-3 text-right">
                      <button type="button" onClick={() => handleOpenEdit(member)} aria-label={`Edit ${member.name}`} className={linkButton}>Edit</button>
                      <button type="button" onClick={() => { void toggleMemberActive(member.id); }} aria-label={`${member.active ? 'Deactivate' : 'Activate'} ${member.name}`} className={`${linkButton} ml-4`}>
                        {member.active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showAddModal && (
        <Dialog title={editingMember ? 'Edit member' : 'Add member'} onClose={() => setShowAddModal(false)}>
          <form onSubmit={handleSubmit} className="space-y-4">
            {editingMember ? (
              <div className="flex items-center gap-3">
                {avatar(editingMember)}
                <div className="min-w-0"><div className="truncate text-sm font-medium text-ink">{editingMember.name}</div><div className="text-[13px] text-muted">@{editingMember.username}</div></div>
              </div>
            ) : selectedUser ? (
              <div className="flex items-center gap-3 rounded-lg bg-chip p-3">
                {avatar(selectedUser)}
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-ink">{selectedUser.name}</div><div className="text-[13px] text-muted">@{selectedUser.username}</div></div>
                <button type="button" onClick={() => { setSelectedUser(null); setUsernameQuery(''); }} className={linkButton}>Change</button>
              </div>
            ) : (
              <div>
                <label htmlFor="member-username" className="mb-1 block text-[13px] font-medium text-ink">Username</label>
                <input id="member-username" type="search" value={usernameQuery} onChange={(event) => { setUsernameQuery(event.target.value); setFormError(''); }} placeholder="Search by username" autoComplete="off" className={fieldClass} />
                <p className="mt-1 text-[13px] text-muted">
                  {usernameQuery.trim().length < 2 ? 'The person needs an account first. Type at least 2 letters.' : candidateLoading ? 'Searching…' : candidateResults.length === 0 ? 'No matching account.' : 'Choose a person:'}
                </p>
                {candidateResults.length > 0 && (
                  <ul className="mt-1 max-h-52 overflow-y-auto rounded-lg border border-line p-1">
                    {candidateResults.map((user) => (
                      <li key={user.id}>
                        <button type="button" onClick={() => { setSelectedUser(user); setUsernameQuery(''); setCandidateResults([]); }} className="flex w-full items-center gap-3 rounded-md p-2 text-left hover:bg-chip">
                          {avatar(user)}
                          <span className="min-w-0"><span className="block truncate text-sm font-medium text-ink">{user.name}</span><span className="block truncate text-[13px] text-muted">@{user.username}</span></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div>
              <label htmlFor="member-role" className="mb-1 block text-[13px] font-medium text-ink">Role</label>
              <select id="member-role" value={roleId} onChange={(event) => setRoleId(event.target.value)} required disabled={roles.length === 0} className={fieldClass}>
                {roles.length === 0 && <option value="">No roles available</option>}
                {roles.map((availableRole) => <option key={availableRole.id} value={availableRole.id}>{availableRole.name}</option>)}
              </select>
            </div>

            <div>
              <label htmlFor="member-target" className="mb-1 block text-[13px] font-medium text-ink">Weekly target, in credits</label>
              <input id="member-target" type="number" min="1" max="10" value={weeklyTarget} onChange={(event) => setWeeklyTarget(Number(event.target.value))} className={fieldClass} />
            </div>

            {formError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-[13px] text-rose-700">{formError}</p>}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowAddModal(false)} className={secondaryButton}>Cancel</button>
              <button type="submit" disabled={submitting || roles.length === 0} className={primaryButton}>{submitting ? 'Saving…' : editingMember ? 'Save member' : 'Add member'}</button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
};
