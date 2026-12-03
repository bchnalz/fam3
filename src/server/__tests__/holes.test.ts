import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { personLinks, persons } from "@/lib/db/schema";
import { DEMO_USERS } from "@/lib/db/seed";
import { loadFamilyView } from "../family";
import { decideLink, lookupFamilyCode, removePerson, requestLink, revokeLink, UserFacingError } from "../mutations";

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

describe("link requests cannot be forged", () => {
  it("stores the server's own match score, not the one the browser sent", async () => {
    // Dewi and Wati share nothing but sex; the browser claims a perfect match anyway.
    await requestLink(andi, await idOf("Dewi", "A"), sariCode, await idOf("Wati", "B"), 100);
    const db = await getDb();
    const [l] = await db.select().from(personLinks).where(eq(personLinks.status, "pending"));
    expect(l?.score).toBeLessThan(60);
    await revokeLink(andi, l?.id ?? "");
  });

  it("refuses to say two people of different sex are the same", async () => {
    await expect(requestLink(andi, await idOf("Andi", "A"), sariCode, await idOf("Sari", "B"), null)).rejects.toBeInstanceOf(
      UserFacingError,
    );
  });
});

describe("links keep the family graph sane", () => {
  it("cannot merge two different people of one tree into the same person", async () => {
    await requestLink(andi, await idOf("Bambang", "A"), sariCode, await idOf("Joko", "B"), null);
    await expect(requestLink(andi, await idOf("Hadi", "A"), sariCode, await idOf("Joko", "B"), null)).rejects.toBeInstanceOf(
      UserFacingError,
    );
  });

  it("cannot make someone their own grandparent", async () => {
    const sariView = await loadFamilyView(sari);
    await decideLink(sari, sariView?.incoming[0]?.id ?? "", true); // Bambang = Joko (approved)
    // Sari (B) is Joko's daughter. Claiming Sari is Bambang's mother would be a loop.
    await expect(requestLink(andi, await idOf("Siti", "A"), sariCode, await idOf("Sari", "B"), null)).rejects.toBeInstanceOf(
      UserFacingError,
    );
  });

  it("will not delete someone the other family is linked to without disconnecting first", async () => {
    await expect(removePerson(andi, await idOf("Bambang", "A"))).rejects.toBeInstanceOf(UserFacingError);
    const db = await getDb();
    const [p] = await db.select().from(persons).where(and(eq(persons.givenName, "Bambang")));
    expect(p?.deletedAt).toBeNull();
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
