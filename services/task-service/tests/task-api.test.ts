import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app';
import { TaskLifecycleService } from '../src/task-lifecycle';

describe('Task API boundary', () => {
  const secret = 'test-task-service-signing-secret-for-api-checks';
  const userId = '5c207c4a-82fb-4bf2-92f0-12f3adb68ad4';
  const teamId = '62e96c59-550b-4c89-9ef6-598b34925d5e';
  const previousSecret = process.env.JWT_SECRET;
  const authorization = () => `Bearer ${jwt.sign({ tokenUse: 'access' }, secret, { subject: userId, expiresIn: '15m' })}`;
  beforeEach(() => { process.env.JWT_SECRET = secret; });
  afterEach(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  it('returns the board in one authenticated request', async () => {
    const board = { statuses: [{ id: 'todo' }], tasks: [] };
    const lifecycle = { board: jest.fn().mockResolvedValue(board) } as unknown as TaskLifecycleService;
    const app = createApp(lifecycle);
    const path = `/teams/${teamId}/board`;

    expect((await request(app).get(path).set('x-user-id', userId)).status).toBe(401);
    const response = await request(app).get(path).set('Authorization', authorization())
      .set('X-Correlation-ID', 'board-request-id');
    expect(response.status).toBe(200);
    expect(response.body).toEqual(board);
    expect(lifecycle.board).toHaveBeenCalledTimes(1);
    expect(response.headers['x-correlation-id']).toBe('board-request-id');
    expect(lifecycle.board).toHaveBeenCalledWith(userId, teamId, 'board-request-id');
  });

  it('passes the authenticated actor to the lifecycle service when creating a task', async () => {
    const lifecycle = {
      create: jest.fn().mockResolvedValue({ id: 'task-1', title: 'Review' })
    } as unknown as TaskLifecycleService;

    const response = await request(createApp(lifecycle))
      .post('/teams/team-1/tasks')
      .set('Authorization', authorization())
      .send({ title: 'Review' });

    expect(response.status).toBe(201);
    expect(lifecycle.create).toHaveBeenCalledWith(userId, 'team-1', {
      title: 'Review'
    }, response.headers['x-correlation-id']);
    expect(response.headers['x-correlation-id']).toBeTruthy();
  });

  it('rejects invalid task input before calling the lifecycle service', async () => {
    const lifecycle = { create: jest.fn() } as unknown as TaskLifecycleService;

    const response = await request(createApp(lifecycle))
      .post('/teams/team-1/tasks')
      .set('Authorization', authorization())
      .send({ title: '' });

    expect(response.status).toBe(400);
    expect(lifecycle.create).not.toHaveBeenCalled();
  });
});
