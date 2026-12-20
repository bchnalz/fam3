import { beforeAll, describe, expect, it } from "vitest";
import { TREE_B } from "@/domain/sample-family";
import { getDb } from "@/lib/db";
import { treeMembers } from "@/lib/db/schema";
import { DEMO_USERS } from "@/lib/db/seed";
import { loadFamilyView } from "../family";
import { addRelative, decideLink, lookupFamilyCode, removePerson, requestLink, restorePerson, revokeLink, UserFacingError } from "../mutations";

/**
 * End-to-end rules of the data layer against a real (embedded) Postgres with
 * the same migrations as production.
 */
const andi = DEMO_USERS.andi.id;
const sari = DEMO_USERS.sari.id;

let sariCode = "";
beforeAll(async () => {
  const sariView = await loadFamilyView(sari);
  sariCode = sariView?.tree.code ?? "";
});

const find = (v: Awaited<ReturnType<typeof loadFamilyView>>, name: string) => v?.persons.find((p) => p.givenName === name);

describe("linking two families with a Family Code", () => {
  it("does not show another family before a link exists", async () => {
    const v = await loadFamilyView(andi);
    expect(find(v, "Joko")).toBeUndefined();
  });

  it("suggests Sari as the shared person and never leaks private details", async () => {
    const r = await lookupFamilyCode(andi, sariCode.toLowerCase());
    expect(r.name).toBe("Keluarga Wulandari");
    expect(r.matches[0]?.mine.givenName).toBe("Sari");
    expect(r.matches[0]?.theirs.domicile).toBeUndefined();
    for (const p of r.theirPeople) expect(p.domicile).toBeUndefined();
  });

  it("only connects after the other family approves", async () => {
    const r = await lookupFamilyCode(andi, sariCode);
    const m = r.matches[0];
    if (!m) throw new Error("no match");
    await requestLink(andi, m.mine.id, sariCode, m.theirs.id, m.score);

    expect(find(await loadFamilyView(andi), "Joko")).toBeUndefined();
    const sariView = await loadFamilyView(sari);
    expect(sariView?.incoming).toHaveLength(1);

    // Andi cannot approve his own request.
    await expect(decideLink(andi, sariView?.incoming[0]?.id ?? "", true)).rejects.toBeInstanceOf(UserFacingError);
    // An editor of Sari's tree cannot decide either: only the owner opens the family to another one.
    const db = await getDb();
    await db.insert(treeMembers).values({ treeId: TREE_B, userId: "editor-of-b", role: "editor" });
    await expect(decideLink("editor-of-b", sariView?.incoming[0]?.id ?? "", true)).rejects.toThrow(/pemilik/);
    await expect(decideLink("editor-of-b", sariView?.incoming[0]?.id ?? "", false)).rejects.toThrow(/pemilik/);
    await decideLink(sari, sariView?.incoming[0]?.id ?? "", true);

    const after = await loadFamilyView(andi);
    const joko = find(after, "Joko");
    expect(joko).toBeDefined();
    expect(joko?.domicile).toBeUndefined(); // living, linked family: no address
    expect(after?.sameAs).toHaveLength(1);
    expect(after?.linkedTrees[0]?.name).toBe("Keluarga Wulandari");
  });

  it("disconnects when either family revokes", async () => {
    const v = await loadFamilyView(sari);
    await revokeLink(sari, v?.linkedTrees[0]?.linkId ?? "");
    expect(find(await loadFamilyView(andi), "Joko")).toBeUndefined();
  });
});

describe("editing", () => {
  it("adds a child to both parents and can undo it", async () => {
    const v = await loadFamilyView(andi);
    const me = v?.tree.selfPersonId ?? "";
    const id = await addRelative(andi, me, "child", { givenName: "Laras", sex: "P", birthYear: 2025, birthQualifier: "year", isDeceased: false });
    const after = await loadFamilyView(andi);
    expect(after?.parentLinks.filter((l) => l.childId === id)).toHaveLength(2);

    await removePerson(andi, id);
    expect(find(await loadFamilyView(andi), "Laras")).toBeUndefined();
    await restorePerson(andi, id);
    expect(find(await loadFamilyView(andi), "Laras")).toBeDefined();
  });

  it("refuses a third parent", async () => {
    const v = await loadFamilyView(andi);
    await expect(
      addRelative(andi, v?.tree.selfPersonId ?? "", "parent", { givenName: "X", sex: "L", birthQualifier: "year", isDeceased: false }),
    ).rejects.toThrow(/sudah punya ayah dan ibu/);
  });

  it("cannot edit another family's tree", async () => {
    const v = await loadFamilyView(andi);
    await expect(removePerson(sari, v?.tree.selfPersonId ?? "")).rejects.toBeInstanceOf(UserFacingError);
  });
});
