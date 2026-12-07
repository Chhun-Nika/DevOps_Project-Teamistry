import { timingSafeEqual } from 'node:crypto';

import type { Express } from 'express';
import { z } from 'zod';

const input = z.strictObject({ teamIds: z.array(z.uuid()).min(1).max(100) });

export function registerTeamTaskCounts(
  app: Express,
  countOpenTasks: (teamIds: string[]) => Promise<Record<string, number>>,
) {
  app.post('/internal/teams/open-task-counts', async (request, response) => {
    const configured = process.env.INTERNAL_SERVICE_TOKEN;
    const supplied = request.get('x-service-token');
    if (!configured || configured.startsWith('replace-with-') || !supplied ||
      Buffer.byteLength(configured) !== Buffer.byteLength(supplied) ||
      !timingSafeEqual(Buffer.from(configured), Buffer.from(supplied))) {
      response.status(401).json({ error: 'Service authorization required.' });
      return;
    }

    const body = input.safeParse(request.body);
    if (!body.success) {
      response.status(400).json({ error: 'Provide one to one hundred team IDs.' });
      return;
    }

    const teamIds = [...new Set(body.data.teamIds)];
    response.set('Cache-Control', 'no-store').json({ counts: await countOpenTasks(teamIds) });
  });
}
