import type { FamilyGraph, ParentLink, PersonNode, Union } from "./types";

/**
 * A believable sample family used by unit tests, the local demo seed and
 * screenshots. Every name here is fictional.
 *
 * Tree A ("Keluarga Pratama") is the viewer's tree. Tree B ("Keluarga
 * Wulandari") is another family; Sari exists in both and is joined by a link.
 */

export const TREE_A = "00000000-0000-4000-8000-00000000000a";
export const TREE_B = "00000000-0000-4000-8000-00000000000b";

type Seed = Omit<PersonNode, "treeId" | "isDeceased"> & { tree?: "A" | "B"; isDeceased?: boolean };

const people: Seed[] = [
  { id: "soedarmo", title: "H.", givenName: "Soedarmo", sex: "L", birthYear: 1938, deathYear: 2015, birthPlace: "Klaten", burialPlace: "Klaten" },
  { id: "siti", title: "Hj.", givenName: "Siti", surname: "Aminah", sex: "P", birthYear: 1942, birthPlace: "Klaten", domicile: "Klaten" },
  { id: "wiryo", givenName: "Wiryo", surname: "Hartono", sex: "L", birthYear: 1935, deathYear: 2009, birthPlace: "Magelang", burialPlace: "Magelang" },
  { id: "sri", givenName: "Sri", surname: "Rahayu", sex: "P", birthYear: 1940, deathYear: 2020, birthPlace: "Magelang", burialPlace: "Magelang" },
  { id: "dewi", givenName: "Dewi", surname: "Kartika", sex: "P", birthYear: 1970, birthPlace: "Klaten", domicile: "Yogyakarta" },
  { id: "hadi", givenName: "Hadi", surname: "Purnomo", sex: "L", birthYear: 1962, birthPlace: "Klaten", domicile: "Klaten" },
  { id: "ratna", givenName: "Ratna", surname: "Sari", sex: "P", birthYear: 1964, birthPlace: "Solo", domicile: "Klaten" },
  { id: "bambang", givenName: "Bambang", surname: "Sutrisno", sex: "L", birthYear: 1965, birthPlace: "Klaten", domicile: "Yogyakarta" },
  { id: "endang", givenName: "Endang", surname: "Lestari", sex: "P", birthYear: 1968, birthPlace: "Magelang", domicile: "Yogyakarta" },
  { id: "rina", givenName: "Rina", surname: "Purnamasari", sex: "P", birthYear: 1994, birthPlace: "Solo", domicile: "Surakarta" },
  { id: "nadia", givenName: "Nadia", surname: "Putri", sex: "P", birthYear: 1998, birthPlace: "Yogyakarta", domicile: "Bandung" },
  { id: "andi", givenName: "Andi", surname: "Pratama", sex: "L", birthYear: 1992, birthPlace: "Yogyakarta", domicile: "Jakarta Selatan" },
  { id: "sari", givenName: "Sari", surname: "Wulandari", sex: "P", birthYear: 1993, birthPlace: "Semarang", domicile: "Jakarta Selatan" },
  { id: "kirana", givenName: "Kirana", surname: "Ayu", sex: "P", birthYear: 2019, birthPlace: "Jakarta", domicile: "Jakarta Selatan" },
  { id: "bima", givenName: "Bima", surname: "Arya", sex: "L", birthYear: 2022, birthPlace: "Jakarta", domicile: "Jakarta Selatan" },
  // Tree B
  { id: "b-sari", tree: "B", givenName: "Sari", surname: "Wulandari", sex: "P", birthYear: 1993, birthPlace: "Semarang", domicile: "Jakarta Selatan" },
  { id: "joko", tree: "B", givenName: "Joko", surname: "Susilo", sex: "L", birthYear: 1963, birthPlace: "Semarang", domicile: "Semarang" },
  { id: "wati", tree: "B", givenName: "Wati", surname: "Handayani", sex: "P", birthYear: 1966, birthPlace: "Semarang", domicile: "Semarang" },
  { id: "dimas", tree: "B", givenName: "Dimas", surname: "Wicaksono", sex: "L", birthYear: 1996, birthPlace: "Semarang", domicile: "Tokyo, Jepang" },
];

const parentPairs: [string, string, string][] = [
  ["dewi", "soedarmo", "siti"],
  ["hadi", "soedarmo", "siti"],
  ["bambang", "soedarmo", "siti"],
  ["endang", "wiryo", "sri"],
  ["rina", "hadi", "ratna"],
  ["nadia", "bambang", "endang"],
  ["andi", "bambang", "endang"],
  ["kirana", "andi", "sari"],
  ["bima", "andi", "sari"],
  ["b-sari", "joko", "wati"],
  ["dimas", "joko", "wati"],
];

const couplePairs: [string, string][] = [
  ["soedarmo", "siti"],
  ["wiryo", "sri"],
  ["hadi", "ratna"],
  ["bambang", "endang"],
  ["andi", "sari"],
  ["joko", "wati"],
];

export function samplePersons(): PersonNode[] {
  return people.map(({ tree, ...p }) => ({
    ...p,
    treeId: tree === "B" ? TREE_B : TREE_A,
    isDeceased: p.deathYear != null,
  }));
}

export function sampleParentLinks(): ParentLink[] {
  return parentPairs.flatMap(([child, a, b]) => [
    { childId: child, parentId: a, kind: "biological" as const },
    { childId: child, parentId: b, kind: "biological" as const },
  ]);
}

export function sampleUnions(): Union[] {
  return couplePairs.map(([a, b], i) => ({ id: `u${i}`, partnerA: a, partnerB: b, status: "married" as const }));
}

/** The sample graph; pass `linked` to include the approved Sari link. */
export function sampleGraph(linked: boolean): FamilyGraph {
  return {
    persons: new Map(samplePersons().map((p) => [p.id, p])),
    parentLinks: sampleParentLinks(),
    unions: sampleUnions(),
    sameAs: linked ? [{ a: "sari", b: "b-sari" }] : [],
  };
}
