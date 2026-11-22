import type { Lead } from "@/lib/types";

export function linkedLeadGroup(lead: Lead, leads: Lead[]) {
  const byId = new Map(leads.map((item) => [item.id, item]));
  let rootId = lead.id;
  const walked = new Set<string>();
  let cursor: Lead | undefined = lead;
  while (cursor?.duplicateOfId && !walked.has(cursor.id)) {
    walked.add(cursor.id);
    rootId = cursor.duplicateOfId;
    cursor = byId.get(cursor.duplicateOfId);
  }

  const ids = new Set<string>([rootId, lead.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const item of leads) {
      if (item.duplicateOfId && ids.has(item.duplicateOfId) && !ids.has(item.id)) {
        ids.add(item.id);
        grew = true;
      }
    }
  }

  return leads
    .filter((item) => ids.has(item.id))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
