import { FamilyIndex } from "./graph";
import type { FamilyGraph } from "./types";

/**
 * Would saying "`a` and `b` are the same human" keep the family graph sane?
 * Returns a reason in plain Indonesian when it would not, or null when it is safe.
 *
 * `graph` holds both trees and every link between them that is already
 * approved or pending; `a` and `b` are the two records to join.
 */
export function linkProblem(graph: FamilyGraph, a: string, b: string): string | null {
  const pa = graph.persons.get(a);
  const pb = graph.persons.get(b);
  if (!pa || !pb) return "Orang yang dipilih tidak ditemukan.";
  if (pa.treeId === pb.treeId) return "Kedua orang ada di pohon yang sama.";
  if (pa.sex !== "U" && pb.sex !== "U" && pa.sex !== pb.sex) {
    return "Jenis kelamin kedua orang ini berbeda, jadi tidak mungkin orang yang sama.";
  }
  if (pa.birthYear != null && pb.birthYear != null && Math.abs(pa.birthYear - pb.birthYear) > 10) {
    return "Tahun lahir keduanya terpaut lebih dari 10 tahun. Periksa lagi apakah ini orang yang sama.";
  }

  const before = new FamilyIndex(graph);
  if (before.canon(a) === before.canon(b)) return "Kedua orang ini sudah tersambung.";
  const close = new Set([...before.parents(a), ...before.children(a), ...before.spouses(a)]);
  if (close.has(before.canon(b))) {
    return "Orang ini sudah tercatat sebagai orang tua, anak, atau pasangannya. Tidak bisa sekaligus orang yang sama.";
  }

  const after = new FamilyIndex({ ...graph, sameAs: [...graph.sameAs, { a, b }] });
  for (const id of after.ids()) {
    const trees = after.records(id).map((r) => r.treeId);
    if (new Set(trees).size !== trees.length) {
      return "Orang lain di pohon Anda sudah disambungkan ke orang ini. Satu orang hanya bisa disambungkan sekali.";
    }
  }
  if (hasAncestorLoop(after)) {
    return "Sambungan ini membuat seseorang menjadi leluhurnya sendiri. Periksa lagi orang yang dipilih.";
  }
  return null;
}

/** True when following parents from some person leads back to that person. */
export function hasAncestorLoop(ix: FamilyIndex): boolean {
  const state = new Map<string, 1 | 2>(); // 1 = on the current path, 2 = done
  for (const start of ix.ids()) {
    if (state.has(start)) continue;
    const stack: [string, string[]][] = [[start, ix.parents(start)]];
    state.set(start, 1);
    while (stack.length) {
      const top = stack[stack.length - 1] as [string, string[]];
      const next = top[1].pop();
      if (next === undefined) {
        state.set(top[0], 2);
        stack.pop();
        continue;
      }
      const s = state.get(next);
      if (s === 1) return true;
      if (s === 2) continue;
      state.set(next, 1);
      stack.push([next, ix.parents(next)]);
    }
  }
  return false;
}
