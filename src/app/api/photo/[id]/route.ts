import { getViewer } from "@/lib/auth/session";
import { photoForViewer } from "@/server/family";
import { readPhoto } from "@/server/photo-store";
import { uuid } from "@/server/validation";

/**
 * Serves a person's photo after checking, on every request, that the signed-in
 * viewer may see it (own tree, an approved link, or a person who has passed
 * away). Browsers must revalidate each time, so disconnecting a family or
 * removing a person stops the photo from loading straight away.
 */
const notFound = () => new Response("Tidak ditemukan", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(req: Request, ctx: RouteContext<"/api/photo/[id]">) {
  const { id } = await ctx.params;
  const personId = uuid.safeParse(id);
  if (!personId.success) return notFound();
  const viewer = await getViewer();
  if (!viewer) return new Response("Masuk dulu", { status: 401, headers: { "Cache-Control": "no-store" } });

  const photo = await photoForViewer(viewer.id, personId.data);
  if (!photo) return notFound();

  const etag = `"${personId.data}-${photo.version}"`;
  const headers = {
    "Cache-Control": "private, no-cache",
    ETag: etag,
    Vary: "Cookie",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });

  const file = await readPhoto(photo.ref);
  if (!file) return notFound();
  return new Response(file.body, { headers: { ...headers, "Content-Type": file.contentType } });
}
