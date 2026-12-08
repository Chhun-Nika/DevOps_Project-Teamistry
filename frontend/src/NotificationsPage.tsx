import { Check, Clock3, LockKeyhole } from 'lucide-react';
import { useMemo, useState } from 'react';
import { relativeTime } from './relative-time';
import type { ActivityNotification } from './use-activity-inbox';
import type { ReceivedInvitation } from './user-team-api';
import { Avatar, teamPath } from './workspace-ui';

type Activities = { items: ActivityNotification[] | undefined; unreadCount: number; error: string; saving: boolean; markRead: (id?: string) => Promise<void> };
type Invitations = { items: ReceivedInvitation[] | undefined; unread: ReceivedInvitation[]; markRead: (ids: string[]) => void };
type Item = ActivityNotification & { invitation?: ReceivedInvitation };

export function NotificationsPage({ inbox, invitations }: { inbox: Activities; invitations: Invitations }) {
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const all = useMemo<Item[]>(() => [...(inbox.items ?? []), ...(invitations.items ?? []).map(invitation => {
    const unread = invitations.unread.some(item => item.id === invitation.id);
    const actor = invitation.inviter.displayName || invitation.inviter.username;
    return { id: `invitation:${invitation.id}`, title: `${actor} invited you to join ${invitation.team.name}`, body: invitation.status === 'PENDING' ? 'Team invitation' : `You joined ${invitation.team.name}`, createdAt: invitation.createdAt, readAt: unread ? null : invitation.createdAt, linkedTeamId: invitation.team.id, linkedTaskId: null, invitation };
  })].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), [inbox.items, invitations.items, invitations.unread]);
  const items = all.filter(item => tab === 'all' || !item.readAt);
  const today = new Date().toDateString();
  const unreadCount = inbox.unreadCount + invitations.unread.length;
  const sections = [['Today', items.filter(item => new Date(item.createdAt).toDateString() === today)], ['Earlier', items.filter(item => new Date(item.createdAt).toDateString() !== today)]] as const;
  async function markRead(item: Item) { if (item.invitation) invitations.markRead([item.invitation.id]); else if (!item.readAt) await inbox.markRead(item.id); }
  async function open(item: Item) { await markRead(item); if (item.linkedTeamId) window.location.assign(teamPath(item.linkedTeamId)); }
  return <section className="notifications-page" aria-labelledby="notifications-heading">
    <header className="notifications-header"><div><h1 id="notifications-heading">Notifications</h1><p><Clock3 size={15} aria-hidden="true" />{inbox.items && invitations.items ? 'Updated just now' : 'Loading updates...'}</p></div><button className="workspace-button" type="button" disabled={!unreadCount || inbox.saving} onClick={() => { invitations.markRead(invitations.unread.map(item => item.id)); void inbox.markRead(); }}>Mark all as read</button></header>
    <div className="notifications-tabs" role="tablist" aria-label="Notification filter"><button role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>All</button><button role="tab" aria-selected={tab === 'unread'} onClick={() => setTab('unread')}>Unread <span>{unreadCount}</span></button></div>
    {inbox.error && <p role="alert" className="text-sm text-error">{inbox.error}</p>}
    {!inbox.items || !invitations.items ? <div className="notification-skeleton" aria-label="Loading notifications"><i /><i /><i /></div> : !items.length ? <p className="notifications-empty">No notifications yet</p> : <div className="grid gap-6">{sections.filter(([, rows]) => rows.length).map(([label, rows]) => <section key={label}><h2 className="notification-section-label">{label}</h2><div className="notification-card">{rows.map(item => { const available = Boolean(item.linkedTeamId); return <article key={item.id} className={`notification-row${item.readAt ? ' is-read' : ''}${!available ? ' is-unavailable' : ''}`}><span className="notification-page-dot" aria-hidden="true" /><Avatar name={item.title} person single /><button type="button" className="notification-row-content" disabled={!available} onClick={() => void open(item)} aria-label={available ? `${item.title}. Open notification` : `${item.title}. Unavailable`}><strong>{item.title}</strong><span>{item.body} · {relativeTime(item.createdAt)}</span>{!available && <small><LockKeyhole size={13} aria-hidden="true" />You no longer have access to this item</small>}</button>{!available ? <span className="notification-unavailable">Unavailable</span> : !item.readAt && <button type="button" className="notification-read-button" aria-label="Mark as read" onClick={() => void markRead(item)}><Check size={18} aria-hidden="true" /></button>}</article>; })}</div></section>)}</div>}
    <p className="notifications-footer">You're all caught up. New updates appear here automatically.</p>
  </section>;
}
