"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireViewer } from "@/lib/auth/session";
import * as M from "@/server/mutations";
import { deletePhotos, storePhoto } from "@/server/photo-store";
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

export async function addRelativeAction(anchorId: unknown, rel: unknown, input: unknown, otherParentId?: unknown) {
  return run((u) =>
    M.addRelative(u, uuid.parse(anchorId), relation.parse(rel), personInput.parse(input), uuid.nullable().optional().parse(otherParentId)),
  );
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

/** Real JPEG or WebP bytes, whatever the data URL claims. */
function imageType(bytes: Buffer): "jpeg" | "webp" | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

export async function setPhotoAction(id: unknown, dataUrl: unknown) {
  return run(async (u) => {
    const personId = uuid.parse(id);
    const url = photo.parse(dataUrl);
    // Permission first: nobody can make us store files for people outside their tree.
    await M.assertCanEditPerson(u, personId);
    const bytes = Buffer.from(url.split(",")[1] ?? "", "base64");
    const type = imageType(bytes);
    if (!type) throw new M.UserFacingError("File ini bukan foto JPEG atau WebP.");
    const stored = await storePhoto(personId, bytes, type);
    let previous: string | null;
    try {
      previous = await M.setPhoto(u, personId, stored);
    } catch (e) {
      await deletePhotos([stored]);
      throw e;
    }
    // The old file goes as soon as the new one is saved, so its address stops working.
    await deletePhotos([previous]);
  });
}

export async function lookupCodeAction(code: unknown) {
  return run((u) => M.lookupFamilyCode(u, z.string().max(40).parse(code)));
}

export async function requestLinkAction(myPersonId: unknown, code: unknown, theirPersonId: unknown) {
  return run((u) => M.requestLink(u, uuid.parse(myPersonId), z.string().max(40).parse(code), uuid.parse(theirPersonId)));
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
