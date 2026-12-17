import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { personLinks, persons } from "@/lib/db/schema";
import { DEMO_USERS } from "@/lib/db/seed";
import { loadFamilyView, photoForViewer } from "../family";
import { addRelative, decideLink, lookupFamilyCode, removePerson, requestLink, revokeLink, UserFacingError } from "../mutations";

/** A 1x1 JPEG header is enough: the tests only check who may read it. */
const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";

/**
 * Attacks and integrity traps found in the review. Each test describes the
 * behaviour a hostile or careless user must NOT be able to get.
 */
const andi = DEMO_USERS.andi.id;
const sari = DEMO_USERS.sari.id;
let sariCode = "";

async function idOf(givenName: string, tree: "A" | "B") {
  const db = await getDb();
  const rows = await db.select().from(persons).where(eq(persons.givenName, givenName));
  const want = tree === "A" ? (await loadFamilyView(andi))?.tree.treeId : (await loadFamilyView(sari))?.tree.treeId;
  const row = rows.find((r) => r.treeId === want);
  if (!row) throw new Error(`no ${givenName} in ${tree}`);
  return row.id;
}

beforeAll(async () => {
  sariCode = (await loadFamilyView(sari))?.tree.code ?? "";
});

describe("privacy before approval", () => {
  it("a Family Code alone does not reveal the other family's living members", async () => {
    const r = await lookupFamilyCode(andi, sariCode);
    const shown = new Set(r.theirPeople.map((p) => p.givenName));
    // Joko, Wati and Dimas are alive and do not resemble anyone in Andi's tree.
    expect(shown.has("Joko")).toBe(false);
    expect(shown.has("Dimas")).toBe(false);
    // Only people the requester already resembles (a strong match) or who have passed away.
    const matched = new Set(r.matches.map((m) => m.theirs.id));
    for (const p of r.theirPeople) expect(p.isDeceased || matched.has(p.id)).toBe(true);
  });

  it("match suggestions carry no photo or places of a living person", async () => {
    const r = await lookupFamilyCode(andi, sariCode);
    for (const m of r.matches) {
      expect(m.theirs.photoUrl).toBeUndefined();
      expect(m.theirs.birthPlace).toBeUndefined();
    }
  });
});

describe("living people stay hidden until the other family approves", () => {
  it("refuses a request aimed at a hidden living person by id", async () => {
    // Wati is alive and was never shown to Andi: knowing her id must not be enough.
    await expect(requestLink(andi, await idOf("Dewi", "A"), sariCode, await idOf("Wati", "B"), 100)).rejects.toBeInstanceOf(
      UserFacingError,
    );
    const db = await getDb();
    expect(await db.select().from(personLinks)).toHaveLength(0);
  });

  it("does not confirm a living person from a guessed full name", async () => {
    const sariA = await idOf("Sari", "A");
    const guess = await addRelative(andi, sariA, "parent", { givenName: "Joko", surname: "Susilo", sex: "L", birthQualifier: "year", isDeceased: false });
    const r = await lookupFamilyCode(andi, sariCode);
    expect(r.matches.some((m) => m.theirs.givenName === "Joko")).toBe(false);
    expect(r.theirPeople.some((p) => p.givenName === "Joko")).toBe(false);
    await expect(requestLink(andi, guess, sariCode, await idOf("Joko", "B"))).rejects.toBeInstanceOf(UserFacingError);
    await removePerson(andi, guess);
  });

  it("never shows a living candidate's birth year", async () => {
    const r = await lookupFamilyCode(andi, sariCode);
    expect(r.matches.length).toBeGreaterThan(0);
    for (const m of r.matches) if (!m.theirs.isDeceased) expect(m.theirs.birthYear).toBeUndefined();
    for (const p of r.theirPeople) if (!p.isDeceased) expect(p.birthYear).toBeUndefined();
  });

  it("a pending request shows no photo or birth year to either side", async () => {
    const db = await getDb();
    const sariB = await idOf("Sari", "B");
    const sariA = await idOf("Sari", "A");
    await db.update(persons).set({ photoUrl: PHOTO }).where(eq(persons.id, sariB));
    await db.update(persons).set({ photoUrl: PHOTO }).where(eq(persons.id, sariA));

    await requestLink(andi, sariA, sariCode, sariB, 5);
    const out = (await loadFamilyView(andi))?.outgoing[0];
    expect(out?.toPerson.givenName).toBe("Sari");
    expect(out?.toPerson.photoUrl).toBeUndefined();
    expect(out?.toPerson.birthYear).toBeUndefined();
    const inc = (await loadFamilyView(sari))?.incoming[0];
    expect(inc?.fromPerson.photoUrl).toBeUndefined();
    expect(inc?.fromPerson.birthYear).toBeUndefined();
    // Nor can the photo be fetched directly while the request waits.
    expect(await photoForViewer(andi, sariB)).toBeNull();
  });

  it("stores the server's own match score, not the one the browser sent", async () => {
    const db = await getDb();
    const [l] = await db.select().from(personLinks).where(eq(personLinks.status, "pending"));
    expect(l?.score).toBeGreaterThanOrEqual(90); // the browser claimed 5
  });

  it("refuses to say two people of different sex are the same", async () => {
    await expect(requestLink(andi, await idOf("Andi", "A"), sariCode, await idOf("Sari", "B"), null)).rejects.toBeInstanceOf(
      UserFacingError,
    );
  });
});

describe("links keep the family graph sane", () => {
  it("shares photos only after approval", async () => {
    const sariView = await loadFamilyView(sari);
    await decideLink(sari, sariView?.incoming[0]?.id ?? "", true); // Sari (A) = Sari (B)
    expect(await photoForViewer(andi, await idOf("Sari", "B"))).not.toBeNull();
  });

  it("cannot make someone their own grandparent", async () => {
    // Wati (B) is Sari's mother. A "Wati" added as Sari's granddaughter in tree A
    // matches her by name and birth year, but joining them would be a loop.
    const kirana = await idOf("Kirana", "A");
    const fake = await addRelative(andi, kirana, "child", { givenName: "Wati", surname: "Handayani", sex: "P", birthYear: 1966, birthQualifier: "year", isDeceased: false });
    await expect(requestLink(andi, fake, sariCode, await idOf("Wati", "B"), null)).rejects.toThrow(/leluhurnya sendiri/);
  });

  it("cannot merge two different people of one tree into the same person", async () => {
    const jokoA = await addRelative(andi, await idOf("Sari", "A"), "parent", { givenName: "Joko", surname: "Susilo", sex: "L", birthYear: 1963, birthQualifier: "year", isDeceased: false });
    const jokoA2 = await addRelative(andi, await idOf("Wiryo", "A"), "child", { givenName: "Joko", surname: "Susilo", sex: "L", birthYear: 1964, birthQualifier: "year", isDeceased: false });
    await requestLink(andi, jokoA, sariCode, await idOf("Joko", "B"), null);
    await expect(requestLink(andi, jokoA2, sariCode, await idOf("Joko", "B"), null)).rejects.toBeInstanceOf(UserFacingError);
  });

  it("will not delete someone the other family is linked to without disconnecting first", async () => {
    await expect(removePerson(andi, await idOf("Sari", "A"))).rejects.toBeInstanceOf(UserFacingError);
    const db = await getDb();
    const [p] = await db.select().from(persons).where(and(eq(persons.id, await idOf("Sari", "A"))));
    expect(p?.deletedAt).toBeNull();
  });

  it("stops serving another family's photos once disconnected", async () => {
    const v = await loadFamilyView(andi);
    const linkId = v?.linkedTrees.find((t) => t.name === "Keluarga Wulandari")?.linkId ?? "";
    await revokeLink(andi, linkId);
    expect(await photoForViewer(andi, await idOf("Sari", "B"))).toBeNull();
  });
});

describe("guessing Family Codes", () => {
  it("is slowed down after repeated wrong codes", async () => {
    let lastError = "";
    for (let i = 0; i < 12; i++) {
      try {
        await lookupFamilyCode(sari, `FAM-ZZZZ-ZZ${i % 10}`);
      } catch (e) {
        lastError = (e as Error).message;
      }
    }
    expect(lastError).toMatch(/Terlalu banyak/);
  });
});
