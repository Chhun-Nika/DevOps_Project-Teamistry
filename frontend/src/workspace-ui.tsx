import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

import type { TeamRole } from './user-team-api';

export type TeamView = 'board' | 'members' | 'settings' | 'notifications';
export const teamsPath = '/teams';
export const notificationsPath = '/notifications';

export function readTeamRoute(path = window.location.pathname): { teamId: string; view: TeamView } | undefined {
  const team = path.match(/^\/teams\/([a-f0-9-]+)(?:\/(board|members|settings|notifications))?\/?$/i);
  if (team) return { teamId: team[1], view: (team[2]?.toLowerCase() ?? 'board') as TeamView };
  const legacy = path.match(/^\/w\/([a-f0-9-]+)\/board\/?$/i);
  return legacy ? { teamId: legacy[1], view: 'board' } : undefined;
}

export function isWorkspacePath(path: string) {
  return path === teamsPath || path === teamsPath + '/' || path === notificationsPath || Boolean(readTeamRoute(path));
}

export function teamPath(id: string, view: TeamView = 'board') {
  return `${teamsPath}/${encodeURIComponent(id)}/${view}`;
}

export function Avatar({ name, person = false, single = false }: { name: string; person?: boolean; single?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, person && !single ? 2 : 1)
    .map(word => Array.from(word)[0]?.toLocaleUpperCase()).join('');
  return <span className={`team-avatar${person ? ' team-avatar-person' : ''}`} aria-hidden="true">{initials}</span>;
}

const roleLabel: Record<TeamRole, string> = { OWNER: 'Owner', LEADER: 'Leader', MEMBER: 'Member' };

export function RoleBadge({ role }: { role: TeamRole }) {
  return <span className={`team-role${role === 'OWNER' ? ' team-role-owner' : ''}`}>{roleLabel[role]}</span>;
}

export function WorkspaceDialog({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref} className="team-dialog" aria-labelledby="workspace-dialog-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="grid gap-4 p-5 sm:p-6">
        <h2 id="workspace-dialog-title" className="text-lg font-bold">{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
