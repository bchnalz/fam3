import { generateFamilyCode } from "@/domain/family-code";
import { sampleParentLinks, samplePersons, sampleUnions, TREE_A, TREE_B } from "@/domain/sample-family";
import type { Db } from "./index";
import { parentChild, persons, treeMembers, trees, unions } from "./schema";

/** Demo users available only when Neon Auth is not configured (local development). */
export const DEMO_USERS = {
  andi: { id: "demo-andi", name: "Andi Pratama", email: "andi@contoh.test" },
  sari: { id: "demo-sari", name: "Sari Wulandari", email: "sari@contoh.test" },
  /** A brand-new user with no tree yet, to try the first-run flow. */
  rudi: { id: "demo-rudi", name: "Rudi Hartono", email: "rudi@contoh.test" },
} as const;

/** Stable UUIDs for the sample ids, so links in the demo survive restarts. */
function uuidFor(sampleId: string): string {
  let h = 0;
  for (const ch of sampleId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const hex = h.toString(16).padStart(8, "0");
  const tail = [...sampleId].map((c) => c.charCodeAt(0).toString(16)).join("").padEnd(12, "0").slice(0, 12);
  return `${hex}-0000-4000-8000-${tail}`;
}

const fixedCode = (seed: number) => generateFamilyCode((n) => Uint8Array.from({ length: n }, (_, i) => (seed * (i + 7) * 13) % 256));

/** Seed the two sample families into an empty database. */
export async function seedDemo(db: Db) {
  const existing = await db.select({ id: trees.id }).from(trees).limit(1);
  if (existing.length) return;

  await db.insert(trees).values([
    { id: TREE_A, name: "Keluarga Pratama", ownerId: DEMO_USERS.andi.id, code: fixedCode(3) },
    { id: TREE_B, name: "Keluarga Wulandari", ownerId: DEMO_USERS.sari.id, code: fixedCode(5) },
  ]);

  const all = samplePersons();
  await db.insert(persons).values(
    all.map((p) => ({
      id: uuidFor(p.id),
      treeId: p.treeId,
      title: p.title ?? null,
      givenName: p.givenName,
      surname: p.surname ?? null,
      sex: p.sex,
      birthYear: p.birthYear ?? null,
      birthPlace: p.birthPlace ?? null,
      isDeceased: p.isDeceased,
      deathYear: p.deathYear ?? null,
      burialPlace: p.burialPlace ?? null,
      domicile: p.domicile ?? null,
      createdBy: p.treeId === TREE_A ? DEMO_USERS.andi.id : DEMO_USERS.sari.id,
    })),
  );
  const treeOf = new Map(all.map((p) => [p.id, p.treeId]));
  await db.insert(parentChild).values(
    sampleParentLinks().map((l) => ({ treeId: treeOf.get(l.childId) as string, childId: uuidFor(l.childId), parentId: uuidFor(l.parentId), kind: l.kind })),
  );
  await db.insert(unions).values(
    sampleUnions().map((u) => ({ treeId: treeOf.get(u.partnerA) as string, partnerA: uuidFor(u.partnerA), partnerB: uuidFor(u.partnerB), status: u.status })),
  );
  await db.insert(treeMembers).values([
    { treeId: TREE_A, userId: DEMO_USERS.andi.id, role: "owner", selfPersonId: uuidFor("andi") },
    { treeId: TREE_B, userId: DEMO_USERS.sari.id, role: "owner", selfPersonId: uuidFor("b-sari") },
  ]);
}
