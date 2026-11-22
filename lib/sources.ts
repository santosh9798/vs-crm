export const BUILTIN_SOURCES = ["Website", "Meta Ads", "Google Ads", "Manual"] as const;

export function isBuiltinSource(name: string) {
  return BUILTIN_SOURCES.some((source) => source.toLowerCase() === name.trim().toLowerCase());
}

export function displaySource(source: string) {
  if (source === "MetaAds") return "Meta Ads";
  if (source === "GoogleAds") return "Google Ads";
  return source;
}
