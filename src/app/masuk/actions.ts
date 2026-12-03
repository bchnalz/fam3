"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_COOKIE, demoAuthEnabled } from "@/lib/auth/config";
import { DEMO_USERS } from "@/lib/db/seed";

/** Local development only: sign in as one of the sample family members. */
export async function demoSignIn(formData: FormData) {
  if (!demoAuthEnabled) throw new Error("Demo sign-in is disabled");
  const user = Object.values(DEMO_USERS).find((u) => u.id === formData.get("user"));
  if (!user) throw new Error("Unknown demo user");
  (await cookies()).set(DEMO_COOKIE, user.id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  // proxy/layout send people without a tree on to /mulai.
  redirect("/pohon");
}

export async function demoSignOut() {
  (await cookies()).delete(DEMO_COOKIE);
  redirect("/");
}
