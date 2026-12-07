import { useState } from 'react';

import type { BoardStatus, BoardTask, TaskFields, TaskPriority } from './task-api';
import { WorkspaceDialog } from './workspace-ui';

export const priorityNames = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' } as const;
const priorities = ['HIGH', 'MEDIUM', 'LOW'] as const;
const statusNames: Record<string, string> = { TODO: 'Todo', IN_PROGRESS: 'In progress', IN_REVIEW: 'In review', DONE: 'Done' };

export function statusName(status: BoardStatus) {
  return statusNames[status.name] ?? status.name;
}

export function BoardTaskDialog({ task, initialStatusId, statuses, onClose, onSave, onDelete }: {
  task?: BoardTask;
  initialStatusId: string;
  statuses: BoardStatus[];
  onClose: () => void;
  onSave: (fields: TaskFields) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [statusId, setStatusId] = useState(initialStatusId);
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'MEDIUM');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function submit() {
    if (!title.trim()) { setTitleError(true); return; }
    if (pending) return;
    setPending(true);
    setError('');
    try {
      if (confirmDelete) await onDelete();
      else await onSave({ title: title.trim(), statusId, priority });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the task. Please try again.');
      setPending(false);
    }
  }

  const close = () => { if (!pending) onClose(); };
  return (
    <WorkspaceDialog title={confirmDelete ? 'Delete task' : task ? 'Edit task' : 'New task'} onClose={close}>
      <form className="grid gap-4" noValidate onSubmit={event => { event.preventDefault(); void submit(); }}>
        {confirmDelete ? (
          <p className="break-words text-sm">Delete “{task?.title}”? This will remove it from the board.</p>
        ) : (
          <>
            <label className="board-field">
              Title
              <input autoFocus required className="workspace-input" value={title} maxLength={200}
                aria-invalid={titleError} aria-describedby={titleError ? 'board-title-error' : undefined}
                onChange={event => { setTitle(event.target.value); setTitleError(false); }} />
              {titleError && <span id="board-title-error" role="alert" className="text-error">Add a task title</span>}
            </label>
            <label className="board-field">
              Status
              <select className="workspace-input" value={statusId} onChange={event => setStatusId(event.target.value)}>
                {statuses.map(status => <option key={status.id} value={status.id}>{statusName(status)}</option>)}
              </select>
            </label>
            <label className="board-field">
              Priority
              <select className="workspace-input" value={priority} onChange={event => setPriority(event.target.value as TaskPriority)}>
                {priorities.map(value => <option key={value} value={value}>{priorityNames[value]}</option>)}
              </select>
            </label>
          </>
        )}
        {error && <p role="alert" className="text-sm text-error">{error}</p>}
        <div className="board-dialog-actions">
          {task && !confirmDelete && (
            <button type="button" className="board-delete" disabled={pending}
              onClick={() => { setError(''); setConfirmDelete(true); }}>Delete</button>
          )}
          <button type="button" className="workspace-button" disabled={pending}
            ref={button => { if (confirmDelete && button?.isConnected && !pending) button.focus(); }}
            onClick={confirmDelete ? () => { setError(''); setConfirmDelete(false); } : close}>Cancel</button>
          <button type="submit" className={`workspace-button ${confirmDelete ? 'team-danger-button' : 'workspace-button-primary'}`}
            disabled={pending}>{confirmDelete ? 'Delete task' : 'Save task'}</button>
        </div>
      </form>
    </WorkspaceDialog>
  );
}
