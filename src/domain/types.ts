/**
 * Core domain types. These are plain data shapes, independent of the database
 * and of React, so the rules in `src/domain` can be unit-tested in isolation.
 */

export type Sex = "L" | "P" | "U";

/** How precise a birth or death date is. Mirrors GEDCOM date qualifiers. */
export type DateQualifier = "exact" | "year" | "about" | "before" | "after" | "unknown";

export type ParentKind = "biological" | "adopted" | "step" | "foster";

export interface PersonNode {
  id: string;
  treeId: string;
  givenName: string;
  surname?: string | null;
  /** Honorific or title shown before the name, e.g. "H.", "Hj.", "Raden". */
  title?: string | null;
  sex: Sex;
  birthYear?: number | null;
  birthQualifier?: DateQualifier;
  birthPlace?: string | null;
  deathYear?: number | null;
  isDeceased: boolean;
  domicile?: string | null;
  burialPlace?: string | null;
  photoUrl?: string | null;
  notes?: string | null;
  /** User id of the person who claimed this profile as themselves. */
  claimedByUserId?: string | null;
}

export interface ParentLink {
  childId: string;
  parentId: string;
  kind: ParentKind;
}

export interface Union {
  id: string;
  partnerA: string;
  partnerB: string;
  status: "married" | "divorced" | "widowed";
}

/** An approved link that says two person records in two trees are the same human. */
export interface SamePersonLink {
  a: string;
  b: string;
}

export interface FamilyGraph {
  persons: Map<string, PersonNode>;
  parentLinks: ParentLink[];
  unions: Union[];
  sameAs: SamePersonLink[];
}
