import { neonAuthEnabled } from "@/lib/auth/config";

/** Same-origin proxy to Neon Auth (sign-in, OTP, OAuth callbacks). */
type Handler = (req: Request, ctx: { params: Promise<{ path: string[] }> }) => Promise<Response>;

async function handle(method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH"): Promise<Handler> {
  if (!neonAuthEnabled) return async () => new Response("Neon Auth is not configured", { status: 404 });
  const { neonAuth } = await import("@/lib/auth/neon");
  return neonAuth().handler()[method] as Handler;
}

export const GET: Handler = async (req, ctx) => (await handle("GET"))(req, ctx);
export const POST: Handler = async (req, ctx) => (await handle("POST"))(req, ctx);
export const PUT: Handler = async (req, ctx) => (await handle("PUT"))(req, ctx);
export const DELETE: Handler = async (req, ctx) => (await handle("DELETE"))(req, ctx);
export const PATCH: Handler = async (req, ctx) => (await handle("PATCH"))(req, ctx);
