const BUILTIN_GROUPS = ["Follow-up tracking", "Enquiry details"];

export function cleanGroupName(value: unknown) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
}

export function inactiveFieldGroupsFrom(raw: unknown): string[] {
  if (!raw || typeof raw !== "object" || !("inactive" in raw)) return [];
  const inactive = (raw as { inactive?: unknown }).inactive;
  if (!Array.isArray(inactive)) return [];
  return [...new Set(inactive.map((name) => String(name).trim()).filter(Boolean))];
}

export function orderedGroupNames(
  fields: { group: string; isActive?: boolean }[],
  options?: { activeOnly?: boolean; inactive?: string[] },
) {
  const hidden = new Set(options?.inactive ?? []);
  const seen = [
    ...new Set(
      fields
        .filter((field) => {
          if (options?.activeOnly && field.isActive === false) return false;
          return !hidden.has(field.group || "Details");
        })
        .map((field) => field.group || "Details"),
    ),
  ];
  return [
    ...BUILTIN_GROUPS.filter((name) => seen.includes(name)),
    ...seen.filter((name) => !BUILTIN_GROUPS.includes(name)),
  ];
}
