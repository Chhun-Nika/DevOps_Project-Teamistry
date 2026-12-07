import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';
import { NotificationInboxService, taskNotificationTypes, type Notification, type NotificationEvent, type NotificationStore } from '../src/inbox';

class MemoryNotificationStore implements NotificationStore {
  readonly records: Notification[] = [];
  private sequence = 0;

  async createIfAbsent(event: NotificationEvent): Promise<Notification> {
    const existing = this.records.find((record) => record.sourceEventId === event.sourceEventId && record.recipientId === event.recipientId);
    if (existing) return existing;
    const now = new Date();
    const record: Notification = { ...event, id: `dba68c40-4e45-43ae-b581-${String(++this.sequence).padStart(12, "0")}`, readAt: null, createdAt: now, updatedAt: now };
    this.records.push(record);
    return record;
  }

  async listForRecipient(recipientId: string, taskOnly?: boolean) {
    return this.records.filter(record => record.recipientId === recipientId &&
      (!taskOnly || taskNotificationTypes.some(type => type === record.eventType)));
  }
  async countUnreadForRecipient(recipientId: string, taskOnly?: boolean) {
    return (await this.listForRecipient(recipientId, taskOnly)).filter(record => !record.readAt).length;
  }
  async markAllReadForRecipient(recipientId: string, taskOnly?: boolean) {
    for (const record of await this.listForRecipient(recipientId, taskOnly)) {
      if (!record.readAt) record.readAt = new Date();
    }
  }
  async findForRecipient(id: string, recipientId: string) { return this.records.find((record) => record.id === id && record.recipientId === recipientId) ?? null; }
  async markRead(id: string, recipientId: string) {
    const record = this.records.find((item) => item.id === id && item.recipientId === recipientId)!;
    record.readAt = new Date();
    return record;
  }
}

const event = (recipientId: string, sourceEventId = 'event-1'): NotificationEvent => ({
  sourceEventId,
  recipientId,
  eventType: 'TASK_ASSIGNED',
  title: 'Task assigned',
  body: 'You were assigned a task.',
  payload: { taskId: 'task-1' },
  linkedTaskId: 'task-1',
  linkedTeamId: 'team-1'
});

describe('NotificationInboxService', () => {
  it('deduplicates redelivered events per recipient', async () => {
    const store = new MemoryNotificationStore();
    const inbox = new NotificationInboxService(store);

    await inbox.ingest(event('user-1'));
    await inbox.ingest(event('user-1'));
    await inbox.ingest(event('user-2'));

    expect(store.records).toHaveLength(2);
  });

  it('isolates inboxes and marks only the recipient own record as read', async () => {
    const store = new MemoryNotificationStore();
    const inbox = new NotificationInboxService(store);
    const own = await inbox.ingest(event('user-1'));
    await inbox.ingest(event('user-2', 'event-2'));

    expect(await inbox.list('user-1')).toHaveLength(1);
    await expect(inbox.markRead(own.id, 'user-2')).rejects.toThrow('Notification not found');
    await inbox.markRead(own.id, 'user-1');
    expect((await inbox.list('user-1'))[0].readAt).toBeInstanceOf(Date);
  });
});

describe('Notification inbox API', () => {
  const secret = 'test-notification-secret-for-api-checks';
  const serviceToken = 'notification-test-service-token';
  const alice = '6cc53717-8477-4a96-be8d-70f4c0cee870';
  const bob = '070da292-e61b-462f-bb8a-56d093d23ff6';
  const previousEnv = process.env;

  beforeEach(() => {
    process.env = { ...previousEnv, JWT_SECRET: secret, INTERNAL_SERVICE_TOKEN: serviceToken };
  });
  afterEach(() => { process.env = previousEnv; });

  function authorization(userId: string, tokenUse = 'access') {
    return `Bearer ${jwt.sign({ tokenUse }, secret, { subject: userId, expiresIn: '15m' })}`;
  }

  it('requires a bearer access token and isolates list, count, and read changes by recipient', async () => {
    const store = new MemoryNotificationStore();
    const inbox = new NotificationInboxService(store);
    const own = await inbox.ingest(event(alice));
    await inbox.ingest(event(alice, 'event-2'));
    await inbox.ingest(event(bob));
    const app = createApp(inbox);
    const authenticated = (route: string, userId: string) =>
      request(app).get(route).set('Authorization', authorization(userId));

    expect((await request(app).get('/notifications').set('x-user-id', alice)).status).toBe(401);
    expect((await request(app).get('/notifications').set('Authorization', authorization(alice, 'refresh'))).status).toBe(401);
    const list = await authenticated('/notifications', alice).set('x-user-id', bob);
    expect(list.status).toBe(200);
    expect(list.body.map((item: Notification) => item.recipientId)).toEqual([alice, alice]);
    expect((await authenticated('/notifications/unread-count', alice)).body).toEqual({ unreadCount: 2 });

    const path = `/notifications/${own.id}/read`;
    expect((await request(app).patch(path).set('Authorization', authorization(bob))).status).toBe(404);
    const read = await request(app).patch(path).set('Authorization', authorization(alice));
    expect(read.status).toBe(200);
    expect(read.body.readAt).not.toBeNull();
    expect((await authenticated('/notifications/unread-count', alice)).body).toEqual({ unreadCount: 1 });

    expect((await request(app).patch('/notifications/read-all').set('Authorization', authorization(alice))).status).toBe(204);
    expect((await authenticated('/notifications/unread-count', alice)).body).toEqual({ unreadCount: 0 });
    expect((await authenticated('/notifications/unread-count', bob)).body).toEqual({ unreadCount: 1 });
  });

  it('accepts an event once from an authenticated producer', async () => {
    const store = new MemoryNotificationStore();
    const app = createApp(new NotificationInboxService(store));
    const body = event(alice);
    const path = '/internal/notifications/events';
    expect((await request(app).post(path).send(body)).status).toBe(401);
    const first = await request(app).post(path).set('X-Service-Token', serviceToken).send(body);
    const retry = await request(app).post(path).set('X-Service-Token', serviceToken).send(body);
    expect(first.status).toBe(201);
    expect(retry.body.id).toBe(first.body.id);
    expect(store.records).toHaveLength(1);
    expect(store.records[0].linkedTaskId).toBe('task-1');
  });

  it('accepts invitation events and excludes them from task-only unread counts', async () => {
    const app = createApp(new NotificationInboxService(new MemoryNotificationStore()));
    const invitation = { ...event(alice), eventType: 'INVITATION_CREATED', linkedTaskId: null };
    const created = await request(app).post('/internal/notifications/events')
      .set('X-Service-Token', serviceToken).send(invitation);
    expect(created.status).toBe(201);

    const count = (suffix: string) => request(app).get(`/notifications/unread-count${suffix}`)
      .set('Authorization', authorization(alice));
    expect((await count('')).body).toEqual({ unreadCount: 1 });
    expect((await count('?kind=task')).body).toEqual({ unreadCount: 0 });
  });
});
