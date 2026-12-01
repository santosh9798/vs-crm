/** Stage-based follow-up config (replaces quotation phase drips). */

export const FOLLOWUP_SETTING_KEY = "stageFollowups";
export const FOLLOWUP_TEMPLATE_PREFIX = "et_sf_";
/** Legacy quotation-phase jobs still cancelled by prefix. */
export const LEGACY_FOLLOWUP_TEMPLATE_PREFIX = "et_qf_";

export const WELCOME_TEMPLATE_ID = "et_sf_welcome";

export const STAGE_FOLLOWUP_IDS = [
  "st_active",
  "st_active_rnr",
  "st_interested",
  "st_booking",
] as const;

export type StageFollowupId = (typeof STAGE_FOLLOWUP_IDS)[number];

export type StageFollowupRule = {
  stageId: StageFollowupId;
  enabled: boolean;
  /** Fixed number of emails (Active/RNR, Interested). Ignored when untilChange. */
  count: number;
  /** Days between emails. */
  intervalDays: number;
  /** Days before the first email. Active defaults to 1 (next day). */
  firstDelayDays: number;
  /** Keep sending every intervalDays until the stage changes (Active, Booking). */
  untilChange: boolean;
  templateId: string;
};

export type StageFollowupConfig = {
  /** Global switch for welcome + stage follow-up emails. */
  enabled: boolean;
  welcomeEnabled: boolean;
  welcomeTemplateId: string;
  stages: StageFollowupRule[];
};

/** @deprecated kept for type re-exports during transition */
export type FollowupPhase = {
  id: string;
  name: string;
  count: number;
  intervalDays: number;
  templateId: string;
};

/** @deprecated */
export type QuotationFollowupConfig = StageFollowupConfig;

const DEFAULT_STAGES: StageFollowupRule[] = [
  {
    stageId: "st_active",
    enabled: true,
    count: 0,
    intervalDays: 2,
    firstDelayDays: 1,
    untilChange: true,
    templateId: "et_sf_active",
  },
  {
    stageId: "st_active_rnr",
    enabled: true,
    count: 3,
    intervalDays: 3,
    firstDelayDays: 1,
    untilChange: false,
    templateId: "et_sf_active_rnr",
  },
  {
    stageId: "st_interested",
    enabled: true,
    count: 3,
    intervalDays: 2,
    firstDelayDays: 1,
    untilChange: false,
    templateId: "et_sf_interested",
  },
  {
    stageId: "st_booking",
    enabled: true,
    count: 0,
    intervalDays: 3,
    firstDelayDays: 3,
    untilChange: true,
    templateId: "et_sf_booking",
  },
];

export function defaultFollowupConfig(): StageFollowupConfig {
  return {
    enabled: true,
    welcomeEnabled: true,
    welcomeTemplateId: WELCOME_TEMPLATE_ID,
    stages: DEFAULT_STAGES.map((row) => ({ ...row })),
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeFollowupConfig(raw: unknown): StageFollowupConfig {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  // Migrate old quotation phase config → defaults (phases ignored)
  const base = defaultFollowupConfig();
  const stagesIn = Array.isArray(value.stages) ? value.stages : null;
  const stages: StageFollowupRule[] = base.stages.map((fallback) => {
    const match = stagesIn?.find(
      (row) => row && typeof row === "object" && (row as StageFollowupRule).stageId === fallback.stageId,
    ) as Partial<StageFollowupRule> | undefined;
    if (!match) return { ...fallback };
    const untilChange = match.untilChange ?? fallback.untilChange;
    return {
      stageId: fallback.stageId,
      enabled: match.enabled !== false,
      count: untilChange ? 0 : clampInt(match.count, 1, 20, fallback.count || 3),
      intervalDays: clampInt(match.intervalDays, 1, 90, fallback.intervalDays),
      firstDelayDays: clampInt(
        match.firstDelayDays,
        0,
        90,
        fallback.firstDelayDays,
      ),
      untilChange,
      templateId: String(match.templateId ?? fallback.templateId).trim() || fallback.templateId,
    };
  });
  return {
    enabled: value.enabled !== false,
    welcomeEnabled: value.welcomeEnabled !== false,
    welcomeTemplateId: String(value.welcomeTemplateId ?? WELCOME_TEMPLATE_ID).trim() || WELCOME_TEMPLATE_ID,
    stages,
  };
}

export function isFollowupTemplateId(templateId: string) {
  return (
    templateId.startsWith(FOLLOWUP_TEMPLATE_PREFIX) ||
    templateId.startsWith(LEGACY_FOLLOWUP_TEMPLATE_PREFIX) ||
    templateId === WELCOME_TEMPLATE_ID
  );
}

export function threadSubject(originalSubject: string) {
  const trimmed = originalSubject.trim() || "Your virtual office quotation";
  return /^re:/i.test(trimmed) ? trimmed : `Re: ${trimmed}`;
}

export function ruleForStage(config: StageFollowupConfig, stageId: string) {
  return config.stages.find((row) => row.stageId === stageId);
}
