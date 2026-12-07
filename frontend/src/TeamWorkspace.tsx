import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import type { Session } from './auth-session';
import { NotificationBell, useInvitationInbox } from './NotificationBell';
import { TeamDirectory } from './TeamDirectory';
import { TeamistyMark } from './TeamistyBrand';
import { WorkspaceAccount } from './WorkspaceAccount';
import type { Theme } from './WorkspaceAccount';
import type { MenuName, PopoverPlacement } from './WorkspacePopover';
import { TeamDetails } from './TeamDetails';
import { useActivityInbox } from './use-activity-inbox';
import { collectTeamPages, createTeam, listTeams } from './user-team-api';
import type { TeamMembership } from './user-team-api';
import { WorkspaceRail } from './WorkspaceRail';
import { Avatar, teamPath, teamsPath, WorkspaceDialog } from './workspace-ui';
import type { OpenLink, TeamView } from './workspace-ui';

function readRoute(): { teamId: string; view: TeamView } | undefined {
  const path = window.location.pathname;
  const team = path.match(/^\/teams\/([a-f0-9-]+)(?:\/(board|members|settings))?\/?$/i);
  if (team) return { teamId: team[1], view: (team[2]?.toLowerCase() ?? 'board') as TeamView };
  const legacy = path.match(/^\/w\/([a-f0-9-]+)\/board\/?$/i);
  return legacy ? { teamId: legacy[1], view: 'board' } : undefined;
}

function CreateTeamDialog({ accessToken, onCreated, onClose }: {
  accessToken: string;
  onCreated: (team: TeamMembership) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating || !name.trim()) return;
    setCreating(true);
    setError('');
    try {
      onCreated(await createTeam(accessToken, name.trim()));
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not create the team.');
      setCreating(false);
    }
  }

  return (
    <WorkspaceDialog title="Create team" onClose={() => { if (!creating) onClose(); }}>
      <form className="grid gap-3" onSubmit={submit} aria-busy={creating}>
        <label className="grid gap-2 text-sm font-semibold">
          Team name
          <input className="workspace-input font-normal" placeholder="e.g. Design team" value={name}
            onChange={event => { setName(event.target.value); setError(''); }}
            maxLength={100} required autoFocus disabled={creating} />
        </label>
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" className="workspace-button" disabled={creating} onClick={onClose}>Cancel</button>
          <button type="submit" className="workspace-button workspace-button-primary" disabled={creating || !name.trim()}>
            {creating ? 'Creating team…' : 'Create team'}
          </button>
        </div>
      </form>
    </WorkspaceDialog>
  );
}

const themePreferenceKey = 'teamisty-theme';
const darkPreference = '(prefers-color-scheme: dark)';
const nextTheme: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };

function readTheme(): Theme {
  const theme = window.localStorage.getItem(themePreferenceKey);
  return theme === 'dark' || theme === 'light' ? theme : 'system';
}

export function TeamWorkspace({ session, signingOut, sessionError, onSignOut }: {
  session: Session;
  signingOut: boolean;
  sessionError: string;
  onSignOut: () => void;
}) {
  const { accessToken, user } = session;
  const [route, setRoute] = useState(readRoute);
  const [teams, setTeams] = useState<TeamMembership[]>();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [activeMenu, setActiveMenu] = useState<MenuName>();
  const [dialog, setDialog] = useState<'create' | 'profile'>();
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [theme, setTheme] = useState(readTheme);
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(darkPreference).matches);
  const teamId = route?.teamId;
  const activity = useActivityInbox(accessToken, activeMenu === 'notifications');
  const inbox = useInvitationInbox(accessToken, user.id, name => {
    setNotice(`Joined ${name}`);
    setRevision(count => count + 1);
  });

  useEffect(() => {
    function syncRoute() {
      const current = readRoute();
      const path = current ? teamPath(current.teamId, current.view) : teamsPath;
      if (window.location.pathname !== path) window.history.replaceState(null, '', path);
      setRoute(current);
      setNotice('');
      setDialog(undefined);
      setActiveMenu(undefined);
    }
    syncRoute();
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  useEffect(() => {
    const preference = window.matchMedia(darkPreference);
    function onChange(event: MediaQueryListEvent) { setSystemDark(event.matches); }
    preference.addEventListener('change', onChange);
    return () => preference.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoadError('');
    void collectTeamPages(page => listTeams(accessToken, page, 100, true), signal).then(result => {
      if (!signal.aborted) setTeams(result);
    }).catch(error => {
      if (!signal.aborted) setLoadError(error instanceof Error ? error.message : 'Could not load your teams.');
    });
    return () => controller.abort();
  }, [accessToken, revision]);

  const updateTeam = useCallback((membership: TeamMembership, memberCount?: number) => {
    const id = membership.team.id;
    setTeams(current => current?.some(item => item.team.id === id)
      ? current.map(item => item.team.id === id ? { ...item, ...membership } : item)
      : [...(current ?? []), membership]);
    if (memberCount !== undefined) setCounts(current => ({ ...current, [id]: memberCount }));
  }, []);

  function navigate(path: string) {
    if (window.location.pathname === path) return;
    window.history.pushState(null, '', path);
    setRoute(readRoute());
    setActiveMenu(undefined);
    setNotice('');
    setDialog(undefined);
  }

  const openLink: OpenLink = (event, path) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(path);
  };

  function teamCreated(membership: TeamMembership) {
    updateTeam(membership);
    navigate(teamPath(membership.team.id));
    setDialog(undefined);
    setNotice('Team created.');
    setRevision(count => count + 1);
  }

  function teamDeleted(id: string) {
    setTeams(current => current?.filter(item => item.team.id !== id));
    if (readRoute()?.teamId === id) navigate(teamsPath);
    setNotice('Team deleted.');
    setRevision(count => count + 1);
  }

  function cycleTheme() {
    const next = nextTheme[theme];
    window.localStorage.setItem(themePreferenceKey, next);
    setTheme(next);
  }

  const name = user.displayName || user.username;
  const dark = theme === 'dark' || (theme === 'system' && systemDark);

  const menus = { active: activeMenu, setActive: setActiveMenu };
  const placement: PopoverPlacement = route ? 'rail-up' : 'header';
  const actions = (
    <>
      <NotificationBell inbox={inbox} activity={activity} menus={menus} placement={placement} />
      <WorkspaceAccount menus={menus} placement={placement} user={user} theme={theme} onCycleTheme={cycleTheme}
        onProfile={() => setDialog('profile')} signingOut={signingOut} onSignOut={onSignOut} />
    </>
  );
  const memberCount = teamId ? counts[teamId] ?? teams?.find(item => item.team.id === teamId)?.summary?.memberCount : undefined;

  return (
    <div className={`team-app ${route ? 'team-shell' : 'team-directory-shell'}`} data-theme={dark ? 'dark' : 'light'}>
      {route ? (
        <WorkspaceRail teams={teams ?? []} teamId={route.teamId} view={route.view} memberCount={memberCount}
          menus={menus} openLink={openLink} onCreate={() => setDialog('create')} actions={actions} />
      ) : (
        <header className="team-directory-topbar">
          <a href={teamsPath} className="flex items-center gap-2.5 rounded-md text-base font-bold"
            onClick={event => openLink(event, teamsPath)}>
            <TeamistyMark compact />
            Teamisty
          </a>
          <div className="flex items-center gap-2">{actions}</div>
        </header>
      )}
      <main className={route ? 'team-content' : 'team-directory-content'}>
        {sessionError && <p role="alert" className="mb-4 text-sm text-error">{sessionError}</p>}
        {notice && <p role="status" className="team-toast">{notice}</p>}
        {route ? (
          <TeamDetails key={route.teamId} accessToken={accessToken} teamId={route.teamId}
            view={route.view} userId={user.id} openLink={openLink} onUpdate={updateTeam} onDelete={teamDeleted} />
        ) : (
          <TeamDirectory teams={teams} error={loadError} onRetry={() => setRevision(count => count + 1)}
            onCreate={() => setDialog('create')} openLink={openLink} />
        )}
      </main>
      {dialog === 'create' && <CreateTeamDialog accessToken={accessToken} onCreated={teamCreated} onClose={() => setDialog(undefined)} />}
      {dialog === 'profile' && (
        <WorkspaceDialog title="Profile" onClose={() => setDialog(undefined)}>
          <div className="flex items-center gap-3">
            <Avatar name={name} person />
            <div className="min-w-0">
              <p className="break-words font-semibold">{name}</p>
              <p className="break-all text-sm text-app-muted">{user.email}</p>
            </div>
          </div>
          <button type="button" autoFocus className="workspace-button justify-self-end" onClick={() => setDialog(undefined)}>Close</button>
        </WorkspaceDialog>
      )}
    </div>
  );
}
