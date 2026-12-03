import { describe, expect, it } from "vitest";
import { matchScore, normalizeName, suggestMatches } from "../matching";
import { samplePersons, TREE_A, TREE_B } from "../sample-family";
import type { PersonNode } from "../types";

const p = (over: Partial<PersonNode>): PersonNode => ({ id: "x", treeId: "t", givenName: "", sex: "U", isDeceased: false, ...over });

describe("normalizeName", () => {
  it("folds pre-1972 spellings and drops honorifics", () => {
    expect(normalizeName("H. Soedjono Tjokro")).toEqual(["sujono", "cokro"]);
    expect(normalizeName("Hj. Siti Aminah")).toEqual(["siti", "aminah"]);
  });
});

describe("matchScore", () => {
  it("scores old and new spellings of the same person highly", () => {
    const a = p({ givenName: "Soedarmo", sex: "L", birthYear: 1938, birthPlace: "Klaten" });
    const b = p({ givenName: "Sudarmo", sex: "L", birthYear: 1938, birthPlace: "Klaten" });
    expect(matchScore(a, b).score).toBeGreaterThanOrEqual(90);
  });

  it("never matches different sexes", () => {
    expect(matchScore(p({ givenName: "Sari", sex: "P" }), p({ givenName: "Sari", sex: "L" })).score).toBe(0);
  });

  it("penalises far-apart birth years", () => {
    const a = p({ givenName: "Andi Pratama", birthYear: 1992 });
    expect(matchScore(a, p({ givenName: "Andi Pratama", birthYear: 1960 })).score).toBeLessThan(matchScore(a, p({ givenName: "Andi Pratama", birthYear: 1992 })).score);
  });
});

describe("suggestMatches", () => {
  it("finds Sari as the bridge between the two sample families", () => {
    const all = samplePersons();
    const top = suggestMatches(all.filter((x) => x.treeId === TREE_A), all.filter((x) => x.treeId === TREE_B))[0];
    expect(top?.mine.id).toBe("sari");
    expect(top?.theirs.id).toBe("b-sari");
    expect(top?.score).toBeGreaterThanOrEqual(90);
  });
});
