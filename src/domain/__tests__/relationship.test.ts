import { describe, expect, it } from "vitest";
import { FamilyIndex } from "../graph";
import { relate, stepLabel } from "../relationship";
import { sampleGraph, TREE_A } from "../sample-family";

const ix = (linked = false) => new FamilyIndex(sampleGraph(linked), TREE_A);
const term = (a: string, b: string, linked = false) => relate(ix(linked), a, b)?.term;

describe("relate: blood relationships", () => {
  it.each([
    ["andi", "bambang", "ayah"],
    ["andi", "endang", "ibu"],
    ["andi", "soedarmo", "kakek"],
    ["andi", "sri", "nenek"],
    ["andi", "nadia", "adik perempuan"],
    ["nadia", "andi", "kakak laki-laki"],
    ["andi", "kirana", "anak"],
    ["siti", "kirana", "cicit"],
    ["andi", "rina", "sepupu"],
    ["rina", "nadia", "sepupu"],
    ["andi", "hadi", "pakde"], // older than Bambang
    ["andi", "dewi", "bulik"], // younger than Bambang
    ["hadi", "andi", "keponakan"],
  ])("%s → %s is %s", (a, b, expected) => {
    expect(term(a, b)).toBe(expected);
  });

  it("returns the path through the common ancestor", () => {
    expect(relate(ix(), "andi", "rina")?.path).toEqual(["andi", "bambang", "soedarmo", "hadi", "rina"]);
  });
});

describe("relate: marriage and in-laws", () => {
  it.each([
    ["andi", "sari", "istri"],
    ["sari", "andi", "suami"],
    ["sari", "bambang", "ayah mertua"],
    ["sari", "nadia", "ipar"],
    ["bambang", "sari", "menantu"],
    ["andi", "ratna", "bude"], // married to pakde Hadi
  ])("%s → %s is %s", (a, b, expected) => {
    expect(term(a, b)).toBe(expected);
  });
});

describe("relate: across linked trees", () => {
  it("finds nothing before the trees are linked", () => {
    expect(relate(ix(false), "andi", "joko")).toBeNull();
  });

  it("walks into the other family's tree once Sari's records are linked", () => {
    expect(term("andi", "joko", true)).toBe("ayah mertua");
    expect(term("andi", "dimas", true)).toBe("ipar");
    expect(term("bambang", "joko", true)).toBe("besan");
    expect(term("kirana", "wati", true)).toBe("nenek");
  });

  it("treats both records of a linked person as the same human", () => {
    expect(term("sari", "b-sari", true)).toBe("orang yang sama");
  });
});

describe("stepLabel", () => {
  it("labels parent, child and spouse steps", () => {
    const i = ix();
    expect(stepLabel(i, "andi", "bambang")).toBe("ayahnya");
    expect(stepLabel(i, "bambang", "andi")).toBe("anaknya");
    expect(stepLabel(i, "andi", "sari")).toBe("pasangannya");
  });
});
