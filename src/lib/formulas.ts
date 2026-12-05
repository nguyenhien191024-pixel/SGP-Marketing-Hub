/** Copywriting frameworks for Content Studio. Scaffolds only — no claims, no prices. */
export const FORMULAS = {
  AIDA: {
    label: "AIDA",
    description: "Attention → Interest → Desire → Action",
    scaffold: ["[Attention] ", "[Interest] ", "[Desire] ", "[Action] "],
  },
  PAS: {
    label: "PAS",
    description: "Problem → Agitate → Solution",
    scaffold: ["[Problem] ", "[Agitate] ", "[Solution] ", "[CTA] "],
  },
  BAB: {
    label: "BAB",
    description: "Before → After → Bridge",
    scaffold: ["[Before] ", "[After] ", "[Bridge] ", "[CTA] "],
  },
  FAB: {
    label: "FAB",
    description: "Feature → Advantage → Benefit",
    scaffold: ["[Feature] ", "[Advantage] ", "[Benefit] ", "[CTA] "],
  },
  STORY: {
    label: "Storytelling",
    description: "Bối cảnh → Xung đột → Bước ngoặt → Kết quả → Bài học/CTA",
    scaffold: ["[Bối cảnh] ", "[Xung đột] ", "[Bước ngoặt] ", "[Kết quả] ", "[CTA] "],
  },
  "4U": {
    label: "4U",
    description: "Useful · Urgent · Unique · Ultra-specific (dùng cho headline/hook)",
    scaffold: ["[Useful] ", "[Urgent] ", "[Unique] ", "[Ultra-specific] "],
  },
} as const;
export type FormulaKey = keyof typeof FORMULAS;

/** Returns forbidden/risky terms found in a text (case-insensitive, NFC). */
export function findForbiddenTerms(text: string | null | undefined, terms: string[]): string[] {
  if (!text) return [];
  const t = text.normalize("NFC").toLowerCase();
  return terms.filter((term) => term.trim() && t.includes(term.normalize("NFC").toLowerCase().trim()));
}

/** Parses "15s", "1:05", "0:30", "45" (seconds) → seconds */
export function parseDuration(value: string): number {
  const v = value.trim();
  if (!v) return 0;
  const mmss = /^(\d+):(\d{1,2})$/.exec(v);
  if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);
  const n = /^(\d+(?:[.,]\d+)?)\s*s?$/i.exec(v);
  return n ? Math.round(Number(n[1].replace(",", "."))) : 0;
}

export function formatDuration(total: number): string {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
