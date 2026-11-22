"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ColumnPicker } from "@/components/column-picker";
import { RecordNoteDialog } from "@/components/record-note-dialog";
import { ScheduleActivityModal } from "@/components/schedule-activity";
import { Badge, Button, Card, Field, Input, PageHeader, Select, cn } from "@/components/ui";
import {
  ACTIVITY_COLUMNS_KEY,
  DEFAULT_ACTIVITY_COLUMNS,
  activityStatusLabel,
  buildActivityColumns,
  getActivityCellText,
  getActivitySortValue,
} from "@/lib/activity-columns";
import { useDemo, useStageMap, useUserMap } from "@/lib/demo-store";
import { compareLeadSortValues, orderColumnIds } from "@/lib/lead-columns";
import type { Activity, CustomField, Lead, Stage } from "@/lib/types";
const ACTIVITY_TYPES = ["call", "meeting", "follow-up", "email", "task"];

function ActivitiesInner() {
  const params = useSearchParams();
  const { state, currentUser, isAdmin, can, completeActivity, addActivity, addNote, toast } = useDemo();
  const stages = useStageMap();
  const users = useUserMap();

  const [q, setQ] = useState(params.get("q") ?? "");
  const [source, setSource] = useState(params.get("source") ?? "");
  const [stage, setStage] = useState(params.get("stage") ?? "");
  const [assignee, setAssignee] = useState(params.get("assignee") ?? "");
  const [duplicate, setDuplicate] = useState(params.get("duplicate") ?? "");
  const [followup, setFollowup] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pref, setPref] = useState("");
  const [status, setStatus] = useState(params.get("status") ?? "pending");
  const [type, setType] = useState(params.get("type") ?? "");
  const [sort, setSort] = useState("due");
  const [dir, setDir] = useState<"desc" | "asc">("asc");
  const [page, setPage] = useState(1);
  const [doneActivity, setDoneActivity] = useState<Activity | null>(null);
  const [scheduleLeadId, setScheduleLeadId] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);
  const [columnIds, setColumnIds] = useState(DEFAULT_ACTIVITY_COLUMNS);
  const [columnsReady, setColumnsReady] = useState(false);
  const pageSize = 25;

  const catalog = useMemo(() => buildActivityColumns(state.customFields), [state.customFields]);
  const fieldMap = useMemo(
    () => Object.fromEntries(state.customFields.map((f) => [f.key, f])),
    [state.customFields],
  );
  const visibleColumns = useMemo(
    () => orderColumnIds(columnIds, catalog).map((id) => catalog.find((c) => c.id === id)!).filter(Boolean),
    [columnIds, catalog],
  );
  const leadById = useMemo(() => new Map(state.leads.map((lead) => [lead.id, lead])), [state.leads]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(ACTIVITY_COLUMNS_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as string[];
        if (Array.isArray(parsed) && parsed.length) setColumnIds(parsed);
      }
    } catch {
      /* keep defaults */
    }
    setColumnsReady(true);
  }, []);

  useEffect(() => {
    if (!columnsReady) return;
    localStorage.setItem(ACTIVITY_COLUMNS_KEY, JSON.stringify(columnIds));
  }, [columnIds, columnsReady]);

  const visibleLeadIds = useMemo(() => {
    const leads = isAdmin || can("view_all_leads")
      ? state.leads
      : state.leads.filter((lead) => lead.assignedTo === currentUser?.id);
    return new Set(leads.map((lead) => lead.id));
  }, [state.leads, isAdmin, can, currentUser]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    const digits = query.replace(/\s/g, "");
    let rows = state.activities.filter((activity) => visibleLeadIds.has(activity.leadId));
    if (query) {
      rows = rows.filter((activity) => {
        const lead = leadById.get(activity.leadId);
        return (
          activity.type.toLowerCase().includes(query) ||
          activity.description.toLowerCase().includes(query) ||
          (lead?.name.toLowerCase().includes(query) ?? false) ||
          (lead?.email.toLowerCase().includes(query) ?? false) ||
          (lead?.mobile.replace(/\s/g, "").includes(digits) ?? false)
        );
      });
    }
    if (status) rows = rows.filter((activity) => activity.status === status);
    if (type) rows = rows.filter((activity) => activity.type === type);
    if (source) rows = rows.filter((activity) => leadById.get(activity.leadId)?.source === source);
    if (stage) rows = rows.filter((activity) => leadById.get(activity.leadId)?.stageId === stage);
    if (assignee) rows = rows.filter((activity) => leadById.get(activity.leadId)?.assignedTo === assignee);
    if (duplicate === "yes") rows = rows.filter((activity) => leadById.get(activity.leadId)?.duplicateOfId);
    if (duplicate === "no") rows = rows.filter((activity) => leadById.get(activity.leadId) && !leadById.get(activity.leadId)?.duplicateOfId);
    if (followup === "off") rows = rows.filter((activity) => leadById.get(activity.leadId)?.followupsDisabled);
    if (followup === "on") rows = rows.filter((activity) => {
      const lead = leadById.get(activity.leadId);
      return lead && !lead.followupsDisabled;
    });
    if (from) rows = rows.filter((activity) => (leadById.get(activity.leadId)?.createdAt.slice(0, 10) ?? "") >= from);
    if (to) rows = rows.filter((activity) => (leadById.get(activity.leadId)?.createdAt.slice(0, 10) ?? "") <= to);
    if (pref) rows = rows.filter((activity) => leadById.get(activity.leadId)?.customValues.preferred_location === pref);
    const sortCtx = { stages, users, fields: fieldMap };
    rows.sort((a, b) =>
      compareLeadSortValues(
        getActivitySortValue(a, leadById.get(a.leadId), sort, sortCtx),
        getActivitySortValue(b, leadById.get(b.leadId), sort, sortCtx),
        dir,
      ),
    );
    return rows;
  }, [state.activities, visibleLeadIds, leadById, q, status, type, source, stage, assignee, duplicate, followup, from, to, pref, sort, dir, stages, users, fieldMap]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const slice = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const cellCtx = { stages, users, fields: fieldMap };
  const now = Date.now();

  const toggleSort = (columnId: string, kind?: "text" | "number" | "date") => {
    if (sort === columnId) setDir((current) => (current === "asc" ? "desc" : "asc"));
    else {
      setSort(columnId);
      setDir(kind === "text" ? "asc" : "desc");
      setPage(1);
    }
  };

  const exportFile = () => {
    const header = visibleColumns.map((column) => column.label);
    const lines = filtered.map((activity) =>
      visibleColumns
        .map((column) => `"${getActivityCellText(activity, leadById.get(activity.leadId), column.id, cellCtx).replaceAll('"', '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "activities-preview.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const scheduleLead = scheduleLeadId ? leadById.get(scheduleLeadId) : undefined;

  const finishActivity = async (feedback: string, scheduleNext: boolean) => {
    if (!doneActivity) return;
    setSavingNote(true);
    try {
      await completeActivity(doneActivity.id, feedback);
      const leadId = doneActivity.leadId;
      setDoneActivity(null);
      if (scheduleNext) setScheduleLeadId(leadId);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not mark the activity done", "err");
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Activities"
        subtitle={`${filtered.length} in this view`}
        actions={
          <>
            <ColumnPicker
              options={catalog}
              selected={visibleColumns.map((column) => column.id)}
              onChange={setColumnIds}
              onReset={() => setColumnIds(DEFAULT_ACTIVITY_COLUMNS)}
            />
            {can("export") ? (
              <>
                <Button variant="outline" size="sm" onClick={exportFile}>Export CSV</Button>
                <Button variant="outline" size="sm" onClick={exportFile}>Export Excel</Button>
              </>
            ) : null}
          </>
        }
      />

      <Card className="mb-4 grid gap-3 md:grid-cols-3 lg:grid-cols-4">
        <Field label="Search">
          <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} placeholder="Name, mobile, email" />
        </Field>
        <Field label="Source">
          <Select value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }}>
            <option value="">All</option>
            {state.sources.map((item) => <option key={item.id}>{item.name}</option>)}
          </Select>
        </Field>
        <Field label="Stage">
          <Select value={stage} onChange={(e) => { setStage(e.target.value); setPage(1); }}>
            <option value="">All</option>
            {state.stages.filter((item) => item.isActive).map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </Select>
        </Field>
        {isAdmin || can("view_all_leads") ? (
          <Field label="Assigned">
            <Select value={assignee} onChange={(e) => { setAssignee(e.target.value); setPage(1); }}>
              <option value="">All</option>
              {state.users.filter((user) => user.role === "salesperson").map((user) => (
                <option key={user.id} value={user.id}>{user.name}</option>
              ))}
            </Select>
          </Field>
        ) : null}
        <Field label="Duplicate">
          <Select value={duplicate} onChange={(e) => { setDuplicate(e.target.value); setPage(1); }}>
            <option value="">All</option>
            <option value="yes">Duplicates</option>
            <option value="no">Originals</option>
          </Select>
        </Field>
        <Field label="Follow-ups">
          <Select value={followup} onChange={(e) => setFollowup(e.target.value)}>
            <option value="">All</option>
            <option value="on">Enabled</option>
            <option value="off">Disabled</option>
          </Select>
        </Field>
        <Field label="Created from">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Created to">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="Preferred location">
          <Select value={pref} onChange={(e) => setPref(e.target.value)}>
            <option value="">All</option>
            {["Delhi", "Mumbai", "Bengaluru", "Hyderabad", "Pune"].map((city) => (
              <option key={city}>{city}</option>
            ))}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
          </Select>
        </Field>
        <Field label="Type">
          <Select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
            <option value="">All</option>
            {ACTIVITY_TYPES.map((item) => <option key={item}>{item}</option>)}
          </Select>
        </Field>
      </Card>

      <Card className="overflow-auto p-0">
        <table className="w-full text-sm" style={{ minWidth: Math.max(860, visibleColumns.length * 148 + 140) }}>
          <thead className="bg-[#f7f9f7] text-left text-[var(--muted)]">
            <tr>
              {visibleColumns.map((column, index) => (
                <th
                  key={column.id}
                  className={
                    column.sortKind
                      ? "cursor-pointer select-none whitespace-nowrap px-4 py-3 font-medium hover:text-[var(--ink)]"
                      : "whitespace-nowrap px-4 py-3 font-medium"
                  }
                  style={index === 0 ? { position: "sticky", left: 0, zIndex: 11, background: "#f7f9f7" } : undefined}
                  onClick={column.sortKind ? () => toggleSort(column.id, column.sortKind) : undefined}
                >
                  {column.label}
                  {column.sortKind && sort === column.id ? (dir === "asc" ? " ↑" : " ↓") : null}
                </th>
              ))}
              <th className="px-4 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {slice.map((activity) => (
              <ActivityRow
                key={activity.id}
                activity={activity}
                lead={leadById.get(activity.leadId)}
                columns={visibleColumns}
                now={now}
                cellCtx={cellCtx}
                fieldMap={fieldMap}
                onComplete={() => setDoneActivity(activity)}
              />
            ))}
          </tbody>
        </table>
        {slice.length === 0 ? <p className="px-4 py-10 text-center text-sm text-[var(--muted)]">No activities match these filters.</p> : null}
      </Card>
      <div className="mt-3 flex items-center justify-between text-sm text-[var(--muted)]">
        <span>Page {currentPage} of {pages} · 25 per page</span>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Next</Button>
        </div>
      </div>
      <RecordNoteDialog
        open={Boolean(doneActivity)}
        title="Mark done"
        hint={doneActivity ? `${doneActivity.type} · ${doneActivity.description}` : undefined}
        placeholder="Write feedback"
        confirmLabel="Done"
        extraLabel="Done & schedule next"
        busy={savingNote}
        onClose={() => setDoneActivity(null)}
        onConfirm={(feedback) => finishActivity(feedback, false)}
        onExtra={(feedback) => finishActivity(feedback, true)}
      />
      <ScheduleActivityModal
        open={Boolean(scheduleLeadId)}
        onClose={() => setScheduleLeadId(null)}
        users={state.users}
        defaultAssignee={scheduleLead?.assignedTo || currentUser?.id || ""}
        onSave={(draft) => {
          if (!scheduleLeadId) return;
          addActivity({
            leadId: scheduleLeadId,
            type: draft.type,
            description: draft.description,
            dueAt: draft.dueAt,
            assignedTo: draft.assignedTo,
            status: draft.status,
          });
          if (draft.note) addNote(scheduleLeadId, draft.note);
        }}
      />
    </div>
  );
}

function ActivityRow({
  activity,
  lead,
  columns,
  now,
  cellCtx,
  fieldMap,
  onComplete,
}: {
  activity: Activity;
  lead?: Lead;
  columns: { id: string; label: string }[];
  now: number;
  cellCtx: Parameters<typeof getActivityCellText>[3];
  fieldMap: Record<string, CustomField | undefined>;
  onComplete: () => void;
}) {
  return (
    <tr className="group border-t border-[var(--line)] hover:bg-[#f8fbf9]">
      {columns.map((column, index) => (
        <td
          key={column.id}
          className={cn(
            "max-w-[240px] truncate whitespace-nowrap px-4 py-3",
            index === 0 && "sticky left-0 z-10 bg-white group-hover:bg-[#f8fbf9]",
          )}
          title={getActivityCellText(activity, lead, column.id, cellCtx)}
        >
          <ActivityCell
            activity={activity}
            lead={lead}
            columnId={column.id}
            stage={lead ? cellCtx.stages[lead.stageId] : undefined}
            now={now}
            cellCtx={cellCtx}
            fieldMap={fieldMap}
          />
        </td>
      ))}
      <td className="px-4 py-3">
        {activity.status === "pending" ? (
          <Button size="sm" variant="outline" onClick={onComplete}>Mark complete</Button>
        ) : null}
      </td>
    </tr>
  );
}

function ActivityCell({
  activity,
  lead,
  columnId,
  stage,
  now,
  cellCtx,
  fieldMap,
}: {
  activity: Activity;
  lead?: Lead;
  columnId: string;
  stage?: Stage;
  now: number;
  cellCtx: Parameters<typeof getActivityCellText>[3];
  fieldMap: Record<string, CustomField | undefined>;
}) {
  if (columnId === "activity") {
    return <span className="font-medium capitalize">{activity.type}</span>;
  }
  if (columnId === "name" && lead) {
    return (
      <Link href={`/leads/${lead.id}`} className="font-medium text-[var(--ink)] hover:text-[var(--accent)]">
        {lead.name}
      </Link>
    );
  }
  if (columnId === "stage" && lead) {
    return <Badge color={stage?.color}>{stage?.name}</Badge>;
  }
  if (columnId === "status") {
    const label = activityStatusLabel(activity, now);
    const color = label === "Overdue" ? "#c45c5c" : label === "Completed" ? "#16A34A" : "#F5A524";
    return <Badge color={color}>{label}</Badge>;
  }
  if (columnId === "flags" && lead) {
    return (
      <div className="flex flex-wrap gap-1">
        {lead.duplicateOfId ? <Badge color="#c9852a">Duplicate</Badge> : null}
        {lead.unsubscribed ? <Badge color="#c45c5c">Unsubscribed</Badge> : null}
        {lead.followupsDisabled ? <Badge color="#6b7280">Follow-ups off</Badge> : null}
        {!lead.duplicateOfId && !lead.unsubscribed && !lead.followupsDisabled ? "—" : null}
      </div>
    );
  }
  if (lead && columnId.startsWith("cf:") && fieldMap[columnId.slice(3)]?.type === "checkbox") {
    return lead.customValues[columnId.slice(3)] ? <Badge>Yes</Badge> : <span className="text-[var(--muted)]">No</span>;
  }
  return <>{getActivityCellText(activity, lead, columnId, cellCtx)}</>;
}

export default function ActivitiesPage() {
  return (
    <Suspense>
      <ActivitiesInner />
    </Suspense>
  );
}
