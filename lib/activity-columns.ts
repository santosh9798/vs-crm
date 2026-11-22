import { formatDateTime } from "@/lib/format";
import {
  buildLeadColumns,
  getLeadCellText,
  getLeadSortValue,
  type LeadColumn,
} from "@/lib/lead-columns";
import type { Activity, CustomField, Lead, Stage, User } from "@/lib/types";

export const ACTIVITY_COLUMNS_KEY = "vs-crm-activity-columns";

const ACTIVITY_CORE: LeadColumn[] = [
  { id: "activity", label: "Activity", group: "Activity", locked: true, sortKind: "text" },
  { id: "description", label: "Description", group: "Activity", sortKind: "text" },
  { id: "due", label: "Due", group: "Activity", sortKind: "date" },
  { id: "status", label: "Status", group: "Activity", sortKind: "text" },
  { id: "owner", label: "Activity owner", group: "Activity", sortKind: "text" },
];

export const DEFAULT_ACTIVITY_COLUMNS = [
  "activity",
  "name",
  "mobile",
  "email",
  "source",
  "stage",
  "assigned",
  "due",
  "status",
];

export function buildActivityColumns(customFields: CustomField[]) {
  return [...ACTIVITY_CORE, ...buildLeadColumns(customFields)];
}

export function activityStatusLabel(activity: Activity, now = Date.now()) {
  if (activity.status === "pending" && new Date(activity.dueAt).getTime() < now) return "Overdue";
  return activity.status === "completed" ? "Completed" : "Pending";
}

export function getActivitySortValue(
  activity: Activity,
  lead: Lead | undefined,
  columnId: string,
  ctx: {
    stages: Record<string, Stage | undefined>;
    users: Record<string, User | undefined>;
    fields: Record<string, CustomField | undefined>;
  },
): string | number | null {
  if (columnId === "activity") return activity.type;
  if (columnId === "description") return activity.description || null;
  if (columnId === "due") return activity.dueAt || null;
  if (columnId === "status") return activityStatusLabel(activity);
  if (columnId === "owner") return ctx.users[activity.assignedTo]?.name ?? null;
  if (!lead) return null;
  return getLeadSortValue(lead, columnId, ctx);
}

export function getActivityCellText(
  activity: Activity,
  lead: Lead | undefined,
  columnId: string,
  ctx: {
    stages: Record<string, Stage | undefined>;
    users: Record<string, User | undefined>;
    fields: Record<string, CustomField | undefined>;
  },
) {
  if (columnId === "activity") return activity.type;
  if (columnId === "description") return activity.description || "—";
  if (columnId === "due") return formatDateTime(activity.dueAt);
  if (columnId === "status") return activityStatusLabel(activity);
  if (columnId === "owner") return ctx.users[activity.assignedTo]?.name ?? "—";
  if (!lead) return "—";
  return getLeadCellText(lead, columnId, ctx);
}
