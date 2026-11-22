import type {
  ActivityType,
  LeadSource as PrismaLeadSource,
} from "@prisma/client";
import type { ActivityType as UiActivity, LeadSource } from "@/lib/types";

export function toUiSource(source: PrismaLeadSource): LeadSource {
  if (source === "MetaAds") return "Meta Ads";
  if (source === "GoogleAds") return "Google Ads";
  return source;
}

export function builtinDbSource(source: string): PrismaLeadSource | null {
  if (source === "Website") return "Website";
  if (source === "Meta Ads" || source === "MetaAds") return "MetaAds";
  if (source === "Google Ads" || source === "GoogleAds") return "GoogleAds";
  if (source === "Manual") return "Manual";
  return null;
}

export function toDbSource(source: string): PrismaLeadSource {
  const mapped = builtinDbSource(source);
  if (!mapped) throw new Error("Unknown source");
  return mapped;
}

export function toUiActivity(type: ActivityType): UiActivity {
  return type === "follow_up" ? "follow-up" : type;
}

export function toDbActivity(type: UiActivity): ActivityType {
  return type === "follow-up" ? "follow_up" : type;
}

export function iso(d: Date | null | undefined) {
  return d ? d.toISOString() : null;
}

export function requiredIso(d: Date) {
  return d.toISOString();
}
