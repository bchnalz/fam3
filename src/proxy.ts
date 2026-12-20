import { type NextRequest, NextResponse } from "next/server";
import { DEMO_COOKIE, demoAuthEnabled, neonAuthEnabled } from "@/lib/auth/config";

/**
 * Optimistic redirect to /masuk for signed-out visitors of app pages.
 * This is only a convenience: every page, action and query checks the session
 * and the viewer's tree membership again on the server.
 */
const APP_ROUTES = ["/pohon", "/daftar", "/tambah", "/sambung", "/hubungan", "/mulai"];

export async function proxy(req: NextRequest) {
  const isApp = APP_ROUTES.some((r) => req.nextUrl.pathname === r || req.nextUrl.pathname.startsWith(`${r}/`));
  if (!isApp) return NextResponse.next();

  if (neonAuthEnabled) {
    const { neonAuth } = await import("@/lib/auth/neon");
    return neonAuth().middleware({ loginUrl: "/masuk" })(req);
  }
  if (demoAuthEnabled && req.cookies.get(DEMO_COOKIE)) return NextResponse.next();
  return NextResponse.redirect(new URL("/masuk", req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/).*)"],
};
