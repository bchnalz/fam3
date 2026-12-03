import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";

let instance: ReturnType<typeof createNeonAuth> | null = null;

/** Lazily created so builds without Neon Auth env vars still succeed. */
export function neonAuth() {
  instance ??= createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL as string,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET as string },
  });
  return instance;
}
