export const taskNotificationTypes = ['TASK_ASSIGNED', 'TASK_REASSIGNED', 'TASK_STATUS_UPDATED', 'TASK_UPDATED', 'TASK_DELETED'] as const;
export const notificationEventTypes = ['INVITATION_CREATED', ...taskNotificationTypes] as const;
export type NotificationEventType = typeof notificationEventTypes[number];

export type Notification = {
  id: string;
  sourceEventId: string;
  recipientId: string;
  eventType: NotificationEventType;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  linkedTaskId: string | null;
  linkedTeamId: string | null;
  readAt: Date | null;
  createdAt: Date;
  updatedAt?: Date;
};

export type NotificationEvent = Omit<Notification, 'id' | 'readAt' | 'createdAt' | 'updatedAt'>;

export interface NotificationStore {
  createIfAbsent(event: NotificationEvent): Promise<Notification>;
  listForRecipient(recipientId: string, taskOnly?: boolean): Promise<Notification[]>;
  countUnreadForRecipient(recipientId: string, taskOnly?: boolean): Promise<number>;
  markAllReadForRecipient(recipientId: string, taskOnly?: boolean): Promise<void>;
  findForRecipient(id: string, recipientId: string): Promise<Notification | null>;
  markRead(id: string, recipientId: string): Promise<Notification>;
}

export class NotificationNotFoundError extends Error {}

export class NotificationInboxService {
  constructor(private readonly store: NotificationStore) {}

  ingest(event: NotificationEvent): Promise<Notification> {
    return this.store.createIfAbsent(event);
  }

  list(recipientId: string, taskOnly?: boolean): Promise<Notification[]> {
    return this.store.listForRecipient(recipientId, taskOnly);
  }

  unreadCount(recipientId: string, taskOnly?: boolean): Promise<number> {
    return this.store.countUnreadForRecipient(recipientId, taskOnly);
  }

  markAllRead(recipientId: string, taskOnly?: boolean): Promise<void> {
    return this.store.markAllReadForRecipient(recipientId, taskOnly);
  }

  async markRead(notificationId: string, recipientId: string): Promise<Notification> {
    const notification = await this.store.findForRecipient(notificationId, recipientId);
    if (!notification) throw new NotificationNotFoundError('Notification not found.');
    return notification.readAt ? notification : this.store.markRead(notificationId, recipientId);
  }
}
