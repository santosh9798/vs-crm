import { withGst } from "@/lib/format";

export function linePayable(listPrice: number, requested: number | undefined) {
  const price = Math.max(0, Math.round(Number(listPrice) || 0));
  return withGst(price - appliedDiscount(price, requested));
}

export function appliedDiscount(listPrice: number, requested: number | undefined) {
  const price = Math.max(0, Math.round(Number(listPrice) || 0));
  const amount = Math.round(Number(requested ?? 0));
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.min(amount, price);
}

export function cleanDiscounts(value: unknown): Record<string, number> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const discounts: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const amount = Math.round(Number(raw));
    if (!key.trim() || !Number.isFinite(amount) || amount <= 0) continue;
    discounts[key] = amount;
  }
  return Object.keys(discounts).length ? discounts : undefined;
}
