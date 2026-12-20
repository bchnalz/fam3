import { describe, expect, it } from "vitest";
import { FamilyIndex } from "../graph";
import { hasAncestorLoop, linkProblem } from "../link-check";
import type { FamilyGraph, PersonNode } from "../types";

const p = (id: string, treeId: string, sex: PersonNode["sex"] = "L"): PersonNode => ({ id, treeId, givenName: id, sex, isDeceased: false });

/** Tree A: kakek -> ayah -> anak.  Tree B: x -> y. No birth years, so only structure decides. */
function graph(sameAs: { a: string; b: string }[] = []): FamilyGraph {
  const people = [p("kakek", "A"), p("ayah", "A"), p("anak", "A"), p("ibu", "A", "P"), p("x", "B"), p("y", "B")];
  return {
    persons: new Map(people.map((q) => [q.id, q])),
    parentLinks: [
      { childId: "ayah", parentId: "kakek", kind: "biological" },
      { childId: "anak", parentId: "ayah", kind: "biological" },
      { childId: "y", parentId: "x", kind: "biological" },
    ],
    unions: [{ id: "u", partnerA: "ayah", partnerB: "ibu", status: "married" }],
    sameAs,
  };
}

describe("linkProblem", () => {
  it("accepts a plain link", () => {
    expect(linkProblem(graph(), "ayah", "y")).toBeNull();
  });

  it("refuses different sex", () => {
    expect(linkProblem(graph(), "ibu", "x")).toMatch(/Jenis kelamin/);
  });

  it("refuses joining a second person of the same tree to someone already linked", () => {
    expect(linkProblem(graph([{ a: "ayah", b: "y" }]), "anak", "y")).toMatch(/sekali/);
  });

  it("refuses a link that makes someone their own ancestor", () => {
    // anak = x would make x (anak) the father of y = kakek, the grandfather of anak.
    expect(linkProblem(graph([{ a: "kakek", b: "y" }]), "anak", "x")).toMatch(/leluhurnya sendiri/);
  });

  it("refuses joining someone to their own parent", () => {
    expect(linkProblem(graph([{ a: "ayah", b: "x" }]), "anak", "x")).toMatch(/orang tua/);
  });

  it("refuses a link that already exists", () => {
    expect(linkProblem(graph([{ a: "ayah", b: "y" }]), "ayah", "y")).toMatch(/sudah tersambung/);
  });
});

describe("hasAncestorLoop", () => {
  it("is false for a normal family", () => {
    expect(hasAncestorLoop(new FamilyIndex(graph()))).toBe(false);
  });
});
