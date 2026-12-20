import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { parentChild } from "@/lib/db/schema";
import { DEMO_USERS } from "@/lib/db/seed";
import { loadFamilyView } from "../family";
import { addRelative } from "../mutations";
import type { PersonInput } from "../validation";

/** A child of someone married more than once must never silently get only one parent. */
const andi = DEMO_USERS.andi.id;
const person = (givenName: string, sex: "L" | "P"): PersonInput => ({ givenName, sex, birthQualifier: "unknown", isDeceased: false });

async function parentsOf(childId: string) {
  const db = await getDb();
  return (await db.select().from(parentChild).where(eq(parentChild.childId, childId))).map((r) => r.parentId).sort();
}

describe("children of someone with more than one spouse", () => {
  let bima = "";
  let second = "";
  beforeAll(async () => {
    const view = await loadFamilyView(andi);
    bima = view?.persons.find((p) => p.givenName === "Bima")?.id ?? "";
    await addRelative(andi, bima, "spouse", person("Ayu", "P"));
    second = await addRelative(andi, bima, "spouse", person("Rani", "P"));
  });

  it("asks which spouse is the other parent instead of guessing", async () => {
    await expect(addRelative(andi, bima, "child", person("Tebak", "L"))).rejects.toThrow(/lebih dari satu pasangan/);
  });

  it("records the chosen spouse as the other parent", async () => {
    const kid = await addRelative(andi, bima, "child", person("Bayu", "L"), second);
    expect(await parentsOf(kid)).toEqual([bima, second].sort());
  });

  it("records only the anchor when the other parent is not known", async () => {
    const kid = await addRelative(andi, bima, "child", person("Sekar", "P"), null);
    expect(await parentsOf(kid)).toEqual([bima]);
  });

  it("refuses an 'other parent' who is not the anchor's spouse", async () => {
    await expect(addRelative(andi, bima, "child", person("Salah", "L"), bima)).rejects.toThrow(/bukan pasangan/);
  });
});
