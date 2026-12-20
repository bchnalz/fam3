/** Neon Auth is used when configured; otherwise local development falls back to demo accounts. */
export const neonAuthEnabled = Boolean(process.env.NEON_AUTH_BASE_URL);

export const demoAuthEnabled =
  !neonAuthEnabled && (process.env.NODE_ENV !== "production" || process.env.FAM3_DEMO_AUTH === "1");

export const DEMO_COOKIE = "fam3_demo_user";
