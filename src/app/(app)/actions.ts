"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireViewer } from "@/lib/auth/session";
import * as M from "@/server/mutations";
import { personInput, relation, uuid } from "@/server/validation";

/**
 * Server actions called from the UI. Each one re-checks the session, validates
 * input with Zod and returns a result the UI can show; errors meant for people
 * are in Indonesian, anything else becomes a generic message.
 */
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string; field?: string };

async function run<T>(fn: (userId: string) => Promise<T>): Promise<ActionResult<T>> {
  const viewer = await requireViewer();
  try {
    const data = await fn(viewer.id);
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof z.ZodError) {
      const issue = e.issues[0];
      return { ok: false, error: issue?.message ?? "Isian belum lengkap.", field: issue?.path.join(".") };
    }
    if (e instanceof M.UserFacingError) return { ok: false, error: e.message };
    console.error(e);
    return { ok: false, error: "Maaf, ada gangguan. Coba lagi sebentar lagi." };
  }
}

export async function startTreeAction(input: unknown) {
  return run((u) => M.createTreeWithSelf(u, personInput.parse(input)));
}

export async function addRelativeAction(anchorId: unknown, rel: unknown, input: unknown) {
  return run((u) => M.addRelative(u, uuid.parse(anchorId), relation.parse(rel), personInput.parse(input)));
}

export async function updatePersonAction(id: unknown, input: unknown) {
  return run((u) => M.updatePerson(u, uuid.parse(id), personInput.parse(input)));
}

export async function removePersonAction(id: unknown) {
  return run((u) => M.removePerson(u, uuid.parse(id)));
}

export async function restorePersonAction(id: unknown) {
  return run((u) => M.restorePerson(u, uuid.parse(id)));
}

const photo = z
  .string()
  .regex(/^data:image\/(jpeg|webp);base64,/, "Format foto tidak didukung.")
  .max(400_000, "Foto terlalu besar.");

export async function setPhotoAction(id: unknown, dataUrl: unknown) {
  return run(async (u) => {
    const personId = uuid.parse(id);
    const url = photo.parse(dataUrl);
    let stored = url;
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const { put } = await import("@vercel/blob");
      const bytes = Buffer.from(url.split(",")[1] ?? "", "base64");
      const blob = await put(`photos/${personId}.webp`, bytes, { access: "public", contentType: "image/webp", addRandomSuffix: true });
      stored = blob.url;
    }
    await M.setPhoto(u, personId, stored);
  });
}

export async function lookupCodeAction(code: unknown) {
  return run((u) => M.lookupFamilyCode(u, z.string().max(40).parse(code)));
}

export async function requestLinkAction(myPersonId: unknown, code: unknown, theirPersonId: unknown, score: unknown) {
  return run((u) =>
    M.requestLink(u, uuid.parse(myPersonId), z.string().max(40).parse(code), uuid.parse(theirPersonId), z.number().int().min(0).max(100).nullable().parse(score)),
  );
}

export async function decideLinkAction(linkId: unknown, approve: unknown) {
  return run((u) => M.decideLink(u, uuid.parse(linkId), z.boolean().parse(approve)));
}

export async function revokeLinkAction(linkId: unknown) {
  return run((u) => M.revokeLink(u, uuid.parse(linkId)));
}

export async function rotateCodeAction() {
  return run((u) => M.rotateFamilyCode(u));
}
