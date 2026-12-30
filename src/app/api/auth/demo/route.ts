import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";

export async function POST() {
  const token = await createSessionToken({
    userId: "adm_1",
    organizationId: "org_demo_1",
    email: "demo@dawamin.app",
    fullName: "Admin 1 (Owner)",
    companyName: "My Company",
    role: "owner",
    isDemo: true,
  });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 86400,
  });
  return res;
}
