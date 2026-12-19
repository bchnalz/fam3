import { pruneRateEvents, takeStalePhotos } from "@/server/mutations";
import { deletePhotos } from "@/server/photo-store";

/**
 * Daily housekeeping (see vercel.json): deletes photo files of people removed
 * more than 30 days ago, and old abuse-limit counters. Vercel Cron sends
 * `Authorization: Bearer $CRON_SECRET`; without the secret set, nothing runs.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Tidak diizinkan", { status: 401 });
  }
  const photos = await takeStalePhotos(30);
  await deletePhotos(photos);
  const rateEvents = await pruneRateEvents();
  return Response.json({ photosDeleted: photos.length, rateEventsDeleted: rateEvents });
}
