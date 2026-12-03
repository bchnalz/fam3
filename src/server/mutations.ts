import "server-only";
import { and, count, eq, gt, inArray, isNull, ne, or } from "drizzle-orm";
import { generateFamilyCode, normalizeFamilyCode } from "@/domain/family-code";
import { linkProblem } from "@/domain/link-check";
import { matchScore, suggestMatches } from "@/domain/matching";
import { candidateView, type VisiblePerson } from "@/domain/privacy";
import type { FamilyGraph } from "@/domain/types";
import { getDb } from "@/lib/db";
import { changeLog, parentChild, personLinks, persons, rateEvents, treeMembers, trees, unions } from "@/lib/db/schema";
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

type Db = Awaited<ReturnType<typeof getDb>>;

/** Count an event for `key` and refuse once `max` happened within `windowMs`. */
async function limit(db: Db | Tx, key: string, max: number, windowMs: number, message: string) {
  const since = new Date(Date.now() - windowMs);
  const [row] = await db
    .select({ n: count() })
    .from(rateEvents)
    .where(and(eq(rateEvents.key, key), gt(rateEvents.at, since)));
  if ((row?.n ?? 0) >= max) throw new UserFacingError(message);
}

async function hit(db: Db | Tx, key: string) {
  await db.insert(rateEvents).values({ key });
}

const HOUR = 60 * 60 * 1000;
const TOO_MANY_CODES = "Terlalu banyak percobaan kode. Demi keamanan, coba lagi 1 jam lagi.";

function isUniqueViolation(e: unknown) {
  const err = e as { code?: string; cause?: { code?: string } };
  return err?.code === "23505" || err?.cause?.code === "23505";
}

/** Run `fn` with fresh Family Codes until one is not taken (collisions are rare but possible). */
async function withFreshCode<T>(fn: (code: string) => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn(generateFamilyCode());
    } catch (e) {
      if (i >= 4 || !isUniqueViolation(e)) throw e;
    }
  }
}

/**
 * Both trees, plus every live link between them, as one graph, so a new link
 * can be checked before it exists. `skipLinkId` leaves out the link being decided.
 */
async function pairGraph(db: Db | Tx, treeA: string, treeB: string, skipLinkId?: string): Promise<FamilyGraph> {
  const ids = [treeA, treeB];
  const [ps, pcs, us, ls] = await Promise.all([
    db.select().from(persons).where(and(inArray(persons.treeId, ids), isNull(persons.deletedAt))),
    db.select().from(parentChild).where(inArray(parentChild.treeId, ids)),
    db.select().from(unions).where(inArray(unions.treeId, ids)),
    db
      .select()
      .from(personLinks)
      .where(
        and(
          inArray(personLinks.status, ["pending", "approved"]),
          or(
            and(eq(personLinks.fromTreeId, treeA), eq(personLinks.toTreeId, treeB)),
            and(eq(personLinks.fromTreeId, treeB), eq(personLinks.toTreeId, treeA)),
          ),
          skipLinkId ? ne(personLinks.id, skipLinkId) : undefined,
        ),
      ),
  ]);
  return {
    persons: new Map(ps.map((r) => [r.id, toNode(r)])),
    parentLinks: pcs.map((r) => ({ childId: r.childId, parentId: r.parentId, kind: r.kind })),
    unions: us.map((u) => ({ id: u.id, partnerA: u.partnerA, partnerB: u.partnerB, status: u.status })),
    sameAs: ls.map((l) => ({ a: l.fromPersonId, b: l.toPersonId })),
  };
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
  return withFreshCode((code) => db.transaction(async (tx) => {
    const surname = self.surname?.trim();
    const [tree] = await tx
      .insert(trees)
      .values({ name: surname ? `Keluarga ${surname}` : `Keluarga ${self.givenName.trim()}`, ownerId: userId, code })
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
  }));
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

/** Throws unless the viewer may edit this person (checked before any upload). */
export async function assertCanEditPerson(userId: string, personId: string) {
  const m = await requireEditor(userId);
  const db = await getDb();
  const [p] = await db
    .select({ id: persons.id })
    .from(persons)
    .where(and(eq(persons.id, personId), eq(persons.treeId, m.treeId), isNull(persons.deletedAt)));
  if (!p) throw new UserFacingError("Orang ini tidak ada di pohon Anda.");
}

/** Soft delete, so "Urungkan" can bring the person back with all their relations. */
export async function removePerson(userId: string, personId: string) {
  const m = await requireEditor(userId);
  if (m.selfPersonId === personId) throw new UserFacingError("Profil Anda sendiri tidak bisa dihapus.");
  const db = await getDb();
  const live = await db
    .select({ id: personLinks.id })
    .from(personLinks)
    .where(
      and(
        inArray(personLinks.status, ["pending", "approved"]),
        or(eq(personLinks.fromPersonId, personId), eq(personLinks.toPersonId, personId)),
      ),
    );
  if (live.length) {
    throw new UserFacingError("Orang ini menjadi penyambung dengan keluarga lain. Putuskan sambungannya dulu di menu Sambung, lalu hapus.");
  }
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
  const db = await getDb();
  // Guessing codes must be slow: a few wrong tries per hour, and a cap on lookups overall.
  const missKey = `code-miss:${userId}`;
  await limit(db, missKey, 8, HOUR, TOO_MANY_CODES);
  await limit(db, `code-lookup:${userId}`, 40, HOUR, TOO_MANY_CODES);
  await hit(db, `code-lookup:${userId}`);
  const code = normalizeFamilyCode(rawCode);
  if (!code) {
    await hit(db, missKey);
    throw new UserFacingError("Kode tidak valid. Periksa lagi hurufnya, contoh: FAM-7K2Q-9XD.");
  }
  const [tree] = await db.select().from(trees).where(eq(trees.code, code));
  if (!tree) {
    await hit(db, missKey);
    throw new UserFacingError("Kode tidak ditemukan. Mungkin kodenya sudah diganti oleh pemiliknya.");
  }
  if (tree.id === m.treeId) throw new UserFacingError("Ini kode keluarga Anda sendiri.");

  const [mine, theirs] = await Promise.all([
    db.select().from(persons).where(and(eq(persons.treeId, m.treeId), isNull(persons.deletedAt))),
    db.select().from(persons).where(and(eq(persons.treeId, tree.id), isNull(persons.deletedAt))),
  ]);
  const year = new Date().getFullYear();
  const theirNodes = theirs.map(toNode);
  // Before the other family approves, a code only shows people the requester
  // already knows (strong name matches) and people who have passed away.
  const matches = suggestMatches(mine.map(toNode), theirNodes, 60, 5).map((s) => ({
    mine: s.mine,
    theirs: candidateView(s.theirs, year),
    score: s.score,
    reasons: s.reasons.filter((r) => !r.startsWith("lahir di")),
  }));
  const shown = new Set(matches.map((m) => m.theirs.id));
  const theirPeople: VisiblePerson[] = theirNodes
    .filter((p) => shown.has(p.id) || candidateView(p, year).isDeceased)
    .map((p) => candidateView(p, year));
  return { treeId: tree.id, name: tree.name, count: theirs.length, matches, theirPeople };
}

/** `_claimedScore` comes from the browser and is ignored: the server scores the pair itself. */
export async function requestLink(userId: string, myPersonId: string, rawCode: string, theirPersonId: string, _claimedScore?: number | null) {
  const m = await requireEditor(userId);
  const code = normalizeFamilyCode(rawCode);
  if (!code) throw new UserFacingError("Kode tidak valid.");
  const db = await getDb();
  const [tree] = await db.select().from(trees).where(eq(trees.code, code));
  if (!tree || tree.id === m.treeId) throw new UserFacingError("Kode tidak ditemukan.");
  const [mine] = await db.select().from(persons).where(and(eq(persons.id, myPersonId), eq(persons.treeId, m.treeId), isNull(persons.deletedAt)));
  const [theirs] = await db.select().from(persons).where(and(eq(persons.id, theirPersonId), eq(persons.treeId, tree.id), isNull(persons.deletedAt)));
  if (!mine || !theirs) throw new UserFacingError("Orang yang dipilih tidak ditemukan.");

  // No flooding another family with requests.
  await limit(db, `link-request:${m.treeId}`, 10, 24 * HOUR, "Sudah terlalu banyak permintaan hari ini. Coba lagi besok.");
  const [pending] = await db
    .select({ n: count() })
    .from(personLinks)
    .where(and(eq(personLinks.fromTreeId, m.treeId), eq(personLinks.toTreeId, tree.id), eq(personLinks.status, "pending")));
  if ((pending?.n ?? 0) >= 3) {
    throw new UserFacingError("Masih ada permintaan yang belum dijawab keluarga ini. Tunggu mereka menjawab dulu.");
  }

  const problem = linkProblem(await pairGraph(db, m.treeId, tree.id), myPersonId, theirPersonId);
  if (problem) throw new UserFacingError(problem);
  const score = matchScore(toNode(mine), toNode(theirs)).score;

  try {
    await db.transaction(async (tx) => {
      const [link] = await tx
        .insert(personLinks)
        .values({ fromTreeId: m.treeId, fromPersonId: myPersonId, toTreeId: tree.id, toPersonId: theirPersonId, score, requestedBy: userId })
        .returning();
      await hit(tx, `link-request:${m.treeId}`);
      await log(tx, m.treeId, userId, "request", "person_link", link?.id ?? "", null, { toTreeId: tree.id, theirPersonId, score });
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new UserFacingError("Orang ini sudah punya permintaan sambung ke keluarga tersebut.");
    throw e;
  }
}

/** Only an owner or editor of the receiving tree can approve or reject. */
export async function decideLink(userId: string, linkId: string, approve: boolean) {
  const m = await requireEditor(userId);
  const db = await getDb();
  await db.transaction(async (tx) => {
    if (approve) {
      // Trees may have changed since the request: check the link again before it takes effect.
      const [l] = await tx
        .select()
        .from(personLinks)
        .where(and(eq(personLinks.id, linkId), eq(personLinks.toTreeId, m.treeId), eq(personLinks.status, "pending")));
      if (!l) throw new UserFacingError("Permintaan ini sudah tidak berlaku.");
      const problem = linkProblem(await pairGraph(tx, l.fromTreeId, l.toTreeId, l.id), l.fromPersonId, l.toPersonId);
      if (problem) throw new UserFacingError(`Belum bisa disetujui. ${problem}`);
    }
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
  return withFreshCode(async (code) => {
    await db.transaction(async (tx) => {
      await tx.update(trees).set({ code, updatedAt: new Date() }).where(eq(trees.id, m.treeId));
      await log(tx, m.treeId, userId, "rotate", "tree", m.treeId, null, null);
    });
    return code;
  });
}
