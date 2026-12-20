import "server-only";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { accessFor, candidateView, isLiving, redactPerson, type VisiblePerson } from "@/domain/privacy";
import type { ParentLink, PersonNode, Union } from "@/domain/types";
import { getDb } from "@/lib/db";
import { parentChild, personLinks, persons, treeMembers, trees, unions } from "@/lib/db/schema";

/**
 * Data access layer. Every read goes through the viewer's membership and the
 * privacy filter; nothing here trusts ids sent by the browser.
 */

export interface Membership {
  treeId: string;
  treeName: string;
  code: string;
  role: "owner" | "editor" | "viewer";
  selfPersonId: string | null;
}

export interface LinkRequestView {
  id: string;
  fromTreeName: string;
  toTreeName: string;
  fromPerson: VisiblePerson;
  toPerson: VisiblePerson;
  score: number | null;
}

export interface FamilyView {
  tree: Membership;
  persons: VisiblePerson[];
  parentLinks: ParentLink[];
  unions: Union[];
  sameAs: { a: string; b: string }[];
  linkedTrees: { treeId: string; name: string; linkId: string }[];
  incoming: LinkRequestView[];
  outgoing: LinkRequestView[];
  currentYear: number;
}

export async function getMembership(userId: string): Promise<Membership | null> {
  const db = await getDb();
  const rows = await db
    .select({
      treeId: treeMembers.treeId,
      role: treeMembers.role,
      selfPersonId: treeMembers.selfPersonId,
      treeName: trees.name,
      code: trees.code,
    })
    .from(treeMembers)
    .innerJoin(trees, eq(trees.id, treeMembers.treeId))
    .where(eq(treeMembers.userId, userId))
    .orderBy(treeMembers.createdAt)
    .limit(1);
  return rows[0] ?? null;
}

/**
 * The address a browser uses for a person's photo. Never the stored file
 * itself: /api/photo checks the viewer's access on every request, so a
 * disconnected family or a removed person stops showing at once.
 */
export function photoSrc(r: Pick<typeof persons.$inferSelect, "id" | "photoUrl" | "updatedAt">): string | null {
  return r.photoUrl ? `/api/photo/${r.id}?v=${r.updatedAt.getTime().toString(36)}` : null;
}

export function toNode(r: typeof persons.$inferSelect): PersonNode {
  return {
    id: r.id,
    treeId: r.treeId,
    title: r.title,
    givenName: r.givenName,
    surname: r.surname,
    sex: r.sex,
    birthYear: r.birthYear,
    birthQualifier: r.birthQualifier,
    birthPlace: r.birthPlace,
    deathYear: r.deathYear,
    isDeceased: r.isDeceased,
    domicile: r.domicile,
    burialPlace: r.burialPlace,
    photoUrl: photoSrc(r),
    notes: r.notes,
    claimedByUserId: r.claimedByUserId,
  };
}

export async function loadFamilyView(userId: string): Promise<FamilyView | null> {
  const m = await getMembership(userId);
  if (!m) return null;
  const db = await getDb();
  const currentYear = new Date().getFullYear();

  const links = await db
    .select()
    .from(personLinks)
    .where(and(or(eq(personLinks.fromTreeId, m.treeId), eq(personLinks.toTreeId, m.treeId)), inArray(personLinks.status, ["pending", "approved"])));

  const approved = links.filter((l) => l.status === "approved");
  const linkedTreeIds = new Set(approved.map((l) => (l.fromTreeId === m.treeId ? l.toTreeId : l.fromTreeId)));
  const pendingTreeIds = links.filter((l) => l.status === "pending").map((l) => (l.fromTreeId === m.treeId ? l.toTreeId : l.fromTreeId));
  const treeIds = [m.treeId, ...linkedTreeIds];

  const [personRows, pcRows, unionRows, treeRows, pendingPeople] = await Promise.all([
    db.select().from(persons).where(and(inArray(persons.treeId, treeIds), isNull(persons.deletedAt))),
    db.select().from(parentChild).where(inArray(parentChild.treeId, treeIds)),
    db.select().from(unions).where(inArray(unions.treeId, treeIds)),
    db.select({ id: trees.id, name: trees.name }).from(trees).where(inArray(trees.id, [...treeIds, ...pendingTreeIds])),
    links.some((l) => l.status === "pending")
      ? db
          .select()
          .from(persons)
          .where(inArray(persons.id, links.filter((l) => l.status === "pending").flatMap((l) => [l.fromPersonId, l.toPersonId])))
      : Promise.resolve([]),
  ]);

  // Relations of removed people stay stored for Urungkan, but are not shown or counted.
  const live = new Set(personRows.map((r) => r.id));
  const member = new Set([m.treeId]);
  const redact = (r: typeof persons.$inferSelect) => redactPerson(toNode(r), accessFor(r.treeId, member, linkedTreeIds), currentYear);
  const treeName = new Map(treeRows.map((t) => [t.id, t.name]));
  const pendingById = new Map(pendingPeople.map((p) => [p.id, p]));
  // A pending request shows the other family's person only as the code lookup
  // did: no photo, and for a living person no birth year. Nothing is shared
  // until the other family approves.
  const asLinked = (id: string) => {
    const r = pendingById.get(id);
    if (!r || r.deletedAt) return null;
    return r.treeId === m.treeId ? redactPerson(toNode(r), "member", currentYear) : candidateView(toNode(r), currentYear);
  };
  const requestView = (l: (typeof links)[number]): LinkRequestView | null => {
    const fromPerson = asLinked(l.fromPersonId);
    const toPerson = asLinked(l.toPersonId);
    if (!fromPerson || !toPerson) return null;
    return {
      id: l.id,
      fromTreeName: treeName.get(l.fromTreeId) ?? "",
      toTreeName: treeName.get(l.toTreeId) ?? "",
      fromPerson,
      toPerson,
      score: l.score,
    };
  };
  const pending = links.filter((l) => l.status === "pending");

  return {
    tree: m,
    persons: personRows.map(redact),
    parentLinks: pcRows
      .filter((r) => live.has(r.childId) && live.has(r.parentId))
      .map((r) => ({ childId: r.childId, parentId: r.parentId, kind: r.kind })),
    unions: unionRows
      .filter((u) => live.has(u.partnerA) && live.has(u.partnerB))
      .map((u) => ({ id: u.id, partnerA: u.partnerA, partnerB: u.partnerB, status: u.status })),
    sameAs: approved.map((l) => ({ a: l.fromPersonId, b: l.toPersonId })),
    linkedTrees: approved.map((l) => {
      const other = l.fromTreeId === m.treeId ? l.toTreeId : l.fromTreeId;
      return { treeId: other, name: treeName.get(other) ?? "", linkId: l.id };
    }),
    incoming: pending.filter((l) => l.toTreeId === m.treeId).map(requestView).filter((x): x is LinkRequestView => !!x),
    outgoing: pending.filter((l) => l.fromTreeId === m.treeId).map(requestView).filter((x): x is LinkRequestView => !!x),
    currentYear,
  };
}

/**
 * The stored photo reference of `personId`, if the viewer may see it, else null.
 * Same rules as `redactPerson`: own tree, a family with an approved link, or a
 * person who has passed away. Removed people and pending requests show nothing.
 */
export async function photoForViewer(userId: string, personId: string): Promise<{ ref: string; version: string } | null> {
  const m = await getMembership(userId);
  if (!m) return null;
  const db = await getDb();
  const [p] = await db
    .select()
    .from(persons)
    .where(and(eq(persons.id, personId), isNull(persons.deletedAt)));
  if (!p?.photoUrl) return null;
  const version = p.updatedAt.getTime().toString(36);
  if (p.treeId === m.treeId) return { ref: p.photoUrl, version };
  const [link] = await db
    .select({ id: personLinks.id })
    .from(personLinks)
    .where(
      and(
        eq(personLinks.status, "approved"),
        or(
          and(eq(personLinks.fromTreeId, m.treeId), eq(personLinks.toTreeId, p.treeId)),
          and(eq(personLinks.fromTreeId, p.treeId), eq(personLinks.toTreeId, m.treeId)),
        ),
      ),
    )
    .limit(1);
  if (link) return { ref: p.photoUrl, version };
  return isLiving(toNode(p), new Date().getFullYear()) ? null : { ref: p.photoUrl, version };
}
