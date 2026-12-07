import { LogOut, Monitor, UserRound } from 'lucide-react';

import type { UserProfile } from './user-team-api';
import { Avatar } from './workspace-ui';
import { WorkspacePopover } from './WorkspacePopover';
import type { PopoverPlacement, WorkspaceMenus } from './WorkspacePopover';

export type Theme = 'system' | 'light' | 'dark';
const themeLabel: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark' };

export interface WorkspaceAccountProps {
  menus: WorkspaceMenus;
  user: UserProfile;
  theme: Theme;
  onCycleTheme: () => void;
  onProfile: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}

export function WorkspaceAccount({ placement, menus, user, theme, onCycleTheme, onProfile, onSignOut, signingOut }:
  WorkspaceAccountProps & { placement: PopoverPlacement }) {
  const name = user.displayName || user.username;
  return (
    <WorkspacePopover name="account" menus={menus} placement={placement} label="Account menu" title={name}
      className="workspace-account-trigger" trigger={<Avatar name={name} person single />}>
      {close => (
        <>
          <div className="flex items-center gap-2 px-2 py-1.5">
            <Avatar name={name} person single />
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold">{name}</p>
              <p className="break-all text-xs text-app-muted">{user.email}</p>
            </div>
          </div>
          <div className="team-popover-divider" />
          <button type="button" className="team-popover-item" onClick={() => { close(true); onProfile(); }}>
            <UserRound size={17} aria-hidden="true" /> Profile
          </button>
          <button type="button" className="team-popover-item" onClick={onCycleTheme}>
            <Monitor size={17} aria-hidden="true" /> Theme <span className="ml-auto text-xs text-app-muted">{themeLabel[theme]}</span>
          </button>
          <div className="team-popover-divider" />
          <button type="button" className="team-popover-item text-error" disabled={signingOut} onClick={onSignOut}>
            <LogOut size={17} aria-hidden="true" /> {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </>
      )}
    </WorkspacePopover>
  );
}
