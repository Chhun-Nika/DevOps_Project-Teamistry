import cors from 'cors';
import express from 'express';
import jwt from 'jsonwebtoken';
import helmet from 'helmet';
import { z } from 'zod';
import { BoardNotReadyError, ForbiddenError, NotFoundError, TaskLifecycleService, ValidationError, taskPriorities } from './task-lifecycle';
import { internalRoutes } from './internal-routes';
import type { PrismaClient } from './generated/prisma/client';
import { MembershipDependencyError } from './membership-http-client';
import { requestLogging } from './observability';

function readAccessSubject(authorization: string | undefined) {
  const token = authorization?.match(/^Bearer (\S+)$/i)?.[1];
  const secret = process.env.JWT_SECRET;
  if (!token || !secret || secret.startsWith('replace-with-') || Buffer.byteLength(secret.trim()) < 32) return;

  try {
    const claims = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof claims === 'string' || claims.tokenUse !== 'access' || typeof claims.exp !== 'number') return;

    const subject = z.uuid().safeParse(claims.sub);
    return subject.success ? subject.data : undefined;
  } catch {
    return;
  }
}

export function createApp(lifecycle?: TaskLifecycleService, db?: PrismaClient) {
  const app = express();

  app.use(helmet());
  app.use(requestLogging('task-service'));
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_request, response) => {
    response.status(200).json({ status: 'ok', service: 'task-service' });
  });

  if (db) app.use(internalRoutes(db));

  if (lifecycle) {
    const boardFields = {
      statusId: z.uuid().optional(),
      priority: z.enum(taskPriorities).optional(),
    };
    const title = z.string().trim().min(1).max(200);
    const createTask = z.object({
      title,
      ...boardFields,
      description: z.string().max(5000).optional(),
      dueDate: z.coerce.date().optional(),
      assigneeId: z.string().min(1).optional(),
    });
    const editTask = z.object({
      title: title.optional(),
      ...boardFields,
      description: z.string().max(5000).nullable().optional(),
      dueDate: z.coerce.date().nullable().optional(),
    });
    const content = z.object({ content: z.string().trim().min(1).max(5000) });

    const authenticate = (handler: (req: express.Request, res: express.Response, actorId: string) => Promise<void>) =>
      async (request: express.Request, response: express.Response) => {
        const actorId = readAccessSubject(request.get('authorization'));
        if (!actorId) { response.status(401).json({ error: 'Authentication required.' }); return; }

        try {
          await handler(request, response, actorId);
        } catch (error) {
          if (error instanceof BoardNotReadyError) {
            response.status(409).json({ error: error.message, code: 'BOARD_NOT_READY' });
          } else if (error instanceof MembershipDependencyError) {
            response.status(503).json({ error: error.message });
          } else if (error instanceof ForbiddenError) {
            response.status(403).json({ error: error.message });
          } else if (error instanceof NotFoundError) {
            response.status(404).json({ error: error.message });
          } else if (error instanceof ValidationError || error instanceof z.ZodError) {
            response.status(400).json({ error: error.message });
          } else {
            throw error;
          }
        }
      };

    const parameter = (req: express.Request, name: string) => String(req.params[name]);
    app.get('/teams/:teamId/board', authenticate(async (req, res, actorId) => {
      const board = await lifecycle.board(actorId, z.uuid().parse(parameter(req, 'teamId')), res.get('X-Correlation-ID'));
      res.set('Cache-Control', 'no-store').json(board);
    }));
    app.post('/teams/:teamId/tasks', authenticate(async (req, res, actorId) => {
      const input = createTask.parse(req.body);
      const task = await lifecycle.create(actorId, parameter(req, 'teamId'), input, res.get('X-Correlation-ID'));
      res.status(201).json(task);
    }));
    app.get('/teams/:teamId/tasks', authenticate(async (req, res, actorId) => { res.json(await lifecycle.list(actorId, parameter(req, 'teamId'))); }));
    app.patch('/tasks/:taskId', authenticate(async (req, res, actorId) => { res.json(await lifecycle.edit(actorId, parameter(req, 'taskId'), editTask.parse(req.body))); }));
    app.patch('/tasks/:taskId/assignee', authenticate(async (req, res, actorId) => { const value = z.object({ assigneeId: z.string().min(1) }).parse(req.body); res.json(await lifecycle.assign(actorId, parameter(req, 'taskId'), value.assigneeId)); }));
    app.patch('/tasks/:taskId/status', authenticate(async (req, res, actorId) => { const value = z.object({ statusId: z.string().uuid() }).parse(req.body); res.json(await lifecycle.move(actorId, parameter(req, 'taskId'), value.statusId)); }));
    app.delete('/tasks/:taskId', authenticate(async (req, res, actorId) => { await lifecycle.softDelete(actorId, parameter(req, 'taskId')); res.status(204).end(); }));
    app.get('/tasks/:taskId/comments', authenticate(async (req, res, actorId) => { res.json(await lifecycle.listComments(actorId, parameter(req, 'taskId'))); }));
    app.post('/tasks/:taskId/comments', authenticate(async (req, res, actorId) => { res.status(201).json(await lifecycle.addComment(actorId, parameter(req, 'taskId'), content.parse(req.body).content)); }));
    app.patch('/comments/:commentId', authenticate(async (req, res, actorId) => { res.json(await lifecycle.editComment(actorId, parameter(req, 'commentId'), content.parse(req.body).content)); }));
    app.delete('/comments/:commentId', authenticate(async (req, res, actorId) => { await lifecycle.softDeleteComment(actorId, parameter(req, 'commentId')); res.status(204).end(); }));
  }
  return app;
}

export const app = createApp();
