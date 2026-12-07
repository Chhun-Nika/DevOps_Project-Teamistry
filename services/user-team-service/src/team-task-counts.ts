import { z } from 'zod';

const result = z.object({ counts: z.record(z.uuid(), z.number().int().nonnegative()) });

export async function readOpenTaskCounts(teamIds: string[]) {
  const baseUrl = process.env.TASK_SERVICE_URL;
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!teamIds.length || !baseUrl || !token || token.startsWith('replace-with-')) return;

  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/internal/teams/open-task-counts`, {
      method: 'POST',
      signal: AbortSignal.timeout(1500),
      headers: { 'Content-Type': 'application/json', 'X-Service-Token': token },
      body: JSON.stringify({ teamIds }),
    });
    if (!response.ok) return;
    return result.safeParse(await response.json()).data?.counts;
  } catch {
    return;
  }
}
