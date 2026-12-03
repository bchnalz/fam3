import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_USERS } from "@/lib/db/seed";
import { DEMO_COOKIE, demoAuthEnabled, neonAuthEnabled } from "./config";

export interface Viewer {
  id: string;
  name: string;
  email: string;
}

/** The signed-in user, or null. Reads cookies, so callers render behind <Suspense>. */
export async function getViewer(): Promise<Viewer | null> {
  if (neonAuthEnabled) {
    const { neonAuth } = await import("./neon");
    const { data: session } = await neonAuth().getSession();
    const user = session?.user;
    return user ? { id: user.id, name: user.name ?? user.email, email: user.email } : null;
  }
  if (demoAuthEnabled) {
    const id = (await cookies()).get(DEMO_COOKIE)?.value;
    return Object.values(DEMO_USERS).find((u) => u.id === id) ?? null;
  }
  return null;
}

/** For pages, actions and route handlers: the viewer, or a redirect to sign-in. */
export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (!v) redirect("/masuk");
  return v;
}
