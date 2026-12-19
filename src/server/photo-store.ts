import "server-only";

/**
 * Where photo files live. With BLOB_READ_WRITE_TOKEN they go to a *private*
 * Vercel Blob store: the stored URL cannot be opened by a browser, only by
 * this server, which hands the bytes out through /api/photo after checking
 * access. Without Blob (local development) the small image is kept in the
 * database as a data URL. Either way the browser never sees the stored value.
 */

export type PhotoType = "jpeg" | "webp";

const blobEnabled = () => !!process.env.BLOB_READ_WRITE_TOKEN;

/** Photos uploaded before blobs were private. Still served through the route, then replaced on the next upload. */
function isLegacyPublicBlob(ref: string) {
  try {
    return new URL(ref).hostname.includes(".public.blob.");
  } catch {
    return false;
  }
}

export async function storePhoto(personId: string, bytes: Buffer, type: PhotoType): Promise<string> {
  if (!blobEnabled()) return `data:image/${type};base64,${bytes.toString("base64")}`;
  const { put } = await import("@vercel/blob");
  const ext = type === "jpeg" ? "jpg" : "webp";
  const blob = await put(`photos/${personId}.${ext}`, bytes, { access: "private", contentType: `image/${type}`, addRandomSuffix: true });
  return blob.url;
}

export async function readPhoto(ref: string): Promise<{ body: BodyInit; contentType: string } | null> {
  if (ref.startsWith("data:")) {
    const match = /^data:(image\/(?:jpeg|webp));base64,(.*)$/.exec(ref);
    if (!match) return null;
    return { body: new Uint8Array(Buffer.from(match[2] ?? "", "base64")), contentType: match[1] as string };
  }
  if (!blobEnabled()) return null;
  const { get } = await import("@vercel/blob");
  const res = await get(ref, { access: isLegacyPublicBlob(ref) ? "public" : "private" });
  if (res?.statusCode !== 200) return null;
  return { body: res.stream, contentType: res.blob.contentType };
}

/** Best effort: a file that is already gone is fine. */
export async function deletePhotos(refs: (string | null | undefined)[]): Promise<void> {
  const files = refs.filter((r): r is string => !!r && !r.startsWith("data:"));
  if (!files.length || !blobEnabled()) return;
  try {
    const { del } = await import("@vercel/blob");
    await del(files);
  } catch (e) {
    console.error("photo delete failed", e);
  }
}
