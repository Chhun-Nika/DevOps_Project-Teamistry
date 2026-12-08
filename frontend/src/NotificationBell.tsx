import { Bell } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { relativeTime } from './relative-time';
import type { useActivityInbox } from './use-activity-inbox';
import { notificationsPath, readTeamRoute, teamPath } from './workspace-ui';
import { ApiError, collectTeamPages, listMyInvitations, respondToInvitation } from './user-team-api';
import type { InvitationResponse, ReceivedInvitation } from './user-team-api';
import { WorkspacePopover } from './WorkspacePopover';
import type { PopoverPlacement, WorkspaceMenus } from './WorkspacePopover';

const pollingInterval = 60_000;

function readSeen(key: string) {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    if (Array.isArray(value)) return new Set<string>(value.filter(item => typeof item === 'string'));
  } catch {
    // The inbox still works when browser storage is unavailable.
  }
  return new Set<string>();
}

export function useInvitationInbox(accessToken: string, userId: string, onJoined: (name: string) => void) {
  const storageKey = `teamisty-invitations-read:${userId}`;
  const [seen, setSeen] = useState(() => readSeen(storageKey));
  const [items, setItems] = useState<ReceivedInvitation[]>();
  const [loadError, setLoadError] = useState('');
  const [responseError, setResponseError] = useState('');
  const [responding, setResponding] = useState<string>();
  const responseInProgress = useRef(false);
  const request = useRef<AbortController>(undefined);

  const refresh = useCallback(async () => {
    if (responseInProgress.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const results = await collectTeamPages(page => listMyInvitations(accessToken, page), controller.signal);
      if (controller.signal.aborted) return;
      setItems(results.filter(item => item.status === 'PENDING' || item.status === 'ACCEPTED'));
      setLoadError('');
    } catch (error) {
      if (!controller.signal.aborted) {
        setLoadError(error instanceof Error ? error.message : 'Could not load notifications.');
      }
    }
  }, [accessToken]);

  useEffect(() => {
    let active = true;
    let timer: number;
    async function poll() {
      if (!document.hidden) await refresh();
      if (active) timer = window.setTimeout(() => void poll(), pollingInterval);
    }
    function onVisible() {
      if (!document.hidden) void refresh();
    }
    void poll();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      request.current?.abort();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify([...seen]));
    } catch {
      // Read state remains available during this session.
    }
  }, [seen, storageKey]);

  function markRead(ids: string[]) {
    setSeen(current => new Set([...current, ...ids]));
  }

  async function respond(invitation: ReceivedInvitation, status: InvitationResponse) {
    if (responseInProgress.current) return;
    responseInProgress.current = true;
    request.current?.abort();
    setResponding(invitation.id);
    setResponseError('');
    try {
      const result = await respondToInvitation(accessToken, invitation.id, status);
      const accepted = result.invitation.status === 'ACCEPTED';
      setItems(current => current?.flatMap(item => {
        if (item.id !== invitation.id) return [item];
        return accepted ? [{ ...item, ...result.invitation }] : [];
      }));
      markRead([invitation.id]);
      if (accepted) onJoined(invitation.team.name);
    } catch (error) {
      setResponseError(error instanceof Error ? error.message : 'Could not respond to the invitation.');
      if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
        responseInProgress.current = false;
        void refresh();
      }
    } finally {
      responseInProgress.current = false;
      setResponding(undefined);
    }
  }

  const unread = items?.filter(item => item.status === 'PENDING' && !seen.has(item.id)) ?? [];
  return { items, unread, refresh, markRead, respond, responding, loadError, responseError };
}

export function NotificationBell({ inbox, activity, menus, placement }: {
  inbox: ReturnType<typeof useInvitationInbox>;
  activity: ReturnType<typeof useActivityInbox>;
  menus: WorkspaceMenus;
  placement: PopoverPlacement;
}) {
  const route = readTeamRoute();
  const allNotificationsPath = route ? teamPath(route.teamId, 'notifications') : notificationsPath;
  const invitations = (inbox.items ?? []).map(invitation => {
    const pending = invitation.status === 'PENDING';
    const actor = invitation.inviter.displayName || invitation.inviter.username;
    return {
      id: invitation.id,
      message: pending ? `${actor} invited you to join ${invitation.team.name}` : `You joined ${invitation.team.name}`,
      timestamp: (pending ? invitation.createdAt : invitation.respondedAt) || invitation.createdAt,
      unread: inbox.unread.some(item => item.id === invitation.id),
      markRead: () => inbox.markRead([invitation.id]),
      invitation: pending ? invitation : undefined,
    };
  });
  const activities = (activity.items ?? []).map(item => ({
    id: item.id,
    message: item.title,
    description: item.body,
    timestamp: item.createdAt,
    unread: !item.readAt,
    markRead: () => { if (!item.readAt) void activity.markRead(item.id); },
  }));
  const items = [...invitations, ...activities].sort((first, second) => Date.parse(second.timestamp) - Date.parse(first.timestamp));
  const unreadCount = inbox.unread.length + activity.unreadCount;
  const loading = (!inbox.items && !inbox.loadError) || (!activity.items && !activity.error);
  const error = inbox.responseError || inbox.loadError || activity.error;

  function markAll() {
    inbox.markRead(inbox.unread.map(item => item.id));
    if (activity.unreadCount) void activity.markRead();
  }

  return (
    <WorkspacePopover name="notifications" label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
      title="Notifications" menus={menus} placement={placement} className="notification-trigger" onOpen={() => void inbox.refresh()}
      trigger={
        <>
          <Bell size={19} aria-hidden="true" />
          {unreadCount > 0 && <span className="notification-count" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>}
        </>
      }>
      {() => (
        <section aria-label="Notifications">
          <div className="notification-heading">
            <h2 className="text-sm font-bold">Notifications</h2>
            <button type="button" className="rounded-sm text-xs font-semibold text-app-accent disabled:text-app-muted"
              disabled={!unreadCount || activity.saving} onClick={markAll}>Mark all as read</button>
          </div>
          {error && (
            <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs">
              <p role="alert" className="text-error">{error}</p>
              {(inbox.loadError || activity.error) && (
                <button type="button" className="text-app-accent" onClick={() => { void inbox.refresh(); void activity.refresh(); }}>
                  Retry
                </button>
              )}
            </div>
          )}
          {!items.length && !error && (
            loading ? <p className="notification-state" role="status">Loading notifications…</p> :
              <p className="notification-state">You're all caught up.</p>
          )}
          {items.length > 0 && (
            <ul className="notification-list">
              {items.map(item => {
                const invitation = 'invitation' in item ? item.invitation : undefined;
                const description = 'description' in item ? item.description : undefined;
                return (
                  <li key={item.id} className="notification-item">
                    <button type="button" className="notification-message" onClick={item.markRead}>
                      <span className={`notification-dot${item.unread ? ' notification-dot-unread' : ''}`} aria-hidden="true" />
                      {item.unread && <span className="sr-only">Unread</span>}
                      <span className="grid min-w-0 gap-1">
                        <span className="break-words">{item.message}</span>
                        {description && <span className="break-words text-xs text-app-secondary">{description}</span>}
                        {item.timestamp && <time dateTime={item.timestamp} className="text-xs text-app-muted">{relativeTime(item.timestamp)}</time>}
                      </span>
                    </button>
                    {invitation && (
                      <div className="notification-actions">
                        <button className="workspace-button workspace-button-primary" type="button" disabled={Boolean(inbox.responding)}
                          onClick={() => void inbox.respond(invitation, 'ACCEPTED')}>Accept</button>
                        <button className="workspace-button" type="button" disabled={Boolean(inbox.responding)}
                          onClick={() => void inbox.respond(invitation, 'DECLINED')}>Decline</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <a className="block border-t border-app-border px-3 py-2 text-center text-sm font-semibold text-app-ink hover:bg-app-subtle" href={allNotificationsPath}>
            View all notifications
          </a>
        </section>
      )}
    </WorkspacePopover>
  );
}
