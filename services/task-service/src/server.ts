import 'dotenv/config';
import { createApp } from './app';
import type { MembershipChecker } from './membership';
import { prisma } from './prisma';
import { PrismaTaskStore } from './prisma-task-store';
import { TaskLifecycleService } from './task-lifecycle';
import { registerTeamTaskCounts } from './team-task-counts';

const port = Number(process.env.PORT ?? 3002);
const unavailableMemberships: MembershipChecker = { getMembership: async () => null };
const app = createApp(new TaskLifecycleService(new PrismaTaskStore(prisma), unavailableMemberships));

registerTeamTaskCounts(app, async teamIds => {
  const rows = await prisma.task.groupBy({
    by: ['teamId'],
    where: { teamId: { in: teamIds }, deletedAt: null, completedAt: null },
    _count: { _all: true },
  });
  const counts = Object.fromEntries(teamIds.map(id => [id, 0]));
  for (const row of rows) counts[row.teamId] = row._count._all;
  return counts;
});

app.listen(port, () => {
  console.log(JSON.stringify({ level: 'info', service: 'task-service', message: `Listening on port ${port}` }));
});
