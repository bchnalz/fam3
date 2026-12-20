import { isLiving } from "./privacy";
import type { PersonNode } from "./types";

/**
 * "Mungkin orang yang sama" scoring between two person records from different
 * trees. Indonesian names change spelling across generations (the 1972 EYD
 * reform turned oe→u, dj→j, tj→c, j→y, nj→ny, sj→sy, ch→kh), so names are
 * compared after folding old spellings into the modern form.
 */

const OLD_SPELLINGS: [RegExp, string][] = [
  [/oe/g, "u"],
  [/dj/g, "j"],
  [/tj/g, "c"],
  [/nj/g, "ny"],
  [/sj/g, "sy"],
  [/ch/g, "kh"],
];

const HONORIFICS = new Set(["h", "hj", "haji", "hajah", "raden", "r", "rr", "ir", "dr", "drs", "dra", "prof", "bapak", "ibu", "alm", "almh"]);

export function normalizeName(name: string): string[] {
  let s = name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
  s = s.replace(/[^a-z\s]/g, " ");
  // Old "j" for /y/ (Soerabaja) is left alone: modern names still use "j" for /j/.
  for (const [re, to] of OLD_SPELLINGS) s = s.replace(re, to);
  return s.split(/\s+/).filter((t) => t && !HONORIFICS.has(t));
}

function nameScore(a: PersonNode, b: PersonNode): number {
  const ta = new Set(normalizeName(`${a.givenName} ${a.surname ?? ""}`));
  const tb = new Set(normalizeName(`${b.givenName} ${b.surname ?? ""}`));
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / Math.max(ta.size, tb.size);
}

export interface MatchScore {
  score: number;
  reasons: string[];
}

/** 0 to 100. 80+ is a strong match, 60+ worth suggesting. */
export function matchScore(a: PersonNode, b: PersonNode): MatchScore {
  const reasons: string[] = [];
  if (a.sex !== "U" && b.sex !== "U" && a.sex !== b.sex) return { score: 0, reasons: ["jenis kelamin berbeda"] };

  const n = nameScore(a, b);
  let score = Math.round(n * 55);
  if (n === 1) reasons.push("nama sama");
  else if (n > 0) reasons.push("sebagian nama sama");

  if (a.birthYear != null && b.birthYear != null) {
    const d = Math.abs(a.birthYear - b.birthYear);
    if (d === 0) {
      score += 25;
      reasons.push(`tahun lahir ${a.birthYear}`);
    } else if (d <= 2) {
      score += 12;
      reasons.push("tahun lahir hampir sama");
    } else if (d > 5) score -= 20;
  }

  const place = (p: PersonNode) => normalizeName(p.birthPlace ?? "").join(" ");
  if (place(a) && place(a) === place(b)) {
    score += 12;
    reasons.push(`lahir di ${a.birthPlace}`);
  }
  if (a.isDeceased === b.isDeceased) score += 8;

  return { score: Math.max(0, Math.min(100, score)), reasons };
}

/** Score at or above which a pair is worth suggesting. */
export const SUGGEST_MIN = 60;

/**
 * A name alone proves nothing about a living person: anyone holding a Family
 * Code could type names one by one to find out who exists. For a living
 * candidate we need two independent signals, a shared name and a birth year
 * the requester already knows (within 2 years).
 */
export function confirmsLiving(mine: PersonNode, theirs: PersonNode): boolean {
  if (nameScore(mine, theirs) < 0.5) return false;
  if (mine.birthYear == null || theirs.birthYear == null) return false;
  return Math.abs(mine.birthYear - theirs.birthYear) <= 2;
}

/** Whether `theirs` may be suggested (and requested) as the same person as `mine`. */
export function canSuggest(mine: PersonNode, theirs: PersonNode, currentYear: number, min = SUGGEST_MIN): MatchScore | null {
  const m = matchScore(mine, theirs);
  if (m.score < min) return null;
  if (isLiving(theirs, currentYear) && !confirmsLiving(mine, theirs)) return null;
  return m;
}

/** Best candidate pairs between two trees, strongest first. */
export function suggestMatches(mine: PersonNode[], theirs: PersonNode[], currentYear: number, min = SUGGEST_MIN, limit = 5) {
  const out: { mine: PersonNode; theirs: PersonNode; score: number; reasons: string[] }[] = [];
  for (const a of mine) {
    for (const b of theirs) {
      const m = canSuggest(a, b, currentYear, min);
      if (m) out.push({ mine: a, theirs: b, ...m });
    }
  }
  return out.sort((x, y) => y.score - x.score).slice(0, limit);
}
