import { describe, expect, it } from "vitest";
import { FamilyIndex } from "../graph";
import { layoutTree } from "../layout";
import { sampleGraph, TREE_A } from "../sample-family";

function check(linked: boolean) {
  const ix = new FamilyIndex(sampleGraph(linked), TREE_A);
  const l = layoutTree(ix, "andi");
  const at = new Map(l.nodes.map((n) => [n.id, n]));
  return { l, at, ix };
}

describe("layoutTree", () => {
  for (const linked of [false, true]) {
    describe(linked ? "with linked tree" : "single tree", () => {
      it("never overlaps two cards in the same generation", () => {
        const { l } = check(linked);
        const byGen = new Map<number, number[]>();
        for (const n of l.nodes) byGen.set(n.gen, [...(byGen.get(n.gen) ?? []), n.x]);
        for (const xs of byGen.values()) {
          xs.sort((a, b) => a - b);
          for (let i = 1; i < xs.length; i++) expect((xs[i] as number) - (xs[i - 1] as number)).toBeGreaterThanOrEqual(1);
        }
      });

      it("puts parents one generation above their children", () => {
        const { l, at } = check(linked);
        for (const f of l.families) {
          for (const p of f.parents) for (const c of f.children) expect(at.get(c)?.gen).toBe((at.get(p)?.gen as number) + 1);
        }
      });

      it("never places a spouse between their partner and the partner's siblings", () => {
        const { at } = check(linked);
        const [andi, sari, nadia] = ["andi", "sari", "nadia"].map((id) => at.get(id)?.x as number);
        const between = (x: number, a: number, b: number) => x > Math.min(a, b) && x < Math.max(a, b);
        expect(between(sari as number, andi as number, nadia as number)).toBe(false);
      });

      it("keeps spouses next to each other", () => {
        const { l, at } = check(linked);
        for (const [a, b] of l.couples) expect(Math.abs((at.get(a)?.x as number) - (at.get(b)?.x as number))).toBeLessThan(1.5);
      });
    });
  }

  it("puts in-laws from a linked tree on their own child's side", () => {
    const { at, ix } = check(true);
    const sari = at.get(ix.canon("sari"))?.x as number;
    const andi = at.get("andi")?.x as number;
    const joko = at.get("joko")?.x as number;
    const bambang = at.get("bambang")?.x as number;
    // Sari's parents stand on Sari's side of the couple, Andi's parents on Andi's.
    expect(Math.sign(joko - bambang)).toBe(Math.sign(sari - andi));
  });

  it("only lays out the focus person's connected family", () => {
    const { at } = check(false);
    expect(at.has("joko")).toBe(false);
    expect(check(true).at.has("joko")).toBe(true);
  });

  it("starts at x = 0 and the oldest generation at gen 0", () => {
    const { l, at } = check(false);
    expect(Math.min(...l.nodes.map((n) => n.x))).toBe(0);
    expect(at.get("soedarmo")?.gen).toBe(0);
    expect(at.get("kirana")?.gen).toBe(3);
  });
});
