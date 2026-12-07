import { Check, LayoutDashboard, Plus, Settings, Users } from 'lucide-react';
import type { ReactNode } from 'react';

import { TeamistyMark } from './TeamistyBrand';
import type { TeamMembership } from './user-team-api';
import { Avatar, teamPath, teamsPath } from './workspace-ui';
import type { OpenLink, TeamView } from './workspace-ui';
import { WorkspacePopover } from './WorkspacePopover';
import type { WorkspaceMenus } from './WorkspacePopover';

const navItems = [
  { view: 'board', label: 'Board', Icon: LayoutDashboard },
  { view: 'members', label: 'Members', Icon: Users },
  { view: 'settings', label: 'Settings', Icon: Settings },
] as const;

export function WorkspaceRail({ teams, teamId, view, memberCount, menus, openLink, onCreate, actions }: {
  teams: TeamMembership[];
  teamId: string;
  view: TeamView;
  memberCount?: number;
  menus: WorkspaceMenus;
  openLink: OpenLink;
  onCreate: () => void;
  actions: ReactNode;
}) {
  const current = teams.find(item => item.team.id === teamId);

  return (
    <aside className="team-rail" aria-label="Workspace sidebar">
      <a href={teamsPath} onClick={event => openLink(event, teamsPath)} aria-label="Teamisty home" className="rounded-lg">
        <TeamistyMark compact />
      </a>
      <div className="team-rail-rule" />
      <WorkspacePopover name="teams" menus={menus} placement="rail-start" title={current?.team.name ?? 'Switch team'}
        label={current ? `Switch team: ${current.team.name}` : 'Switch team'}
        trigger={current ? <Avatar name={current.team.name} /> : <Users size={19} aria-hidden="true" />}>
        {close => (
          <>
            <p className="team-popover-heading">Switch team</p>
            <ul className="team-switch-list">
              {teams.map(({ team }) => (
                <li key={team.id}>
                  <a href={teamPath(team.id)} className="team-popover-item" aria-current={team.id === teamId ? 'true' : undefined}
                    onClick={event => { openLink(event, teamPath(team.id)); close(); }}>
                    <Avatar name={team.name} />
                    <span className="min-w-0 flex-1 break-words">{team.name}</span>
                    {team.id === teamId && <Check size={16} className="shrink-0 text-app-accent" aria-hidden="true" />}
                  </a>
                </li>
              ))}
            </ul>
            <div className="team-popover-divider" />
            <a href={teamsPath} className="team-popover-item" onClick={event => { openLink(event, teamsPath); close(); }}>
              <Users size={17} aria-hidden="true" /> View all teams
            </a>
            <button type="button" className="team-popover-item" onClick={() => { close(true); onCreate(); }}>
              <Plus size={17} aria-hidden="true" /> Create team
            </button>
          </>
        )}
      </WorkspacePopover>
      <nav className="grid w-full gap-1" aria-label="Team navigation">
        {navItems.map(({ view: target, label, Icon }) => (
          <a key={target} className="team-nav-item" href={teamPath(teamId, target)}
            onClick={event => openLink(event, teamPath(teamId, target))}
            aria-current={view === target ? 'page' : undefined}>
            <span className="team-nav-icon">
              <Icon size={19} aria-hidden="true" />
              {target === 'members' && memberCount !== undefined &&
                <span className="team-member-count" aria-label={`${memberCount} members`}>{memberCount}</span>}
            </span>
            {label}
          </a>
        ))}
      </nav>
      <div className="mt-auto grid justify-items-center gap-1">{actions}</div>
    </aside>
  );
}
