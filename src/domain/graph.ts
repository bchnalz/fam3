import type { FamilyGraph, PersonNode } from "./types";

/**
 * Read-only index over a family graph that may span several linked trees.
 *
 * Two records joined by an approved "same person" link are merged into one
 * canonical node for traversal, so a walk can cross from one family's tree into
 * another without either tree's data being copied or overwritten.
 */
export class FamilyIndex {
  private readonly root = new Map<string, string>();
  private readonly groups = new Map<string, string[]>();
  private readonly parentsOf = new Map<string, Set<string>>();
  private readonly childrenOf = new Map<string, Set<string>>();
  private readonly spousesOf = new Map<string, Set<string>>();

  constructor(
    readonly graph: FamilyGraph,
    /** Tree whose record is shown when a person exists in several trees. */
    private readonly homeTreeId?: string,
  ) {
    for (const id of graph.persons.keys()) this.root.set(id, id);
    for (const { a, b } of graph.sameAs) {
      if (graph.persons.has(a) && graph.persons.has(b)) this.unite(a, b);
    }
    for (const id of graph.persons.keys()) {
      const c = this.canon(id);
      const g = this.groups.get(c);
      if (g) g.push(id);
      else this.groups.set(c, [id]);
    }
    for (const l of graph.parentLinks) {
      if (!graph.persons.has(l.childId) || !graph.persons.has(l.parentId)) continue;
      const child = this.canon(l.childId);
      const parent = this.canon(l.parentId);
      if (child === parent) continue;
      add(this.parentsOf, child, parent);
      add(this.childrenOf, parent, child);
    }
    for (const u of graph.unions) {
      if (!graph.persons.has(u.partnerA) || !graph.persons.has(u.partnerB)) continue;
      const a = this.canon(u.partnerA);
      const b = this.canon(u.partnerB);
      if (a === b) continue;
      add(this.spousesOf, a, b);
      add(this.spousesOf, b, a);
    }
  }

  private find(id: string): string {
    let r = id;
    while (this.root.get(r) !== r) r = this.root.get(r) as string;
    let x = id;
    while (this.root.get(x) !== r) {
      const next = this.root.get(x) as string;
      this.root.set(x, r);
      x = next;
    }
    return r;
  }

  private unite(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    // Prefer the home tree's record as the canonical id, so ids the UI already
    // holds keep working after a link is approved.
    const preferB = this.homeTreeId && this.graph.persons.get(rb)?.treeId === this.homeTreeId;
    if (preferB) this.root.set(ra, rb);
    else this.root.set(rb, ra);
  }

  canon(id: string): string {
    return this.root.has(id) ? this.find(id) : id;
  }

  /** Every canonical person id. */
  ids(): string[] {
    return [...this.groups.keys()];
  }

  /** All records (across trees) that describe the same human. */
  records(id: string): PersonNode[] {
    return (this.groups.get(this.canon(id)) ?? []).map((r) => this.graph.persons.get(r) as PersonNode);
  }

  /** The record to display: the home tree's version when there is one. */
  person(id: string): PersonNode | undefined {
    const recs = this.records(id);
    return recs.find((r) => r.treeId === this.homeTreeId) ?? recs[0];
  }

  parents(id: string): string[] {
    return [...(this.parentsOf.get(this.canon(id)) ?? [])];
  }

  children(id: string): string[] {
    return [...(this.childrenOf.get(this.canon(id)) ?? [])];
  }

  spouses(id: string): string[] {
    return [...(this.spousesOf.get(this.canon(id)) ?? [])];
  }
}

function add(m: Map<string, Set<string>>, k: string, v: string) {
  const s = m.get(k);
  if (s) s.add(v);
  else m.set(k, new Set([v]));
}
