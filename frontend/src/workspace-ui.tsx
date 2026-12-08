import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';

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

export function WorkspaceDialog({ title, description, onClose, children, variant = 'default', initialFocus, closeDisabled = false }: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  variant?: 'default' | 'side' | 'task-create';
  initialFocus?: RefObject<HTMLElement | null>;
  closeDisabled?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    initialFocus?.current?.focus();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [initialFocus]);

  const contentClass = {
    default: 'grid gap-4 p-5 sm:p-6',
    side: 'team-dialog-side-content',
    'task-create': 'task-create-dialog-content',
  }[variant];
  return (
    <dialog
      ref={ref} className={variant === 'default' ? 'team-dialog' : `team-dialog team-dialog-${variant}`}
      aria-labelledby="workspace-dialog-title"
      aria-describedby={description ? 'workspace-dialog-description' : undefined}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className={contentClass}>
        <div className={`flex justify-between gap-3 ${variant === 'task-create' ? 'task-create-header' : 'items-center'}`}>
          <div>
            <h2 id="workspace-dialog-title" className="text-lg font-bold">{title}</h2>
            {description && <p id="workspace-dialog-description" className="mt-1 text-sm text-app-muted">{description}</p>}
          </div>
          {variant !== 'default' && (
            <button type="button" className="workspace-button team-panel-close"
              aria-label={variant === 'side' ? 'Close task panel' : 'Close create task dialog'}
              disabled={closeDisabled} onClick={onClose}>
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
