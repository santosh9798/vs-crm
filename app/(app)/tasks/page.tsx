"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { useDemo, useUserMap } from "@/lib/demo-store";
import { formatDateTime } from "@/lib/format";
import type { Todo, TodoStatus } from "@/lib/types";

type Draft = {
  title: string;
  notes: string;
  dueAt: string;
  remindAt: string;
};

const emptyDraft = (): Draft => ({ title: "", notes: "", dueAt: "", remindAt: "" });

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string) {
  if (!value.trim()) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function shiftLocal(dueLocal: string, minutes: number) {
  const due = new Date(dueLocal);
  if (Number.isNaN(due.getTime())) return "";
  due.setMinutes(due.getMinutes() + minutes);
  return toLocalInput(due.toISOString());
}

export default function TasksPage() {
  const { state, currentUser, isAdmin, addTodo, updateTodo, setTodoStatus, deleteTodo, toast } = useDemo();
  const users = useUserMap();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [status, setStatus] = useState<"" | TodoStatus>("open");
  const [ownerId, setOwnerId] = useState("");
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const query = q.trim().toLowerCase();
    return state.todos.filter((task) => {
      if (status && task.status !== status) return false;
      if (ownerId && task.ownerId !== ownerId) return false;
      if (!query) return true;
      return task.title.toLowerCase().includes(query) || task.notes.toLowerCase().includes(query);
    });
  }, [state.todos, status, ownerId, q]);

  const reset = () => {
    setDraft(emptyDraft());
    setEditingId(null);
  };

  const save = async () => {
    const title = draft.title.trim();
    if (!title) {
      toast("Add a task title", "err");
      return;
    }
    const payload = {
      title,
      notes: draft.notes.trim(),
      dueAt: fromLocalInput(draft.dueAt),
      remindAt: fromLocalInput(draft.remindAt),
    };
    setBusy(true);
    try {
      if (editingId) await updateTodo({ id: editingId, ...payload });
      else await addTodo(payload);
      reset();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save task", "err");
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (task: Todo) => {
    setEditingId(task.id);
    setDraft({
      title: task.title,
      notes: task.notes,
      dueAt: toLocalInput(task.dueAt),
      remindAt: toLocalInput(task.remindAt),
    });
  };

  const toggle = async (task: Todo) => {
    try {
      await setTodoStatus(task.id, task.status === "done" ? "open" : "done");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update task", "err");
    }
  };

  const remove = async (task: Todo) => {
    if (!window.confirm(`Delete “${task.title}”?`)) return;
    try {
      await deleteTodo(task.id);
      if (editingId === task.id) reset();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete task", "err");
    }
  };

  return (
    <div>
      <PageHeader
        title="Tasks"
        subtitle={
          isAdmin
            ? "Add your own to-dos. You can see every person’s tasks."
            : "Add your own to-dos. You only see tasks you created."
        }
      />

      <Card className="mb-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="md:col-span-2">
            <Field label="Task">
              <Input
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="What needs to be done?"
              />
            </Field>
          </div>
          <div className="md:col-span-2">
            <Field label="Notes">
              <Textarea
                value={draft.notes}
                onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                placeholder="Optional details"
              />
            </Field>
          </div>
          <Field label="Due">
            <Input
              type="datetime-local"
              value={draft.dueAt}
              onChange={(e) => setDraft({ ...draft, dueAt: e.target.value })}
            />
          </Field>
          <Field label="Reminder">
            <Input
              type="datetime-local"
              value={draft.remindAt}
              onChange={(e) => setDraft({ ...draft, remindAt: e.target.value })}
            />
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-[var(--muted)]">Remind me</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!draft.dueAt}
            onClick={() => setDraft({ ...draft, remindAt: draft.dueAt })}
          >
            At due time
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!draft.dueAt}
            onClick={() => setDraft({ ...draft, remindAt: shiftLocal(draft.dueAt, -60) })}
          >
            1 hour before
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!draft.dueAt}
            onClick={() => setDraft({ ...draft, remindAt: shiftLocal(draft.dueAt, -60 * 24) })}
          >
            1 day before
          </Button>
          {draft.remindAt ? (
            <button
              type="button"
              className="text-xs text-[var(--muted)] hover:text-[var(--ink)]"
              onClick={() => setDraft({ ...draft, remindAt: "" })}
            >
              Clear reminder
            </button>
          ) : (
            <span className="text-xs text-[var(--muted)]">Optional. A notification is sent at this time.</span>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={save} disabled={busy}>
            {busy ? "Saving…" : editingId ? "Save task" : "Add task"}
          </Button>
          {editingId ? (
            <Button variant="outline" onClick={reset}>
              Cancel
            </Button>
          ) : null}
        </div>
      </Card>

      <Card className="mb-4 grid gap-3 md:grid-cols-3">
        <Field label="Search">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or notes" />
        </Field>
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as "" | TodoStatus)}>
            <option value="">All</option>
            <option value="open">Open</option>
            <option value="done">Done</option>
          </Select>
        </Field>
        {isAdmin ? (
          <Field label="Person">
            <Select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              <option value="">Everyone</option>
              {state.users.filter((user) => user.isActive).map((user) => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </Select>
          </Field>
        ) : null}
      </Card>

      <div className="space-y-3">
        {rows.length === 0 ? (
          <Card>
            <p className="text-sm text-[var(--muted)]">
              {state.todos.length === 0 ? "No tasks yet. Add one above." : "No tasks match these filters."}
            </p>
          </Card>
        ) : (
          rows.map((task) => {
            const mine = task.ownerId === currentUser?.id;
            const owner = users[task.ownerId];
            return (
              <Card key={task.id} className="flex flex-col gap-3 sm:flex-row sm:items-start">
                <button
                  type="button"
                  aria-label={task.status === "done" ? "Reopen task" : "Mark task done"}
                  disabled={!mine}
                  onClick={() => toggle(task)}
                  className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-[var(--line)] text-xs disabled:opacity-40"
                >
                  {task.status === "done" ? "✓" : ""}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={task.status === "done" ? "font-medium line-through text-[var(--muted)]" : "font-medium"}>
                      {task.title}
                    </p>
                    <Badge color={task.status === "done" ? "#16A34A" : "#F5A524"}>{task.status}</Badge>
                    {isAdmin && owner ? <span className="text-xs text-[var(--muted)]">{owner.name}</span> : null}
                  </div>
                  {task.notes ? <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--muted)]">{task.notes}</p> : null}
                  <p className="mt-2 text-xs text-[var(--muted)]">
                    {task.dueAt ? `Due ${formatDateTime(task.dueAt)}` : "No due date"}
                    {" · "}
                    {task.remindAt
                      ? `Reminder ${formatDateTime(task.remindAt)}${task.remindedAt ? " · sent" : ""}`
                      : "No reminder"}
                  </p>
                </div>
                {mine ? (
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => startEdit(task)}>Edit</Button>
                    <Button size="sm" variant="outline" onClick={() => remove(task)}>Delete</Button>
                  </div>
                ) : null}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
