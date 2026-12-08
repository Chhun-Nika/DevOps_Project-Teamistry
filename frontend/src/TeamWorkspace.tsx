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
import { NotificationsPage } from './NotificationsPage';
import { collectTeamPages, createTeam, listTeams } from './user-team-api';
import type { TeamMembership } from './user-team-api';
import { WorkspaceRail } from './WorkspaceRail';
import { Avatar, notificationsPath, readTeamRoute, teamPath, teamsPath, WorkspaceDialog } from './workspace-ui';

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
const navigationNoticeKey = 'teamisty-navigation-notice';
const darkPreference = '(prefers-color-scheme: dark)';
const nextTheme: Record<Theme, Theme> = { system: 'light', light: 'dark', dark: 'system' };

function readTheme(): Theme {
  const theme = window.localStorage.getItem(themePreferenceKey);
  return theme === 'dark' || theme === 'light' ? theme : 'system';
}

export function WorkspaceLoading() {
  const route = readTeamRoute();
  const theme = readTheme();
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia(darkPreference).matches);

  return (
    <div className={`team-app ${route ? 'team-shell' : 'team-directory-shell'}`} data-theme={dark ? 'dark' : 'light'}>
      {route ? (
        <div className="team-rail" aria-hidden="true">
          <TeamistyMark compact />
          <span className="team-rail-rule" />
          <span className="size-9 rounded-lg bg-app-subtle" />
        </div>
      ) : (
        <header className="team-directory-topbar">
          <span className="team-directory-brand"><TeamistyMark /> Teamisty</span>
        </header>
      )}
      <main className={route ? 'team-content' : 'team-directory-content'} aria-busy="true">
        <p role="status" className="sr-only">Loading workspace…</p>
        <div aria-hidden="true" className="grid gap-6">
          <span className="h-8 w-32 rounded-md bg-app-subtle" />
          <span className="h-32 w-full max-w-72 rounded-2xl border border-app-border bg-surface" />
        </div>
      </main>
    </div>
  );
}

export function TeamWorkspace({ session, signingOut, sessionError, onSignOut }: {
  session: Session;
  signingOut: boolean;
  sessionError: string;
  onSignOut: () => void;
}) {
  const { accessToken, user } = session;
  const [route] = useState(() => readTeamRoute());
  const notificationRoute = window.location.pathname === notificationsPath;
  const teamNotificationRoute = route?.view === 'notifications';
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
  const activity = useActivityInbox(accessToken, activeMenu === 'notifications' || notificationRoute || teamNotificationRoute);
  const inbox = useInvitationInbox(accessToken, user.id, name => {
    setNotice(`Joined ${name}`);
    setRevision(count => count + 1);
  });

  useEffect(() => {
    const path = notificationRoute ? notificationsPath : route ? teamPath(route.teamId, route.view) : teamsPath;
    if (window.location.pathname !== path) window.history.replaceState(null, '', path);
    const storedNotice = window.sessionStorage.getItem(navigationNoticeKey);
    if (storedNotice) {
      window.sessionStorage.removeItem(navigationNoticeKey);
      setNotice(storedNotice);
    }

    function reloadRestoredPage(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener('pageshow', reloadRestoredPage);
    return () => window.removeEventListener('pageshow', reloadRestoredPage);
  }, [route]);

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

  function teamCreated(membership: TeamMembership) {
    window.sessionStorage.setItem(navigationNoticeKey, 'Team created.');
    window.location.assign(teamPath(membership.team.id));
  }

  function teamDeleted() {
    window.sessionStorage.setItem(navigationNoticeKey, 'Team deleted.');
    window.location.assign(teamsPath);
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
    <div className={`team-app ${route ? `team-shell${teamNotificationRoute ? ' notification-team-shell' : ''}` : notificationRoute ? 'notifications-shell' : 'team-directory-shell'}`} data-theme={dark ? 'dark' : 'light'}>
      {route ? (
        <WorkspaceRail teams={teams ?? []} teamId={route.teamId} view={route.view} memberCount={memberCount}
          menus={menus} onCreate={() => setDialog('create')} actions={actions} />
      ) : notificationRoute ? (
        <header className="notifications-topbar">
          <a href={teamsPath} className="team-directory-brand"><TeamistyMark /> Teamisty</a>
          <div className="flex items-center gap-2">{actions}</div>
        </header>
      ) : (
        <header className="team-directory-topbar">
          <a href={teamsPath} className="team-directory-brand">
            <TeamistyMark />
            Teamisty
          </a>
          <div className="flex items-center gap-2">{actions}</div>
        </header>
      )}
      <main className={route ? teamNotificationRoute ? 'notifications-main' : 'team-content' : notificationRoute ? 'notifications-main' : 'team-directory-content'}>
        {sessionError && <p role="alert" className="mb-4 text-sm text-error">{sessionError}</p>}
        {notice && <p role="status" className="team-toast">{notice}</p>}
        {notificationRoute || teamNotificationRoute ? <NotificationsPage inbox={activity} invitations={inbox} /> : route ? (
          <TeamDetails key={route.teamId} accessToken={accessToken} teamId={route.teamId}
            view={route.view} user={user} onUpdate={updateTeam} onDelete={teamDeleted} />
        ) : (
          <TeamDirectory teams={teams} error={loadError} onRetry={() => setRevision(count => count + 1)}
            onCreate={() => setDialog('create')} />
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
