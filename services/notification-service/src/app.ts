import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { z } from 'zod';
import { NotificationInboxService, NotificationNotFoundError, notificationEventTypes } from './inbox';
import { hasServiceToken, readAccessSubject } from './request-auth';
import { requestLogging } from './observability';

export function createApp(inbox?: NotificationInboxService) {
const app = express();

app.use(helmet());
app.use(requestLogging('notification-service'));
app.use(cors());
app.use(express.json());

app.get('/health', (_request, response) => {
  response.status(200).json({ status: 'ok', service: 'notification-service' });
});

if (inbox) {
  const authenticated = (handler: (request: express.Request, response: express.Response, userId: string) => Promise<void>) =>
    safe(async (request, response) => {
      const userId = readAccessSubject(request.get('authorization'));
      if (!userId) { response.status(401).json({ error: 'Authentication required.' }); return; }
      response.set('Cache-Control', 'no-store');
      await handler(request, response, userId);
    });
  const event = z.object({
    sourceEventId: z.string().min(1),
    recipientId: z.string().min(1),
    eventType: z.enum(notificationEventTypes),
    title: z.string().min(1).max(200),
    body: z.string().min(1).max(5000),
    payload: z.record(z.string(), z.unknown()).default({}),
    linkedTaskId: z.string().nullable().optional().default(null),
    linkedTeamId: z.string().nullable().optional().default(null)
  });
  const safe = (handler: (request: express.Request, response: express.Response) => Promise<void>) => async (request: express.Request, response: express.Response) => {
    try { await handler(request, response); }
    catch (error) {
      if (error instanceof NotificationNotFoundError) response.status(404).json({ error: error.message });
      else if (error instanceof z.ZodError) response.status(400).json({ error: error.message });
      else throw error;
    }
  };

  app.get('/notifications', authenticated(async (request, response, userId) => {
    response.json(await inbox.list(userId, request.query.kind === 'task'));
  }));

  app.get('/notifications/unread-count', authenticated(async (request, response, userId) => {
    response.json({ unreadCount: await inbox.unreadCount(userId, request.query.kind === 'task') });
  }));

  app.patch('/notifications/read-all', authenticated(async (request, response, userId) => {
    await inbox.markAllRead(userId, request.query.kind === 'task');
    response.status(204).end();
  }));

  app.patch('/notifications/:notificationId/read', authenticated(async (request, response, userId) => {
    const id = z.uuid().parse(request.params.notificationId);
    response.json(await inbox.markRead(id, userId));
  }));

  app.post('/internal/notifications/events', safe(async (request, response) => {
    if (!hasServiceToken(request.get('x-service-token'))) {
      response.status(401).json({ error: 'Service authorization required.' });
      return;
    }
    response.status(201).json(await inbox.ingest(event.parse(request.body)));
  }));
}

return app;
}

export const app = createApp();
