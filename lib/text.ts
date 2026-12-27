/** Splits a free-text field into short points: one per line, or one per sentence. */
export function points(text: string | null | undefined): string[] {
  if (!text) return [];
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const parts = lines.length > 1 ? lines : text.split(/(?<=[.;])\s+(?=[A-Z0-9"(])/);
  return parts.map((p) => p.replace(/^[-*•]\s*/, "").replace(/[.;]\s*$/, "").trim()).filter(Boolean);
}

/** "1 branch", "3 branches". */
export function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}

/** The short name of a tier, for example "Tier 2" from "Tier 2 - Other multi-branch". */
export function shortTier(tier: string | null | undefined): string | null {
  if (!tier) return null;
  return tier.split(" - ")[0].trim() || tier;
}
