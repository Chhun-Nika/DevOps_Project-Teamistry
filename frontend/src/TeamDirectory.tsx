import '@fontsource-variable/google-sans';
import { ChevronRight, Plus } from 'lucide-react';

import { relativeTime } from './relative-time';
import type { TeamMembership } from './user-team-api';
import { Avatar, RoleBadge, teamPath } from './workspace-ui';

function TeamCard({ membership }: { membership: TeamMembership }) {
  const { team, role, summary } = membership;
  const path = teamPath(team.id);
  const preview = summary?.members.slice(0, 4) ?? [];
  const remaining = (summary?.memberCount ?? 0) - preview.length;
  const tone = ['purple', 'gold', 'ink'][team.id.charCodeAt(team.id.length - 1) % 3];
  return (
    <a className="team-card" data-tone={tone} href={path}>
      <div className="team-card-heading">
        <Avatar name={team.name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold tracking-tight" title={team.name}>{team.name}</p>
          {summary && <p className="mt-0.5 text-sm text-app-muted">{summary.memberCount} {summary.memberCount === 1 ? 'member' : 'members'}</p>}
        </div>
        <span className="team-card-arrow"><ChevronRight size={17} aria-hidden="true" /></span>
      </div>
      {summary && (
        <div className="team-card-stats">
          {summary.openTaskCount !== undefined && (
            <span className="team-card-chip" data-active={summary.openTaskCount > 0}>
              <span className="team-card-task-dot" aria-hidden="true" />
              {summary.openTaskCount} {summary.openTaskCount === 1 ? 'open task' : 'open tasks'}
            </span>
          )}
          <time className="team-card-chip" dateTime={summary.updatedAt}>Updated {relativeTime(summary.updatedAt).toLowerCase()}</time>
        </div>
      )}
      <div className="team-card-footer">
        <div className="team-avatar-stack" aria-hidden="true">
          {preview.map(member => (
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

export function TeamDirectory({ teams, error, onRetry, onCreate }: {
  teams?: TeamMembership[];
  error: string;
  onRetry: () => void;
  onCreate: () => void;
}) {
  const createTeam = (
    <button className="workspace-button workspace-button-primary team-directory-create" type="button" onClick={onCreate}>
      <Plus size={18} aria-hidden="true" /> Create team
    </button>
  );

  return (
    <section className="team-directory" aria-labelledby="directory-title">
      <div className="team-directory-heading">
        <div>
          <h1 id="directory-title" className="team-directory-title">All teams</h1>
          <p className="mt-2 text-base text-app-muted">Pick a team to open its board.</p>
        </div>
        {createTeam}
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
      {teams?.length === 0 && !error && (
        <div className="team-directory-state team-directory-empty">
          <p>You don’t belong to any teams yet.</p>
          {createTeam}
        </div>
      )}
      {Boolean(teams?.length) && (
        <ul className="team-card-grid" aria-label="Teams">
          {teams?.map(item => <li key={item.team.id}><TeamCard membership={item} /></li>)}
          <li>
            <button className="team-card team-card-create" type="button" onClick={onCreate}>
              <span className="team-card-create-icon"><Plus size={22} aria-hidden="true" /></span>
              Create team
            </button>
          </li>
        </ul>
      )}
    </section>
  );
}
