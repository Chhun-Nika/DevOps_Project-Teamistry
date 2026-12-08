import '@fontsource-variable/plus-jakarta-sans';
import { useRef, useState } from 'react';

import type { BoardAssignee, BoardStatus, BoardTask, TaskFields, TaskPriority } from './task-api';
import { TaskDescriptionEditor } from './TaskDescriptionEditor';
import { WorkspaceDialog } from './workspace-ui';

export const priorityNames = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' } as const;
const priorities = ['HIGH', 'MEDIUM', 'LOW'] as const;
const statusNames: Record<string, string> = { TODO: 'Todo', IN_PROGRESS: 'In progress', IN_REVIEW: 'In review', DONE: 'Done' };

export function statusName(status: BoardStatus) {
  return statusNames[status.name] ?? status.name;
}

export function BoardTaskPanel({ task, initialStatusId, statuses, assignees, currentUser, canAssign, onClose, onSave, onDelete }: {
  task?: BoardTask;
  initialStatusId: string;
  statuses: BoardStatus[];
  assignees: BoardAssignee[];
  currentUser: BoardAssignee;
  canAssign: boolean;
  onClose: () => void;
  onSave: (fields: TaskFields, assigneeId: string) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const creating = !task;
  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [assigneeId, setAssigneeId] = useState(task?.assigneeId ?? currentUser.id);
  const [statusId, setStatusId] = useState(initialStatusId);
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'MEDIUM');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);

  async function submit() {
    if (pending || confirmDiscard) return;
    if (!confirmDelete && !title.trim()) {
      setTitleError(true);
      titleInput.current?.focus();
      return;
    }
    setPending(true);
    setError('');
    try {
      if (confirmDelete) await onDelete();
      else await onSave({ title: title.trim(), description: description.trim() ? description : null, statusId, priority }, assigneeId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the task. Please try again.');
      setPending(false);
    }
  }

  function keepEditing() {
    setConfirmDiscard(false);
    window.requestAnimationFrame(() => titleInput.current?.focus());
  }

  function close() {
    if (pending) return;
    if (confirmDiscard) { keepEditing(); return; }
    if (creating && (title || description || assigneeId !== currentUser.id || statusId !== initialStatusId || priority !== 'MEDIUM')) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  }

  const hasSelectedAssignee = assignees.some(assignee => assignee.id === assigneeId);
  return (
    <WorkspaceDialog title={confirmDelete ? 'Delete task' : creating ? 'Create task' : 'Edit task'}
      description={creating ? 'Add a new task to your board.' : undefined}
      onClose={close} variant={creating ? 'task-create' : 'side'} initialFocus={titleInput} closeDisabled={pending}>
      <form className={creating ? 'task-create-form' : 'board-panel-form'}
        noValidate aria-busy={pending} onSubmit={event => { event.preventDefault(); void submit(); }}>
        <div className={creating ? 'task-create-body' : undefined}>
          <fieldset className="grid min-w-0 gap-4" disabled={pending}>
          {confirmDiscard ? (
            <div className="task-create-discard">
              <h3 className="text-sm font-bold">Discard this task draft?</h3>
              <p className="text-sm text-app-muted">Your unsaved changes will be lost.</p>
            </div>
          ) : confirmDelete ? (
            <p className="break-words text-sm">Delete “{task?.title}”? This will remove it from the board.</p>
          ) : (
            <div className="board-panel-fields">
              <div className="board-panel-details">
                <label className="board-field">
                  Title
                  <input ref={titleInput} required className="workspace-input" value={title} maxLength={200}
                    aria-invalid={titleError} aria-describedby={titleError ? 'board-title-error' : undefined}
                    onChange={event => { setTitle(event.target.value); setTitleError(false); }} />
                  {titleError && <span id="board-title-error" role="alert" className="text-error">Add a task title</span>}
                </label>
                <TaskDescriptionEditor value={description} onChange={setDescription} />
              </div>
              <section className="board-panel-settings" aria-labelledby="board-panel-settings-title">
                <h3 id="board-panel-settings-title" className="text-sm font-bold">{creating ? 'Task details' : 'Task settings'}</h3>
                {canAssign ? (
                  <label className="board-field">
                    Assignee
                    <select className="workspace-input" value={assigneeId} onChange={event => setAssigneeId(event.target.value)}>
                      {!hasSelectedAssignee && <option value={assigneeId}>{task?.assignee?.name ?? 'Current assignee'}</option>}
                      {assignees.map(assignee => (
                        <option key={assignee.id} value={assignee.id}>
                          {assignee.name}{assignee.id === currentUser.id ? ' (you)' : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div className="board-field">
                    <span>Assignee</span>
                    <p className="font-normal text-app-muted">
                      {assigneeId === currentUser.id ? `${currentUser.name} (you)` : task?.assignee?.name ?? 'Current assignee'}
                    </p>
                  </div>
                )}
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
              </section>
            </div>
          )}
          {error && !confirmDiscard && <p role="alert" className="text-sm text-error">{error}</p>}
          </fieldset>
        </div>
        <div className={creating ? 'board-dialog-actions task-create-footer' : 'board-dialog-actions'}>
          {task && !confirmDelete && (
            <button type="button" className="board-delete" disabled={pending}
              onClick={() => { setError(''); setConfirmDelete(true); }}>Delete</button>
          )}
          {confirmDiscard ? (
            <>
              <button type="button" className="workspace-button" ref={button => button?.focus()} onClick={keepEditing}>
                Keep editing
              </button>
              <button type="button" className="workspace-button team-danger-button" onClick={onClose}>Discard draft</button>
            </>
          ) : (
            <>
              <button type="button" className="workspace-button" disabled={pending}
                ref={button => { if (confirmDelete && button?.isConnected && !pending) button.focus(); }}
                onClick={confirmDelete ? () => { setError(''); setConfirmDelete(false); } : close}>Cancel</button>
              <button type="submit" className={`workspace-button ${confirmDelete ? 'team-danger-button' : 'workspace-button-primary'}`}
                disabled={pending}>{confirmDelete ? 'Delete task' : creating ? pending ? 'Creating task…' : 'Create task' : 'Save task'}</button>
            </>
          )}
        </div>
      </form>
    </WorkspaceDialog>
  );
}
