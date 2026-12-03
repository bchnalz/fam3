import "server-only";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { generateFamilyCode, normalizeFamilyCode } from "@/domain/family-code";
import { suggestMatches } from "@/domain/matching";
import { redactPerson, type VisiblePerson } from "@/domain/privacy";
import { getDb } from "@/lib/db";
import { changeLog, parentChild, personLinks, persons, treeMembers, trees, unions } from "@/lib/db/schema";
import { getMembership, toNode } from "./family";
import type { PersonInput, Relation } from "./validation";

/** A failure the person can fix, shown as-is in the UI (in Indonesian). */
export class UserFacingError extends Error {}

type Tx = Parameters<Parameters<Awaited<ReturnType<typeof getDb>>["transaction"]>[0]>[0];

async function requireEditor(userId: string) {
  const m = await getMembership(userId);
  if (!m) throw new UserFacingError("Anda belum punya pohon keluarga.");
  if (m.role === "viewer") throw new UserFacingError("Anda hanya bisa melihat pohon ini. Minta pemilik untuk menjadikan Anda editor.");
  return m;
}

async function log(tx: Tx, treeId: string, actor: string, action: string, entity: string, entityId: string, before: unknown, after: unknown) {
  await tx.insert(changeLog).values({ treeId, actorUserId: actor, action, entity, entityId, before: before ?? null, after: after ?? null });
}

function personValues(input: PersonInput) {
  return {
    title: input.title || null,
    givenName: input.givenName.trim(),
    surname: input.surname?.trim() || null,
    sex: input.sex,
    birthYear: input.birthYear ?? null,
    birthQualifier: input.birthQualifier,
    birthPlace: input.birthPlace?.trim() || null,
    isDeceased: input.isDeceased,
    deathYear: input.isDeceased ? (input.deathYear ?? null) : null,
    burialPlace: input.isDeceased ? input.burialPlace?.trim() || null : null,
    domicile: input.isDeceased ? null : input.domicile?.trim() || null,
  };
}

/** First run: create the viewer's tree with themselves as the first person. */
export async function createTreeWithSelf(userId: string, self: PersonInput) {
  if (await getMembership(userId)) throw new UserFacingError("Anda sudah punya pohon keluarga.");
  const db = await getDb();
  return db.transaction(async (tx) => {
    const surname = self.surname?.trim();
    const [tree] = await tx
      .insert(trees)
      .values({ name: surname ? `Keluarga ${surname}` : `Keluarga ${self.givenName.trim()}`, ownerId: userId, code: generateFamilyCode() })
      .returning();
    if (!tree) throw new Error("tree insert failed");
    const [me] = await tx
      .insert(persons)
      .values({ ...personValues({ ...self, isDeceased: false }), treeId: tree.id, createdBy: userId, claimedByUserId: userId })
      .returning();
    if (!me) throw new Error("person insert failed");
    await tx.insert(treeMembers).values({ treeId: tree.id, userId, role: "owner", selfPersonId: me.id });
    await log(tx, tree.id, userId, "create", "tree", tree.id, null, { name: tree.name });
    return tree.id;
  });
}

/**
 * Add a relative of `anchorId`. Parents of a new child are the anchor and the
 * anchor's only spouse; a new sibling shares the anchor's parents.
 */
export async function addRelative(userId: string, anchorId: string, relation: Relation, input: PersonInput): Promise<string> {
  const m = await requireEditor(userId);
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [anchor] = await tx
      .select()
      .from(persons)
      .where(and(eq(persons.id, anchorId), eq(persons.treeId, m.treeId), isNull(persons.deletedAt)));
    if (!anchor) throw new UserFacingError("Orang ini tidak ada di pohon Anda.");

    const anchorParents = await tx.select().from(parentChild).where(eq(parentChild.childId, anchorId));
    if (relation === "parent" && anchorParents.length >= 2) {
      throw new UserFacingError(`${anchor.givenName} sudah punya ayah dan ibu di pohon.`);
    }
    if (relation === "sibling" && anchorParents.length === 0) {
      throw new UserFacingError(`Tambahkan dulu orang tua ${anchor.givenName}, supaya saudaranya bisa tersambung.`);
    }

    const [created] = await tx
      .insert(persons)
      .values({ ...personValues(input), treeId: m.treeId, createdBy: userId })
      .returning();
    if (!created) throw new Error("person insert failed");

    if (relation === "child") {
      const spouseRows = await tx
        .select()
        .from(unions)
        .where(and(eq(unions.treeId, m.treeId), or(eq(unions.partnerA, anchorId), eq(unions.partnerB, anchorId))));
      const parents = [anchorId];
      if (spouseRows.length === 1) {
        const u = spouseRows[0] as (typeof spouseRows)[number];
        parents.push(u.partnerA === anchorId ? u.partnerB : u.partnerA);
      }
      await tx.insert(parentChild).values(parents.map((p) => ({ treeId: m.treeId, childId: created.id, parentId: p })));
    } else if (relation === "parent") {
      await tx.insert(parentChild).values({ treeId: m.treeId, childId: anchorId, parentId: created.id });
      const other = anchorParents[0];
      if (other) await tx.insert(unions).values({ treeId: m.treeId, partnerA: other.parentId, partnerB: created.id });
    } else if (relation === "sibling") {
      await tx.insert(parentChild).values(anchorParents.map((p) => ({ treeId: m.treeId, childId: created.id, parentId: p.parentId })));
    } else {
      await tx.insert(unions).values({ treeId: m.treeId, partnerA: anchorId, partnerB: created.id });
    }

    await log(tx, m.treeId, userId, "add", "person", created.id, null, { relation, anchorId, person: personValues(input) });
    return created.id;
  });
}

export async function updatePerson(userId: string, personId: string, input: PersonInput) {
  const m = await requireEditor(userId);
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [before] = await tx.select().from(persons).where(and(eq(persons.id, personId), eq(persons.treeId, m.treeId)));
    if (!before) throw new UserFacingError("Orang ini tidak ada di pohon Anda.");
    const values = personValues(input);
    await tx.update(persons).set({ ...values, updatedAt: new Date() }).where(eq(persons.id, personId));
    await log(tx, m.treeId, userId, "update", "person", personId, toNode(before), values);
  });
}

export async function setPhoto(userId: string, personId: string, photoUrl: string | null) {
  const m = await requireEditor(userId);
  const db = await getDb();
  const updated = await db
    .update(persons)
    .set({ photoUrl, updatedAt: new Date() })
    .where(and(eq(persons.id, personId), eq(persons.treeId, m.treeId)))
    .returning({ id: persons.id });
  if (!updated.length) throw new UserFacingError("Orang ini tidak ada di pohon Anda.");
}

/** Soft delete, so "Urungkan" can bring the person back with all their relations. */
export async function removePerson(userId: string, personId: string) {
  const m = await requireEditor(userId);
  if (m.selfPersonId === personId) throw new UserFacingError("Profil Anda sendiri tidak bisa dihapus.");
  const db = await getDb();
  await db.transaction(async (tx) => {
    const res = await tx
      .update(persons)
      .set({ deletedAt: new Date() })
      .where(and(eq(persons.id, personId), eq(persons.treeId, m.treeId), isNull(persons.deletedAt)))
      .returning({ id: persons.id });
    if (!res.length) throw new UserFacingError("Orang ini tidak ada di pohon Anda.");
    await log(tx, m.treeId, userId, "remove", "person", personId, null, null);
  });
}

export async function restorePerson(userId: string, personId: string) {
  const m = await requireEditor(userId);
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.update(persons).set({ deletedAt: null }).where(and(eq(persons.id, personId), eq(persons.treeId, m.treeId)));
    await log(tx, m.treeId, userId, "restore", "person", personId, null, null);
  });
}

/** Look up another family by its code and suggest who might be the same person. */
export async function lookupFamilyCode(userId: string, rawCode: string) {
  const m = await getMembership(userId);
  if (!m) throw new UserFacingError("Buat pohon keluarga Anda dulu.");
  const code = normalizeFamilyCode(rawCode);
  if (!code) throw new UserFacingError("Kode tidak valid. Periksa lagi hurufnya, contoh: FAM-7K2Q-9XD.");
  const db = await getDb();
  const [tree] = await db.select().from(trees).where(eq(trees.code, code));
  if (!tree) throw new UserFacingError("Kode tidak ditemukan. Mungkin kodenya sudah diganti oleh pemiliknya.");
  if (tree.id === m.treeId) throw new UserFacingError("Ini kode keluarga Anda sendiri.");

  const [mine, theirs] = await Promise.all([
    db.select().from(persons).where(and(eq(persons.treeId, m.treeId), isNull(persons.deletedAt))),
    db.select().from(persons).where(and(eq(persons.treeId, tree.id), isNull(persons.deletedAt))),
  ]);
  const year = new Date().getFullYear();
  const theirNodes = theirs.map(toNode);
  const matches = suggestMatches(mine.map(toNode), theirNodes, 60, 5).map((s) => ({
    mine: s.mine,
    theirs: redactPerson(s.theirs, "linked", year),
    score: s.score,
    reasons: s.reasons,
  }));
  return {
    treeId: tree.id,
    name: tree.name,
    count: theirs.length,
    matches,
    theirPeople: theirNodes.map((p) => redactPerson(p, "linked", year)) as VisiblePerson[],
  };
}

export async function requestLink(userId: string, myPersonId: string, rawCode: string, theirPersonId: string, score: number | null) {
  const m = await requireEditor(userId);
  const code = normalizeFamilyCode(rawCode);
  if (!code) throw new UserFacingError("Kode tidak valid.");
  const db = await getDb();
  const [tree] = await db.select().from(trees).where(eq(trees.code, code));
  if (!tree || tree.id === m.treeId) throw new UserFacingError("Kode tidak ditemukan.");
  const [mine] = await db.select().from(persons).where(and(eq(persons.id, myPersonId), eq(persons.treeId, m.treeId)));
  const [theirs] = await db.select().from(persons).where(and(eq(persons.id, theirPersonId), eq(persons.treeId, tree.id)));
  if (!mine || !theirs) throw new UserFacingError("Orang yang dipilih tidak ditemukan.");

  const existing = await db
    .select({ id: personLinks.id })
    .from(personLinks)
    .where(
      and(
        inArray(personLinks.status, ["pending", "approved"]),
        or(
          and(eq(personLinks.fromPersonId, myPersonId), eq(personLinks.toPersonId, theirPersonId)),
          and(eq(personLinks.fromPersonId, theirPersonId), eq(personLinks.toPersonId, myPersonId)),
        ),
      ),
    );
  if (existing.length) throw new UserFacingError("Permintaan untuk orang ini sudah ada.");

  await db.transaction(async (tx) => {
    const [link] = await tx
      .insert(personLinks)
      .values({ fromTreeId: m.treeId, fromPersonId: myPersonId, toTreeId: tree.id, toPersonId: theirPersonId, score, requestedBy: userId })
      .returning();
    await log(tx, m.treeId, userId, "request", "person_link", link?.id ?? "", null, { toTreeId: tree.id, theirPersonId });
  });
}

/** Only an owner or editor of the receiving tree can approve or reject. */
export async function decideLink(userId: string, linkId: string, approve: boolean) {
  const m = await requireEditor(userId);
  const db = await getDb();
  await db.transaction(async (tx) => {
    const res = await tx
      .update(personLinks)
      .set({ status: approve ? "approved" : "rejected", decidedBy: userId, decidedAt: new Date() })
      .where(and(eq(personLinks.id, linkId), eq(personLinks.toTreeId, m.treeId), eq(personLinks.status, "pending")))
      .returning({ id: personLinks.id });
    if (!res.length) throw new UserFacingError("Permintaan ini sudah tidak berlaku.");
    await log(tx, m.treeId, userId, approve ? "approve" : "reject", "person_link", linkId, null, null);
  });
}

/** Either family can disconnect at any time. Pending requests can be withdrawn the same way. */
export async function revokeLink(userId: string, linkId: string) {
  const m = await requireEditor(userId);
  const db = await getDb();
  await db.transaction(async (tx) => {
    const res = await tx
      .update(personLinks)
      .set({ status: "revoked", decidedBy: userId, decidedAt: new Date() })
      .where(
        and(
          eq(personLinks.id, linkId),
          or(eq(personLinks.fromTreeId, m.treeId), eq(personLinks.toTreeId, m.treeId)),
          inArray(personLinks.status, ["pending", "approved"]),
        ),
      )
      .returning({ id: personLinks.id });
    if (!res.length) throw new UserFacingError("Sambungan ini sudah tidak aktif.");
    await log(tx, m.treeId, userId, "revoke", "person_link", linkId, null, null);
  });
}

/** Replace the Family Code; the old one stops working immediately. */
export async function rotateFamilyCode(userId: string) {
  const m = await requireEditor(userId);
  if (m.role !== "owner") throw new UserFacingError("Hanya pemilik pohon yang bisa mengganti kode.");
  const db = await getDb();
  const code = generateFamilyCode();
  await db.update(trees).set({ code, updatedAt: new Date() }).where(eq(trees.id, m.treeId));
  return code;
}
