import { ChevronLeft, LayoutDashboard, Plus, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { ApiError, changeTeamMemberRole, collectTeamPages, deleteTeam, getTeam, listTeamMembers, removeTeamMember, transferTeamOwnership } from './user-team-api';
import type { TeamMember, TeamMembership } from './user-team-api';
import { InviteTeammateForm } from './WorkspaceInvitations';
import { Avatar, RoleBadge, teamsPath, WorkspaceDialog } from './workspace-ui';
import type { OpenLink, TeamView } from './workspace-ui';

type Confirmation = { type: 'remove' | 'transfer'; member: TeamMember } | { type: 'delete' };
type TeamAction = Confirmation | { type: 'role'; member: TeamMember; role: 'LEADER' | 'MEMBER' };

function ConfirmTeamAction({ action, teamName, onCancel, onConfirm }: {
  action: Confirmation;
  teamName: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [name, setName] = useState('');
  const memberName = action.type === 'delete' ? '' : action.member.displayName || action.member.username;
  const title = { delete: 'Delete team', remove: 'Remove member', transfer: 'Transfer ownership' }[action.type];
  const message = {
    delete: `Delete ${teamName}? Members will immediately lose access to the team.`,
    remove: `Remove ${memberName} from ${teamName}? They will lose access to the team.`,
    transfer: `Transfer ownership of ${teamName} to ${memberName}? Your role will become Member.`,
  }[action.type];
  const deleting = action.type === 'delete';

  return (
    <WorkspaceDialog title={title} onClose={onCancel}>
      <form className="grid gap-4" onSubmit={event => {
        event.preventDefault();
        if (!deleting || name === teamName) onConfirm();
      }}>
        <p className="break-words text-sm text-app-secondary">{message}</p>
        {deleting && (
          <label className="grid gap-2 text-sm font-semibold">
            Type the team name to confirm
            <input className="workspace-input font-normal" value={name} onChange={event => setName(event.target.value)}
              autoFocus autoComplete="off" required />
          </label>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button className="workspace-button" type="button" onClick={onCancel} autoFocus={!deleting}>Cancel</button>
          <button className={`workspace-button ${action.type === 'transfer' ? 'workspace-button-primary' : 'team-danger-button'}`}
            type="submit" disabled={deleting && name !== teamName}>{title}</button>
        </div>
      </form>
    </WorkspaceDialog>
  );
}

function TeamBoard({ provisioning }: { provisioning: boolean }) {
  if (!provisioning) {
    return (
      <section className="team-board-empty">
        <span className="team-board-empty-icon"><LayoutDashboard size={21} aria-hidden="true" /></span>
        <h2 className="font-semibold">Board tasks are unavailable</h2>
        <p className="text-sm text-app-muted">This workspace can’t load tasks yet.</p>
      </section>
    );
  }

  return (
    <section aria-busy="true">
      <p role="status" className="mb-3 text-sm text-app-muted">Setting up your task board…</p>
      <div className="team-board-columns" aria-hidden="true">
        {[0, 1, 2, 3].map(column => (
          <div key={column} className="team-board-skeleton">
            <span className="block h-3 w-24 rounded bg-app-outline" />
            <span className="block h-16 rounded-lg bg-surface" />
            <span className="block h-16 rounded-lg bg-surface" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function TeamDetails({ accessToken, teamId, view, userId, openLink, onUpdate, onDelete }: {
  accessToken: string;
  teamId: string;
  view: TeamView;
  userId: string;
  openLink: OpenLink;
  onUpdate: (team: TeamMembership, memberCount?: number) => void;
  onDelete: (teamId: string) => void;
}) {
  const [membership, setMembership] = useState<TeamMembership>();
  const [members, setMembers] = useState<TeamMember[]>();
  const [revision, setRevision] = useState(0);
  const [teamError, setTeamError] = useState('');
  const [membersError, setMembersError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const actionRunning = useRef(false);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [inviting, setInviting] = useState(false);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setTeamError('');
    setMembersError('');
    void getTeam(accessToken, teamId).then(current => {
      if (!signal.aborted) {
        setMembership(current);
        onUpdate(current);
      }
      return collectTeamPages(page => listTeamMembers(accessToken, teamId, page, 100), signal).then(roster => {
        if (!signal.aborted) {
          setMembers(roster);
          onUpdate(current, roster.length);
        }
      }).catch(error => {
        if (!signal.aborted) setMembersError(error instanceof Error ? error.message : 'Could not load team members.');
      });
    }).catch(error => {
      if (!signal.aborted) {
        setMembership(undefined);
        setMembers(undefined);
        setTeamError(error instanceof Error ? error.message : 'Could not load the team.');
      }
    });
    return () => controller.abort();
  }, [accessToken, onUpdate, revision, teamId]);

  const provisioning = membership?.team.boardProvisioningStatus === 'PENDING';
  useEffect(() => {
    if (!provisioning || view !== 'board') return;
    let active = true;
    let timer: number;
    async function poll() {
      try {
        const current = await getTeam(accessToken, teamId);
        if (!active) return;
        setMembership(current);
        onUpdate(current);
        if (current.team.boardProvisioningStatus === 'READY') return;
      } catch (error) {
        if (!active) return;
        if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
          setMembership(undefined);
          setTeamError(error.message);
          return;
        }
      }
      timer = window.setTimeout(() => void poll(), 4000);
    }
    timer = window.setTimeout(() => void poll(), 4000);
    return () => { active = false; window.clearTimeout(timer); };
  }, [accessToken, onUpdate, provisioning, teamId, view]);

  useEffect(() => {
    setConfirmation(undefined);
    setInviting(false);
    setSearch('');
  }, [view]);

  const breadcrumb = (
    <a className="team-breadcrumb" href={teamsPath} onClick={event => openLink(event, teamsPath)}>
      <ChevronLeft size={15} aria-hidden="true" /> All teams
    </a>
  );

  if (!membership) {
    return (
      <div className="grid justify-items-start gap-3">
        {breadcrumb}
        {teamError ? (
          <>
            <p role="alert" className="text-sm text-error">{teamError}</p>
            <button type="button" className="workspace-button" onClick={() => setRevision(count => count + 1)}>Retry loading team</button>
          </>
        ) : <p role="status" className="text-sm text-app-muted">Loading team…</p>}
      </div>
    );
  }

  const { team, role } = membership;
  const isOwner = role === 'OWNER';

  async function runAction(action: TeamAction) {
    if (actionRunning.current) return;
    actionRunning.current = true;
    setPending(true);
    setActionError('');
    setNotice('');
    try {
      switch (action.type) {
        case 'role':
          await changeTeamMemberRole(accessToken, team.id, action.member.userId, action.role);
          setNotice(action.role === 'LEADER' ? 'Leader appointed.' : 'Leader returned to the Member role.');
          break;
        case 'transfer':
          await transferTeamOwnership(accessToken, team.id, action.member.userId);
          setMembership({ team, role: 'MEMBER' });
          onUpdate({ team, role: 'MEMBER' });
          setNotice('Ownership transferred. Your role is now Member.');
          break;
        case 'remove':
          await removeTeamMember(accessToken, team.id, action.member.userId);
          setNotice('Member removed from the team.');
          break;
        case 'delete':
          await deleteTeam(accessToken, team.id);
          onDelete(team.id);
          return;
      }
      setRevision(count => count + 1);
    } catch (error) {
      setActionError(error instanceof ApiError && error.code === 'TASK_CHECK_UNAVAILABLE'
        ? 'Try again when Task Service can check the member’s active assignments.'
        : error instanceof Error ? error.message : 'Could not update the team.');
    } finally {
      actionRunning.current = false;
      setPending(false);
    }
  }

  const query = search.trim().toLocaleLowerCase();
  const matchingMembers = members?.filter(member =>
    member.username.toLocaleLowerCase().includes(query) || member.displayName?.toLocaleLowerCase().includes(query),
  );
  const hasLeader = members?.some(member => member.role === 'LEADER');

  return (
    <article className="grid min-w-0 gap-6">
      <header className="team-page-header">
        {breadcrumb}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 break-words text-2xl font-bold tracking-tight sm:text-3xl">{team.name}</h1>
          <RoleBadge role={role} />
        </div>
      </header>
      {notice && <p role="status" className="team-toast">{notice}</p>}
      {actionError && <p role="alert" className="text-sm text-error">{actionError}</p>}
      {view === 'board' && <TeamBoard provisioning={provisioning} />}
      {view === 'members' && (
        <section aria-label="Members" className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="team-search">
              <Search size={16} aria-hidden="true" />
              <span className="sr-only">Find a member</span>
              <input className="workspace-input" type="search" placeholder="Find a member" value={search}
                onChange={event => setSearch(event.target.value)} />
            </label>
            {(isOwner || role === 'LEADER') && (
              <button className="workspace-button workspace-button-primary" type="button" onClick={() => setInviting(true)}>
                <Plus size={16} aria-hidden="true" /> Invite member
              </button>
            )}
          </div>
          {membersError && (
            <div className="flex flex-wrap items-center gap-3">
              <p role="alert" className="text-sm text-error">{membersError}</p>
              <button type="button" className="workspace-button" onClick={() => setRevision(count => count + 1)}>Retry loading members</button>
            </div>
          )}
          {!members && !membersError && <p role="status" className="text-sm text-app-muted">Loading members…</p>}
          {matchingMembers?.length === 0 && <p className="text-sm text-app-muted">No members match your search.</p>}
          {Boolean(matchingMembers?.length) && (
            <ul className="workspace-surface divide-y divide-app-border">
              {matchingMembers?.map(member => {
                const name = member.displayName || member.username;
                const manageRole = isOwner && member.role !== 'OWNER';
                const canRemove = manageRole || (role === 'LEADER' && member.role === 'MEMBER');
                return (
                  <li key={member.userId} className="team-member-row">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <Avatar name={name} person />
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold">{name}
                          {member.userId === userId && <span className="ml-1 font-normal text-app-muted">(you)</span>}
                        </p>
                        <p className="text-xs text-app-muted">Active</p>
                      </div>
                    </div>
                    <RoleBadge role={member.role} />
                    {(manageRole || canRemove) && (
                      <div className="team-member-actions">
                        {manageRole && (
                          <>
                            <button className="workspace-button" type="button"
                              disabled={pending || Boolean(membersError) || (member.role === 'MEMBER' && hasLeader)}
                              onClick={() => void runAction({ type: 'role', member, role: member.role === 'LEADER' ? 'MEMBER' : 'LEADER' })}>
                              {member.role === 'LEADER' ? 'Demote leader' : 'Make leader'}
                            </button>
                            <button className="workspace-button" type="button" disabled={pending || Boolean(membersError)}
                              onClick={() => setConfirmation({ type: 'transfer', member })}>Transfer ownership</button>
                          </>
                        )}
                        {canRemove && <button className="workspace-button text-error" type="button" disabled={pending || Boolean(membersError)}
                          onClick={() => setConfirmation({ type: 'remove', member })}>Remove member</button>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
      {view === 'settings' && (
        <section aria-label="Settings" className="grid max-w-4xl gap-6">
          <div className="workspace-surface team-settings-row">
            <div>
              <label htmlFor="team-setting-name" className="text-sm font-semibold">Team name</label>
              <p className="mt-1 text-sm text-app-muted" id="team-name-hint">
                {isOwner ? 'Team renaming is unavailable.' : 'Only owners can rename the team.'}
              </p>
            </div>
            <input id="team-setting-name" aria-describedby="team-name-hint" className="workspace-input" value={team.name} disabled />
          </div>
          {isOwner && (
            <div className="team-settings-row team-danger-zone">
              <div>
                <h2 className="text-sm font-semibold">Delete this team</h2>
                <p className="mt-1 text-sm text-app-muted">Members will lose access to this team.</p>
              </div>
              <button type="button" className="workspace-button team-danger-button justify-self-start" disabled={pending}
                onClick={() => setConfirmation({ type: 'delete' })}>Delete team</button>
            </div>
          )}
        </section>
      )}
      {inviting && (
        <InviteTeammateForm accessToken={accessToken} teamId={team.id} onClose={() => setInviting(false)}
          onSent={target => { setInviting(false); setNotice(`Invite sent to ${target}.`); }} />
      )}
      {confirmation && (
        <ConfirmTeamAction action={confirmation} teamName={team.name} onCancel={() => setConfirmation(undefined)}
          onConfirm={() => { setConfirmation(undefined); void runAction(confirmation); }} />
      )}
    </article>
  );
}
