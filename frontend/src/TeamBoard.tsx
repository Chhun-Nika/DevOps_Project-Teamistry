import {
  closestCenter, DndContext, DragOverlay, KeyboardSensor, pointerWithin, PointerSensor,
  useDraggable, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core';
import type { CollisionDetection, DragEndEvent, KeyboardCoordinateGetter } from '@dnd-kit/core';
import { Plus, Search } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { BoardTaskPanel, priorityNames, statusName } from './BoardTaskPanel';
import { assignTask, createTask, deleteTask, editTask, loadBoard, moveTask } from './task-api';
import type { Board, BoardAssignee, BoardStatus, BoardTask, TaskFields } from './task-api';
import type { TeamMember } from './user-team-api';

const columnCollision: CollisionDetection = args =>
  args.pointerCoordinates ? pointerWithin(args) : closestCenter(args);

const jumpColumn: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
  if (event.code !== 'ArrowLeft' && event.code !== 'ArrowRight') return;
  event.preventDefault();
  const columns = context.droppableContainers.getEnabled();
  const current = columns.findIndex(column => column.id === (context.over?.id ?? context.active?.data.current?.statusId));
  const target = columns[current + (event.code === 'ArrowLeft' ? -1 : 1)];
  const rect = target && context.droppableRects.get(target.id);
  const card = context.collisionRect;
  if (!rect || !card || current < 0) return;
  return {
    x: currentCoordinates.x + rect.left + rect.width / 2 - (card.left + card.width / 2),
    y: currentCoordinates.y,
  };
};

const dragInstructions = {
  draggable: 'Press Enter to edit. To move this task, press Space, then use the left and right arrow keys. Press Space to drop or Escape to cancel.',
};

function CardContents({ task }: { task: BoardTask }) {
  return (
    <>
      <span className="board-card-title">{task.title}</span>
      <span className="board-card-meta">
        <span className="board-card-label">{task.label}</span>
        <span className="board-priority" data-priority={task.priority}>
          <span aria-hidden="true" />{priorityNames[task.priority]}
        </span>
        {task.assignee && (
          <span className="board-assignee" role="img" aria-label={`Assigned to ${task.assignee.name}`} title={task.assignee.name}>
            {task.assignee.avatar}
          </span>
        )}
      </span>
    </>
  );
}

function TaskCard({ task, done, moving, onOpen }: {
  task: BoardTask; done: boolean; moving: boolean; onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id, data: { statusId: task.statusId }, disabled: moving, attributes: { roleDescription: 'task' },
  });
  return (
    <button ref={setNodeRef} type="button" className="board-card"
      data-task-id={task.id} data-done={done} data-dragging={isDragging}
      {...attributes} {...listeners} onClick={() => { if (!moving) onOpen(); }}>
      <CardContents task={task} />
    </button>
  );
}

function Column({ status, tasks, moving, onAdd, onOpen }: {
  status: BoardStatus; tasks: BoardTask[]; moving: Set<string>; onAdd: () => void; onOpen: (task: BoardTask) => void;
}) {
  const headingId = useId();
  const { setNodeRef, isOver } = useDroppable({ id: status.id });
  const name = statusName(status);
  return (
    <section ref={setNodeRef} className="board-column" data-over={isOver} aria-labelledby={headingId}>
      <header className="board-column-header">
        <h2 id={headingId}>{name} <span className="board-count" aria-label={`${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`}>{tasks.length}</span></h2>
        <button className="board-add-icon" type="button" aria-label={`Add task to ${name}`} onClick={onAdd}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </header>
      <div className="board-cards">
        {tasks.map(task => <TaskCard key={task.id} task={task} done={status.isDone} moving={moving.has(task.id)} onOpen={() => onOpen(task)} />)}
      </div>
      <button className="board-add-task" type="button" onClick={onAdd}>
        <Plus size={15} aria-hidden="true" /> Add task
      </button>
    </section>
  );
}

function BoardSkeleton() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">Loading task board</p>
      <div className="board-columns" aria-hidden="true">
        {[0, 1, 2, 3].map(column => (
          <div key={column} className="board-column board-skeleton">
            <span /><span /><span />
          </div>
        ))}
      </div>
    </div>
  );
}

export function TeamBoard({ teamId, accessToken, currentUser, members, canAssign }: {
  teamId: string; accessToken: string; currentUser: BoardAssignee; members?: TeamMember[]; canAssign: boolean;
}) {
  const [board, setBoard] = useState<Board>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [filter, setFilter] = useState('');
  const [editor, setEditor] = useState<{ task?: BoardTask; statusId: string }>();
  const [dragTask, setDragTask] = useState<BoardTask>();
  const [moving, setMoving] = useState(new Set<string>());
  const [toast, setToast] = useState<{ message: string; error: boolean; key: number }>();
  const boardRef = useRef<HTMLElement>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter', 'Tab'] },
      coordinateGetter: jumpColumn,
      scrollBehavior: 'auto',
    }),
  );

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    setError('');
    async function fetchBoard() {
      try {
        const result = await loadBoard(accessToken, teamId, controller.signal);
        if (controller.signal.aborted) return;
        setBoard(result);
        if (!result.statuses.length) timer = window.setTimeout(() => void fetchBoard(), 4000);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : 'Could not load the board.');
        }
      }
    }
    void fetchBoard();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [accessToken, teamId, retry]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(undefined), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function announce(message: string, error = false) {
    setToast(previous => ({ message, error, key: (previous?.key ?? 0) + 1 }));
  }

  function focusTask(id?: string) {
    window.requestAnimationFrame(() => {
      const card = id && boardRef.current?.querySelector<HTMLButtonElement>(`[data-task-id="${CSS.escape(id)}"]`);
      (card || newButton.current)?.focus();
    });
  }

  async function drop({ active, over, activatorEvent }: DragEndEvent) {
    setDragTask(undefined);
    const task = board?.tasks.find(item => item.id === active.id);
    if (!task || !over || over.id === task.statusId || moving.has(task.id)) return;
    const target = String(over.id);
    const keyboard = activatorEvent instanceof KeyboardEvent;
    setMoving(previous => new Set(previous).add(task.id));
    updateCard(task.id, { statusId: target });
    if (keyboard) focusTask(task.id);
    try {
      updateCard(task.id, await moveTask(accessToken, task.id, target));
      announce('Task updated');
    } catch {
      updateCard(task.id, { statusId: task.statusId });
      if (keyboard) focusTask(task.id);
      announce('Could not move task. The original status was restored.', true);
    } finally {
      setMoving(previous => {
        const next = new Set(previous);
        next.delete(task.id);
        return next;
      });
    }
  }

  function updateCard(id: string, fields: Partial<BoardTask>) {
    setBoard(current => current && {
      ...current, tasks: current.tasks.map(task => task.id === id ? { ...task, ...fields } : task),
    });
  }

  const assignees = [currentUser, ...(members ?? []).filter(member => member.userId !== currentUser.id).map(member => {
    const name = member.displayName?.trim() || member.username;
    return { id: member.userId, name, avatar: Array.from(name)[0]?.toLocaleUpperCase() ?? '' };
  })];
  const editedTask = board?.tasks.find(task => task.id === editor?.task?.id);

  async function save(fields: TaskFields, assigneeId: string) {
    if (editor?.task) {
      if (!editedTask) throw new Error('This task is no longer on the board.');
      const { id } = editedTask;
      const assigneeChanged = canAssign && assigneeId !== editedTask.assigneeId;
      if (assigneeChanged) {
        const reassigned = await assignTask(accessToken, id, assigneeId);
        updateCard(id, { ...reassigned, assignee: assignees.find(member => member.id === reassigned.assigneeId) ?? null });
      }
      const fieldsChanged = fields.title !== editedTask.title || fields.statusId !== editedTask.statusId ||
        fields.priority !== editedTask.priority || fields.description !== (editedTask.description ?? null);
      if (fieldsChanged) {
        try {
          updateCard(id, await editTask(accessToken, id, fields));
        } catch (error) {
          if (assigneeChanged) throw new Error('The assignee was updated. The other task changes could not be saved. Try saving again.', { cause: error });
          throw error;
        }
      }
      if (assigneeChanged || fieldsChanged) announce('Task updated');
      focusTask(id);
    } else {
      const task = await createTask(accessToken, teamId, {
        ...fields,
        description: fields.description ?? undefined,
        assigneeId: canAssign ? assigneeId : undefined,
      });
      setBoard(current => current && {
        ...current,
        tasks: [...current.tasks, { ...task, label: 'Task', assignee: assignees.find(member => member.id === task.assigneeId) ?? null }],
      });
      announce('Task created');
    }
    setEditor(undefined);
  }

  async function remove() {
    const id = editor?.task?.id;
    if (!id) return;
    await deleteTask(accessToken, id);
    setBoard(current => current && { ...current, tasks: current.tasks.filter(task => task.id !== id) });
    setEditor(undefined);
    announce('Task deleted');
    focusTask();
  }

  const statuses = board?.statuses ?? [];
  const firstStatus = statuses.find(status => status.name === 'TODO') ?? statuses[0];
  const query = filter.trim().toLocaleLowerCase();
  const visible = board?.tasks.filter(task => task.title.toLocaleLowerCase().includes(query)) ?? [];

  return (
    <section className="team-kanban" aria-label="Task board" ref={boardRef}>
      <div className="board-toolbar">
        <label className="team-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Filter tasks</span>
          <input className="workspace-input" type="search" placeholder="Filter tasks" value={filter}
            onChange={event => setFilter(event.target.value)} />
        </label>
        <button ref={newButton} className="workspace-button workspace-button-primary" type="button" disabled={!firstStatus}
          onClick={() => { if (firstStatus) setEditor({ statusId: firstStatus.id }); }}>
          <Plus size={16} aria-hidden="true" /> New task
        </button>
      </div>
      {error ? (
        <div className="board-load-error">
          <p role="alert">{error}</p>
          <button className="workspace-button" type="button" onClick={() => setRetry(value => value + 1)}>Retry</button>
        </div>
      ) : !firstStatus ? <BoardSkeleton /> : (
        <DndContext sensors={sensors} collisionDetection={columnCollision} accessibility={{ screenReaderInstructions: dragInstructions }}
          onDragStart={({ active }) => setDragTask(board?.tasks.find(task => task.id === active.id))}
          onDragEnd={event => void drop(event)} onDragCancel={() => setDragTask(undefined)}>
          <div className="board-columns">
            {statuses.map(status => (
              <Column key={status.id} status={status} tasks={visible.filter(task => task.statusId === status.id)} moving={moving}
                onAdd={() => setEditor({ statusId: status.id })} onOpen={task => setEditor({ task, statusId: status.id })} />
            ))}
          </div>
          <DragOverlay dropAnimation={null}>
            {dragTask && <div className="board-card board-card-overlay" aria-hidden="true"><CardContents task={dragTask} /></div>}
          </DragOverlay>
        </DndContext>
      )}
      {editor && <BoardTaskPanel task={editedTask ?? editor.task} initialStatusId={editor.statusId} statuses={statuses}
        assignees={assignees} currentUser={currentUser} canAssign={canAssign} onClose={() => setEditor(undefined)} onSave={save} onDelete={remove} />}
      {toast && <p key={toast.key} className="team-toast" role={toast.error ? 'alert' : 'status'}>{toast.message}</p>}
    </section>
  );
}
