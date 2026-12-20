import type { FamilyIndex } from "./graph";

/**
 * Generational layout for the interactive tree.
 *
 * 1. Generations come from a walk out of the focus person (parents -1,
 *    children +1, spouses 0), so the view is always "my family", not a forest.
 * 2. Spouses form one block and stay side by side. A person with several
 *    spouses sits between them.
 * 3. Blocks are ordered per generation with barycenter sweeps (Sugiyama-style)
 *    to reduce crossing lines.
 * 4. X positions are relaxed toward the centre of each block's parents and
 *    children, then pushed apart so no two cards ever overlap.
 *
 * Units: one card is 1 wide. The renderer multiplies by its pixel slot.
 */

export interface LayoutNode {
  id: string;
  x: number;
  gen: number;
}

export interface FamilyEdge {
  parents: string[];
  children: string[];
}

export interface TreeLayout {
  nodes: LayoutNode[];
  couples: [string, string][];
  families: FamilyEdge[];
  width: number;
  generations: number;
}

export const SPOUSE_GAP = 0.12;
export const BLOCK_GAP = 0.22;

export function layoutTree(ix: FamilyIndex, focusId: string, maxNodes = 400): TreeLayout {
  const focus = ix.canon(focusId);
  const gen = new Map<string, number>([[focus, 0]]);
  const order: string[] = [focus];
  const queue = [focus];
  while (queue.length && gen.size < maxNodes) {
    const x = queue.shift() as string;
    const g = gen.get(x) as number;
    const next: [string, number][] = [
      ...ix.spouses(x).map((s) => [s, g] as [string, number]),
      ...ix.parents(x).map((p) => [p, g - 1] as [string, number]),
      ...ix.children(x).map((c) => [c, g + 1] as [string, number]),
    ];
    for (const [n, ng] of next) {
      if (gen.has(n)) continue;
      gen.set(n, ng);
      order.push(n);
      queue.push(n);
    }
  }

  // Blocks per generation.
  const levels = new Map<number, string[][]>();
  const blockOf = new Map<string, string[]>();
  for (const id of order) {
    if (blockOf.has(id)) continue;
    const g = gen.get(id) as number;
    const sp = ix.spouses(id).filter((s) => gen.get(s) === g && !blockOf.has(s));
    let block: string[];
    if (sp.length >= 2) {
      const half = Math.ceil(sp.length / 2);
      block = [...sp.slice(0, half), id, ...sp.slice(half)];
    } else block = [id, ...sp];
    for (const m of block) blockOf.set(m, block);
    const row = levels.get(g);
    if (row) row.push(block);
    else levels.set(g, [block]);
  }

  const gens = [...levels.keys()].sort((a, b) => a - b);
  const slot = new Map<string, number>();
  const setSlots = () => {
    for (const g of gens) {
      let i = 0;
      for (const block of levels.get(g) as string[][]) for (const m of block) slot.set(m, i++);
    }
  };
  setSlots();

  const neighbours = (id: string, dir: -1 | 1) => (dir === -1 ? ix.parents(id) : ix.children(id)).filter((n) => gen.has(n));
  const bary = (block: string[], dir: -1 | 1): number | null => {
    const vals = block.flatMap((m) => neighbours(m, dir).map((n) => slot.get(n) as number));
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  for (let sweep = 0; sweep < 6; sweep++) {
    const dir: -1 | 1 = sweep % 2 === 0 ? -1 : 1;
    const seq = dir === -1 ? gens : [...gens].reverse();
    for (const g of seq) {
      const row = levels.get(g) as string[][];
      // A block with no neighbours this way (a childless couple on a downward sweep) keeps the
      // place its other side gives it, rather than its index, which is not on the same scale.
      const keyed = row.map((b, i) => ({ b, k: bary(b, dir) ?? bary(b, dir === -1 ? 1 : -1) ?? i, i }));
      keyed.sort((p, q) => p.k - q.k || p.i - q.i);
      levels.set(g, keyed.map((e) => e.b));
      setSlots();
    }
  }

  // X positions.
  const width = (b: string[]) => b.length + (b.length - 1) * SPOUSE_GAP;
  const left = new Map<string[], number>();
  for (const g of gens) {
    let x = 0;
    for (const b of levels.get(g) as string[][]) {
      left.set(b, x);
      x += width(b) + BLOCK_GAP;
    }
  }
  const centerOf = (id: string) => {
    const b = blockOf.get(id) as string[];
    return (left.get(b) as number) + b.indexOf(id) * (1 + SPOUSE_GAP) + 0.5;
  };
  const relaxRow = (g: number) => {
    const row = levels.get(g) as string[][];
    const want = row.map((b) => {
      const targets: number[] = [];
      for (const m of b) {
        const ps = ix.parents(m).filter((p) => gen.has(p));
        if (ps.length) targets.push(ps.reduce((s, p) => s + centerOf(p), 0) / ps.length - b.indexOf(m) * (1 + SPOUSE_GAP) - 0.5);
        const cs = ix.children(m).filter((c) => gen.has(c));
        if (cs.length) {
          const block = cs.reduce((s, c) => s + centerOf(c), 0) / cs.length;
          targets.push(block - width(b) / 2);
        }
      }
      return targets.length ? targets.reduce((a, c) => a + c, 0) / targets.length : (left.get(b) as number);
    });
    const xs = [...want];
    for (let i = 1; i < row.length; i++) xs[i] = Math.max(xs[i] as number, (xs[i - 1] as number) + width(row[i - 1] as string[]) + BLOCK_GAP);
    for (let i = row.length - 2; i >= 0; i--) xs[i] = Math.min(xs[i] as number, (xs[i + 1] as number) - width(row[i] as string[]) - BLOCK_GAP);
    for (let i = 1; i < row.length; i++) xs[i] = Math.max(xs[i] as number, (xs[i - 1] as number) + width(row[i - 1] as string[]) + BLOCK_GAP);
    row.forEach((b, i) => {
      left.set(b, xs[i] as number);
    });
  };
  // Within a couple, the partner whose family is in view sits on that family's side, so a spouse
  // never ends up between their partner and the partner's siblings, and in-laws stand above
  // their own child instead of across the whole tree.
  const familySide = (id: string, block: string[]): number | null => {
    const ps = ix.parents(id).filter((p) => gen.has(p));
    const sibs = [...new Set(ps.flatMap((p) => ix.children(p)))].filter((c) => gen.has(c) && !block.includes(c));
    const xs = (sibs.length ? sibs : ps).map(centerOf);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const orderWithinBlocks = () => {
    for (const g of gens) {
      for (const b of levels.get(g) as string[][]) {
        if (b.length < 2) continue;
        // Where each end's own family stands: their siblings if any are in view, else their parents.
        const first = familySide(b[0] as string, b);
        const lastC = familySide(b[b.length - 1] as string, b);
        const mid = (left.get(b) as number) + width(b) / 2;
        const swap = first != null && lastC != null ? first > lastC : first != null ? first > mid : lastC != null ? lastC < mid : false;
        if (swap) b.reverse();
      }
    }
  };
  for (let it = 0; it < 24; it++) {
    if (it === 12) orderWithinBlocks();
    for (const g of it % 2 ? [...gens].reverse() : gens) relaxRow(g);
  }

  const nodes: LayoutNode[] = [];
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  for (const id of order) {
    const x = centerOf(id) - 0.5;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x + 1);
    nodes.push({ id, x, gen: gen.get(id) as number });
  }
  const g0 = gens[0] ?? 0;
  for (const n of nodes) {
    n.x = round(n.x - minX);
    n.gen -= g0;
  }

  const couples: [string, string][] = [];
  for (const g of gens) {
    for (const b of levels.get(g) as string[][]) {
      for (let i = 0; i + 1 < b.length; i++) couples.push([b[i] as string, b[i + 1] as string]);
    }
  }

  const families = new Map<string, FamilyEdge>();
  for (const id of order) {
    const ps = ix.parents(id).filter((p) => gen.has(p) && (gen.get(p) as number) === (gen.get(id) as number) - 1).sort();
    if (!ps.length) continue;
    const key = ps.join("+");
    const f = families.get(key);
    if (f) f.children.push(id);
    else families.set(key, { parents: ps, children: [id] });
  }

  return { nodes, couples, families: [...families.values()], width: round(maxX - minX), generations: gens.length };
}

const round = (n: number) => Math.round(n * 1000) / 1000;
