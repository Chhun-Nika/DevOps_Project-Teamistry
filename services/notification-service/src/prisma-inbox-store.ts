import type { PrismaClient } from './generated/prisma/client';
import { taskNotificationTypes } from './inbox';
import type { Notification, NotificationEvent, NotificationStore } from './inbox';

function recipientFilter(recipientId: string, taskOnly?: boolean) {
  return { recipientId, ...(taskOnly ? { eventType: { in: [...taskNotificationTypes] } } : {}) };
}

export class PrismaInboxStore implements NotificationStore {
  constructor(private readonly db: PrismaClient) {}

  async createIfAbsent(event: NotificationEvent): Promise<Notification> {
    return this.db.notification.upsert({
      where: { sourceEventId_recipientId: { sourceEventId: event.sourceEventId, recipientId: event.recipientId } },
      create: event as never,
      update: {}
    }) as Promise<Notification>;
  }

  async listForRecipient(recipientId: string, taskOnly?: boolean): Promise<Notification[]> {
    return this.db.notification.findMany({ where: recipientFilter(recipientId, taskOnly), orderBy: { createdAt: 'desc' } }) as Promise<Notification[]>;
  }

  async countUnreadForRecipient(recipientId: string, taskOnly?: boolean): Promise<number> {
    return this.db.notification.count({ where: { ...recipientFilter(recipientId, taskOnly), readAt: null } });
  }

  async markAllReadForRecipient(recipientId: string, taskOnly?: boolean): Promise<void> {
    await this.db.notification.updateMany({ where: { ...recipientFilter(recipientId, taskOnly), readAt: null }, data: { readAt: new Date() } });
  }

  async findForRecipient(id: string, recipientId: string): Promise<Notification | null> {
    return this.db.notification.findFirst({ where: { id, recipientId } }) as Promise<Notification | null>;
  }

  async markRead(id: string, recipientId: string): Promise<Notification> {
    await this.db.notification.updateMany({ where: { id, recipientId, readAt: null }, data: { readAt: new Date() } });
    return this.db.notification.findFirstOrThrow({ where: { id, recipientId } }) as Promise<Notification>;
  }
}
