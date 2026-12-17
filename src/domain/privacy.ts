import type { PersonNode } from "./types";

/**
 * The single privacy filter. Every person record that leaves the server
 * (pages, linked trees, pending requests, photos) passes through `redactPerson`
 * or `candidateView`. Photos are served by /api/photo, which applies the same rules.
 *
 * Rules:
 * - Members of the person's own tree see everything.
 * - Families with an approved link see living people's name, photo and birth
 *   year only; personal details (places, notes) stay inside the family.
 * - Anyone else sees living people as an anonymous "Orang hidup" placeholder.
 * - Deceased people are visible to linked families and the public, minus notes.
 */

export type Access = "member" | "linked" | "public";

export type VisiblePerson = PersonNode & { redacted?: boolean };

/** People with no death record who were born less than this many years ago count as living. */
export const LIVING_YEARS = 110;

export function isLiving(p: Pick<PersonNode, "isDeceased" | "birthYear">, currentYear: number): boolean {
  if (p.isDeceased) return false;
  if (p.birthYear != null && currentYear - p.birthYear >= LIVING_YEARS) return false;
  return true;
}

export function redactPerson(p: PersonNode, access: Access, currentYear: number): VisiblePerson {
  if (access === "member") return p;
  const living = isLiving(p, currentYear);

  if (!living) {
    return { ...p, notes: null, claimedByUserId: null };
  }

  if (access === "linked") {
    return {
      id: p.id,
      treeId: p.treeId,
      givenName: p.givenName,
      surname: p.surname,
      title: p.title,
      sex: p.sex,
      birthYear: p.birthYear,
      birthQualifier: p.birthQualifier,
      isDeceased: false,
      photoUrl: p.photoUrl,
      redacted: true,
    };
  }

  return { id: p.id, treeId: p.treeId, givenName: "Orang hidup", sex: "U", isDeceased: false, redacted: true };
}

/**
 * How a person in another family's tree is shown to someone who only typed
 * their Family Code (no approved link yet): just enough to recognise them.
 * Deceased people are public anyway. Living people show their name only: no
 * photo, no birth year, no places. The requester already knows the birth year
 * (it is one of the two signals needed to suggest them at all).
 */
export function candidateView(p: PersonNode, currentYear: number): VisiblePerson {
  if (!isLiving(p, currentYear)) return redactPerson(p, "public", currentYear);
  return {
    id: p.id,
    treeId: p.treeId,
    title: p.title,
    givenName: p.givenName,
    surname: p.surname,
    sex: p.sex,
    isDeceased: false,
    redacted: true,
  };
}

/** Decide the access level a viewer has to a record in `personTreeId`. */
export function accessFor(personTreeId: string, memberTreeIds: ReadonlySet<string>, linkedTreeIds: ReadonlySet<string>): Access {
  if (memberTreeIds.has(personTreeId)) return "member";
  if (linkedTreeIds.has(personTreeId)) return "linked";
  return "public";
}
