import { describe, expect, it } from "vitest";
import { canSuggest, matchScore, normalizeName, suggestMatches } from "../matching";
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
    const top = suggestMatches(all.filter((x) => x.treeId === TREE_A), all.filter((x) => x.treeId === TREE_B), 2026)[0];
    expect(top?.mine.id).toBe("sari");
    expect(top?.theirs.id).toBe("b-sari");
    expect(top?.score).toBeGreaterThanOrEqual(90);
  });
});

describe("living people need two signals", () => {
  const joko = p({ givenName: "Joko", surname: "Susilo", sex: "L", birthYear: 1963 });

  it("does not suggest a living person from a name alone", () => {
    // Exact name + "both alive" used to reach 63 points and reveal Joko's birth year.
    const guess = p({ givenName: "Joko", surname: "Susilo", sex: "L" });
    expect(canSuggest(guess, joko, 2026)).toBeNull();
  });

  it("does not suggest a living person when the birth year is far off", () => {
    expect(canSuggest(p({ givenName: "Joko Susilo", sex: "L", birthYear: 1970 }), joko, 2026)).toBeNull();
  });

  it("suggests a living person when name and birth year (within 2) both match", () => {
    expect(canSuggest(p({ givenName: "Joko Susilo", sex: "L", birthYear: 1964 }), joko, 2026)).not.toBeNull();
  });

  it("still suggests someone who has passed away from a strong name match", () => {
    const late = p({ givenName: "Soedarmo", sex: "L", birthYear: 1938, deathYear: 2015, isDeceased: true });
    expect(canSuggest(p({ givenName: "Sudarmo", sex: "L", isDeceased: true }), late, 2026)).not.toBeNull();
  });
});
