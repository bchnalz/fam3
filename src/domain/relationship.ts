import type { FamilyIndex } from "./graph";
import type { Sex } from "./types";

/**
 * Kinship calculator with everyday Indonesian (Javanese-flavoured) terms.
 *
 * Blood relationships are found through the nearest common ancestor; in-law
 * relationships through one spouse hop on either side. The result carries the
 * path so the UI can explain *why* two people are related.
 */

export interface Relationship {
  /** Term for how `b` relates to `a`, e.g. "sepupu", "pakde", "ibu mertua". */
  term: string;
  /** Canonical ids from `a` to `b`, inclusive. */
  path: string[];
  kind: "self" | "spouse" | "blood" | "in-law";
}

interface BloodPath {
  /** Generations from `a` up to the common ancestor. */
  up: number;
  /** Generations from `b` up to the common ancestor. */
  down: number;
  path: string[];
}

function ancestry(ix: FamilyIndex, id: string): Map<string, string[]> {
  const start = ix.canon(id);
  const seen = new Map<string, string[]>([[start, [start]]]);
  const queue = [start];
  while (queue.length) {
    const x = queue.shift() as string;
    for (const p of ix.parents(x)) {
      if (seen.has(p)) continue;
      seen.set(p, [...(seen.get(x) as string[]), p]);
      queue.push(p);
    }
  }
  return seen;
}

export function bloodPath(ix: FamilyIndex, a: string, b: string): BloodPath | null {
  const A = ancestry(ix, a);
  const B = ancestry(ix, b);
  let best: BloodPath | null = null;
  for (const [x, pa] of A) {
    const pb = B.get(x);
    if (!pb) continue;
    const up = pa.length - 1;
    const down = pb.length - 1;
    if (!best || up + down < best.up + best.down) {
      best = { up, down, path: [...pa, ...pb.slice(0, -1).reverse()] };
    }
  }
  return best;
}

const bySex = (sex: Sex, male: string, female: string, neutral: string) =>
  sex === "L" ? male : sex === "P" ? female : neutral;

function olderThan(ix: FamilyIndex, x: string, y: string): boolean | null {
  const bx = ix.person(x)?.birthYear;
  const by = ix.person(y)?.birthYear;
  if (bx == null || by == null || bx === by) return null;
  return bx < by;
}

function bloodTerm(ix: FamilyIndex, a: string, b: string, r: BloodPath): string {
  const sex = ix.person(b)?.sex ?? "U";
  const { up, down } = r;
  if (up === 0) return ["anak", "cucu", "cicit", "canggah"][down - 1] ?? "keturunan";
  if (down === 0) {
    if (up === 1) return bySex(sex, "ayah", "ibu", "orang tua");
    if (up === 2) return bySex(sex, "kakek", "nenek", "kakek/nenek");
    if (up === 3) return "buyut";
    if (up === 4) return "canggah";
    return "leluhur";
  }
  if (up === 1 && down === 1) {
    const older = olderThan(ix, b, a);
    const base = older === null ? "saudara" : older ? "kakak" : "adik";
    return base === "saudara" ? "saudara kandung" : `${base} ${bySex(sex, "laki-laki", "perempuan", "")}`.trim();
  }
  if (up === 2 && down === 1) {
    // Sibling of a parent: pakde/bude if older than that parent, paklik/bulik if younger.
    const parent = r.path[1];
    const older = olderThan(ix, b, parent);
    if (older === null) return bySex(sex, "paman", "bibi", "paman/bibi");
    return older ? bySex(sex, "pakde", "bude", "pakde/bude") : bySex(sex, "paklik", "bulik", "paklik/bulik");
  }
  if (up === 1 && down === 2) return "keponakan";
  if (up === 2 && down === 2) return "sepupu";
  if (up === 3 && down === 3) return "sepupu dua kali";
  if (up === 3 && down === 1) return `${bySex(sex, "kakek", "nenek", "kakek/nenek")} (saudara kakek/nenek)`;
  if (up === 1 && down === 3) return "cucu keponakan";
  if (up === 2 && down === 3) return "anak sepupu";
  if (up === 3 && down === 2) return "sepupu orang tua";
  return "kerabat";
}

const IN_LAW_SWAP: Record<string, string> = { pakde: "bude", bude: "pakde", paklik: "bulik", bulik: "paklik", paman: "bibi", bibi: "paman" };

export function relate(ix: FamilyIndex, aId: string, bId: string): Relationship | null {
  const a = ix.canon(aId);
  const b = ix.canon(bId);
  if (a === b) return { term: "orang yang sama", path: [a], kind: "self" };

  if (ix.spouses(a).includes(b)) {
    return { term: bySex(ix.person(b)?.sex ?? "U", "suami", "istri", "pasangan"), path: [a, b], kind: "spouse" };
  }

  const blood = bloodPath(ix, a, b);
  if (blood) return { term: bloodTerm(ix, a, b, blood), path: blood.path, kind: "blood" };

  // Through a's spouse: parents-in-law, siblings-in-law.
  for (const sa of ix.spouses(a)) {
    const r = bloodPath(ix, sa, b);
    if (!r) continue;
    const sex = ix.person(b)?.sex ?? "U";
    let term: string;
    if (r.up === 1 && r.down === 0) term = bySex(sex, "ayah mertua", "ibu mertua", "mertua");
    else if (r.up === 1 && r.down === 1) term = "ipar";
    else term = `${bloodTerm(ix, sa, b, r)} dari pasangan`;
    return { term, path: [a, ...r.path], kind: "in-law" };
  }

  // Through b's spouse: children-in-law, siblings-in-law, uncles/aunts by marriage.
  for (const sb of ix.spouses(b)) {
    const r = bloodPath(ix, a, sb);
    if (!r) continue;
    let term: string;
    if (r.up === 0 && r.down === 1) term = "menantu";
    else if (r.up === 1 && r.down === 1) term = "ipar";
    else if (r.up === 2 && r.down === 1) {
      const t = bloodTerm(ix, a, sb, r);
      term = IN_LAW_SWAP[t] ?? t;
    } else term = `pasangan dari ${bloodTerm(ix, a, sb, r)}`;
    return { term, path: [...r.path, b], kind: "in-law" };
  }

  // Co-parents-in-law: the parents of my child's spouse.
  for (const child of ix.children(a)) {
    for (const s of ix.spouses(child)) {
      if (ix.parents(s).includes(b)) return { term: "besan", path: [a, child, s, b], kind: "in-law" };
    }
  }
  return null;
}

/** Short label for one step of a path, read from the previous person. */
export function stepLabel(ix: FamilyIndex, from: string, to: string): string {
  const sex = ix.person(to)?.sex ?? "U";
  if (ix.spouses(from).includes(to)) return "pasangannya";
  if (ix.parents(from).includes(to)) return bySex(sex, "ayahnya", "ibunya", "orang tuanya");
  if (ix.children(from).includes(to)) return "anaknya";
  return "";
}
