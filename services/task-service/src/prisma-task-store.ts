import type { PrismaClient } from './generated/prisma/client';
import type { Comment, Status, Task, TaskEvent, TaskStore } from './task-lifecycle';

/** Prisma implementation; lifecycle rules stay database-agnostic and testable. */
export class PrismaTaskStore implements TaskStore {
  constructor(private readonly db: PrismaClient) {}
  async listStatuses(teamId: string) {
    return this.db.boardStatus.findMany({
      where: { teamId, deletedAt: null },
      orderBy: { position: 'asc' },
      select: { id: true, name: true, position: true, isDone: true }
    });
  }
  async firstStatus(teamId: string): Promise<Status | null> { return this.db.boardStatus.findFirst({ where: { teamId, deletedAt: null }, orderBy: { position: 'asc' } }) as Promise<Status | null>; }
  async getStatus(id: string): Promise<Status | null> { return this.db.boardStatus.findUnique({ where: { id } }) as Promise<Status | null>; }
  async getTask(id: string): Promise<Task | null> { return this.db.task.findUnique({ where: { id } }) as Promise<Task | null>; }
  async listTasks(teamId: string): Promise<Task[]> { return this.db.task.findMany({ where: { teamId, deletedAt: null }, orderBy: { createdAt: 'asc' } }) as Promise<Task[]>; }
  async createTask(data: Omit<Task, 'id' | 'deletedAt' | 'taskNumber'>): Promise<Task> {
    return this.db.$transaction(async tx => {
      const sequence = await tx.taskSequence.upsert({
        where: { teamId: data.teamId },
        create: { teamId: data.teamId, nextNumber: 2 },
        update: { nextNumber: { increment: 1 } }
      });
      return tx.task.create({ data: { ...data, taskNumber: sequence.nextNumber - 1 } }) as Promise<Task>;
    });
  }
  async updateTask(id: string, data: Partial<Omit<Task, 'id' | 'teamId' | 'creatorId'>>, events: TaskEvent[] = []): Promise<Task> {
    return this.db.$transaction(async tx => {
      const task = await tx.task.update({ where: { id }, data });
      for (const event of events) await tx.taskOutboxEvent.create({ data: event as never });
      return task;
    });
  }
  async createOutbox(data: TaskEvent): Promise<void> { await this.db.taskOutboxEvent.create({ data: data as never }); }
  async listComments(taskId: string): Promise<Comment[]> { return this.db.comment.findMany({ where: { taskId }, orderBy: { createdAt: 'asc' } }) as Promise<Comment[]>; }
  async createComment(data: Omit<Comment, 'id' | 'deletedAt' | 'createdAt'>): Promise<Comment> { return this.db.comment.create({ data }) as Promise<Comment>; }
  async getComment(id: string): Promise<Comment | null> { return this.db.comment.findUnique({ where: { id } }) as Promise<Comment | null>; }
  async updateComment(id: string, data: Partial<Pick<Comment, 'content' | 'deletedAt'>>): Promise<Comment> { return this.db.comment.update({ where: { id }, data }) as Promise<Comment>; }
}
