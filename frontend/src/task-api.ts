export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type BoardStatus = { id: string; name: string; position: number; isDone: boolean };
export type TaskFields = { title: string; description: string | null; priority: TaskPriority; statusId: string };
export type TaskRecord = TaskFields & { id: string; assigneeId: string };
export type BoardAssignee = { id: string; name: string; avatar: string };
export type BoardTask = TaskRecord & { label: string; assignee: BoardAssignee | null };
export type Board = { statuses: BoardStatus[]; tasks: BoardTask[] };

const baseUrl = (import.meta.env.VITE_TASK_API_BASE_URL || 'http://localhost:3002').replace(/\/+$/, '');

async function request<T>(token: string, path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error || 'Could not reach the task board. Please try again.');
  }
  return (response.status === 204 ? undefined : response.json()) as Promise<T>;
}

export const loadBoard = (token: string, teamId: string, signal: AbortSignal) =>
  request<Board>(token, `/teams/${encodeURIComponent(teamId)}/board`, { signal });

export const createTask = (token: string, teamId: string, task: Omit<TaskFields, 'description'> & { description?: string; assigneeId?: string }) =>
  request<TaskRecord>(token, `/teams/${encodeURIComponent(teamId)}/tasks`, {
    method: 'POST', body: JSON.stringify(task),
  });

export const editTask = (token: string, id: string, task: TaskFields) =>
  request<TaskRecord>(token, `/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH', body: JSON.stringify(task),
  });

export const assignTask = (token: string, id: string, assigneeId: string) =>
  request<TaskRecord>(token, `/tasks/${encodeURIComponent(id)}/assignee`, {
    method: 'PATCH', body: JSON.stringify({ assigneeId }),
  });

export const moveTask = (token: string, id: string, statusId: string) =>
  request<TaskRecord>(token, `/tasks/${encodeURIComponent(id)}/status`, {
    method: 'PATCH', body: JSON.stringify({ statusId }),
  });

export const deleteTask = (token: string, id: string) =>
  request<void>(token, `/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
