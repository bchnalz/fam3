import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import { changeLog, persons } from "@/lib/db/schema";
import { DEMO_USERS } from "@/lib/db/seed";
import { loadFamilyView, photoForViewer } from "../family";
import { addRelative, removePerson, restorePerson, setPhoto, takeStalePhotos, UserFacingError } from "../mutations";
import type { PersonInput } from "../validation";

/**
 * "Salah, urungkan, ulangi": a removed person keeps their relations stored so
 * Urungkan can bring them back, but those relations must not count anymore.
 */
const andi = DEMO_USERS.andi.id;
const sari = DEMO_USERS.sari.id;
const person = (givenName: string, sex: "L" | "P", birthYear?: number): PersonInput => ({
  givenName,
  sex,
  birthYear,
  birthQualifier: "year",
  isDeceased: false,
});

async function idOf(givenName: string) {
  const v = await loadFamilyView(andi);
  const p = v?.persons.find((x) => x.givenName === givenName && x.treeId === v.tree.treeId);
  if (!p) throw new Error(`no ${givenName}`);
  return p.id;
}

describe("mistake, undo, try again", () => {
  it("a wrong second parent removed with Urungkan does not block the right one", async () => {
    const sariA = await idOf("Sari");
    await addRelative(andi, sariA, "parent", person("Joko", "L", 1963));
    const wrong = await addRelative(andi, sariA, "parent", person("Salah", "P", 1960));
    await removePerson(andi, wrong); // Urungkan

    const right = await addRelative(andi, sariA, "parent", person("Wati", "P", 1966));
    const v = await loadFamilyView(andi);
    const parents = v?.parentLinks.filter((l) => l.childId === sariA).map((l) => l.parentId);
    expect(parents).toHaveLength(2);
    expect(parents).toContain(right);
    expect(parents).not.toContain(wrong);
    // The new parent is married to the remaining one, not to the removed one.
    expect(v?.unions.some((u) => u.partnerA === wrong || u.partnerB === wrong)).toBe(false);
  });

  it("refuses to bring back the wrong parent once the child has two others", async () => {
    const db = await getDb();
    const [wrong] = await db.select().from(persons).where(eq(persons.givenName, "Salah"));
    await expect(restorePerson(andi, wrong?.id ?? "")).rejects.toThrow(/sudah punya ayah dan ibu/);
    const [still] = await db.select().from(persons).where(eq(persons.id, wrong?.id ?? ""));
    expect(still?.deletedAt).not.toBeNull();
  });

  it("a removed spouse does not become the parent of a new child", async () => {
    const rina = await idOf("Rina");
    const wrongSpouse = await addRelative(andi, rina, "spouse", person("Keliru", "L", 1990));
    await removePerson(andi, wrongSpouse);
    const child = await addRelative(andi, rina, "child", person("Bayu", "L", 2024));
    const v = await loadFamilyView(andi);
    expect(v?.parentLinks.filter((l) => l.childId === child).map((l) => l.parentId)).toEqual([rina]);
  });

  it("restoring brings the person and their relations back", async () => {
    const rina = await idOf("Rina");
    const kid = await addRelative(andi, rina, "child", person("Laras", "P", 2025));
    await removePerson(andi, kid);
    expect((await loadFamilyView(andi))?.parentLinks.some((l) => l.childId === kid)).toBe(false);
    await restorePerson(andi, kid);
    expect((await loadFamilyView(andi))?.parentLinks.some((l) => l.childId === kid)).toBe(true);
  });

  it("reports a restore that did nothing", async () => {
    await expect(restorePerson(andi, await idOf("Rina"))).rejects.toBeInstanceOf(UserFacingError);
  });
});

describe("photos", () => {
  const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";

  it("logs photo changes without the image itself", async () => {
    const rina = await idOf("Rina");
    expect(await setPhoto(andi, rina, PHOTO)).toBeNull();
    expect(await setPhoto(andi, rina, PHOTO)).toBe(PHOTO); // previous file, for deletion
    const db = await getDb();
    const rows = await db.select().from(changeLog).where(and(eq(changeLog.entityId, rina), eq(changeLog.action, "photo")));
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toContain("base64");
  });

  it("pages never carry the stored photo, only the checked route", async () => {
    const rina = (await loadFamilyView(andi))?.persons.find((p) => p.givenName === "Rina");
    expect(rina?.photoUrl).toMatch(/^\/api\/photo\/[0-9a-f-]+\?v=/);
  });

  it("serves a photo only to people allowed to see it", async () => {
    const rina = await idOf("Rina");
    expect(await photoForViewer(andi, rina)).not.toBeNull();
    expect(await photoForViewer(sari, rina)).toBeNull(); // no link between the families
    expect(await photoForViewer("someone-else", rina)).toBeNull();
  });

  it("stops serving the photo of a removed person", async () => {
    const rina = await idOf("Rina");
    const kids = (await loadFamilyView(andi))?.parentLinks.filter((l) => l.parentId === rina) ?? [];
    expect(kids.length).toBeGreaterThan(0);
    const db = await getDb();
    await db.update(persons).set({ deletedAt: new Date() }).where(eq(persons.id, rina));
    expect(await photoForViewer(andi, rina)).toBeNull();
    await db.update(persons).set({ deletedAt: null }).where(eq(persons.id, rina));
  });

  it("hands over photo files of people removed long ago for deletion", async () => {
    const kid = await addRelative(andi, await idOf("Rina"), "child", person("Lama", "P", 2020));
    await setPhoto(andi, kid, PHOTO);
    await removePerson(andi, kid);
    expect(await takeStalePhotos(30)).toEqual([]); // still within the Urungkan window
    const db = await getDb();
    await db.update(persons).set({ deletedAt: new Date(Date.now() - 40 * 86_400_000) }).where(eq(persons.id, kid));
    expect(await takeStalePhotos(30)).toEqual([PHOTO]);
    const [row] = await db.select().from(persons).where(eq(persons.id, kid));
    expect(row?.photoUrl).toBeNull();
  });
});
