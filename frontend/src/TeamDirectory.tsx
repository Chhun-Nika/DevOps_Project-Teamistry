import { ChevronRight, Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { relativeTime } from './relative-time';
import type { TeamMembership } from './user-team-api';
import { Avatar, RoleBadge, teamPath } from './workspace-ui';
import type { OpenLink } from './workspace-ui';

function TeamCard({ membership, openLink }: { membership: TeamMembership; openLink: OpenLink }) {
  const { team, role, summary } = membership;
  const path = teamPath(team.id);
  const remaining = summary ? summary.memberCount - summary.members.length : 0;
  return (
    <a className="team-card" href={path} onClick={event => openLink(event, path)}>
      <div className="team-card-heading">
        <Avatar name={team.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold" title={team.name}>{team.name}</p>
          {summary && <p className="mt-0.5 text-sm text-app-muted">{summary.memberCount} {summary.memberCount === 1 ? 'member' : 'members'}</p>}
        </div>
        <ChevronRight className="shrink-0 self-start text-app-icon" size={16} aria-hidden="true" />
      </div>
      {summary && (
        <p className="team-card-stats">
          {summary.openTaskCount !== undefined && (
            <span>{summary.openTaskCount} {summary.openTaskCount === 1 ? 'open task' : 'open tasks'}</span>
          )}
          <time dateTime={summary.updatedAt}>Updated {relativeTime(summary.updatedAt).toLowerCase()}</time>
        </p>
      )}
      <div className="team-card-footer">
        <div className="team-avatar-stack" aria-hidden="true">
          {summary?.members.map(member => (
            <span key={member.id} title={member.displayName || member.username}>
              <Avatar name={member.displayName || member.username} person />
            </span>
          ))}
          {remaining > 0 && <span className="team-card-overflow">+{remaining}</span>}
        </div>
        <RoleBadge role={role} />
      </div>
    </a>
  );
}

export function TeamDirectory({ teams, error, onRetry, onCreate, openLink }: {
  teams?: TeamMembership[];
  error: string;
  onRetry: () => void;
  onCreate: () => void;
  openLink: OpenLink;
}) {
  const [search, setSearch] = useState('');
  const query = search.trim().toLocaleLowerCase();
  const matches = teams?.filter(({ team }) => team.name.toLocaleLowerCase().includes(query));
  const createTeam = (
    <button className="workspace-button workspace-button-primary" type="button" onClick={onCreate}>
      <Plus size={16} aria-hidden="true" /> Create team
    </button>
  );

  return (
    <section className="team-directory" aria-labelledby="directory-title">
      <div className="team-directory-heading">
        <div>
          <h1 id="directory-title" className="text-[22px] leading-tight font-bold tracking-tight">All teams</h1>
          <p className="mt-1 text-sm text-app-muted">Pick a team to open its board.</p>
        </div>
        <div className="team-directory-controls">
          <label className="team-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Find a team</span>
            <input className="workspace-input" type="search" placeholder="Find a team" value={search}
              onChange={event => setSearch(event.target.value)} />
          </label>
          {createTeam}
        </div>
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-error">{error}</p>
          <button className="workspace-button" type="button" onClick={onRetry}>Retry</button>
        </div>
      )}
      {!teams && !error && (
        <>
          <p role="status" className="sr-only">Loading teams…</p>
          <div className="team-card-grid" aria-hidden="true">
            {[0, 1, 2].map(index => (
              <div key={index} className="team-card team-card-skeleton">
                <div className="flex items-center gap-3">
                  <span className="size-10 rounded-lg bg-app-subtle" />
                  <span className="h-3 w-24 rounded bg-app-subtle" />
                </div>
                <div className="team-card-footer"><span className="h-4 w-14 rounded bg-app-subtle" /></div>
              </div>
            ))}
          </div>
        </>
      )}
      {matches?.length === 0 && query && <p role="status" className="team-directory-state">No teams match your search.</p>}
      {teams?.length === 0 && !query && !error && (
        <div className="team-directory-state team-directory-empty">
          <p>You don’t belong to any teams yet.</p>
          {createTeam}
        </div>
      )}
      {Boolean(matches?.length) && (
        <ul className="team-card-grid" aria-label="Teams">
          {matches?.map(item => <li key={item.team.id}><TeamCard membership={item} openLink={openLink} /></li>)}
          {!query && (
            <li>
              <button className="team-card team-card-create" type="button" onClick={onCreate}>
                <Plus size={18} aria-hidden="true" /> Create team
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
