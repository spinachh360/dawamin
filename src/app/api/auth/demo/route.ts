import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";

export async function POST() {
  if (process.env.NODE_ENV === "production" && process.env.DAWAMIN_DEMO_LOGIN !== "enabled") {
    return NextResponse.json({ ok: false, error: "Demo disabled" }, { status: 403 });
  }
  if (process.env.NODE_ENV === "production" && process.env.DAWAMIN_DEMO_LOGIN !== "enabled") {
    return NextResponse.json({ ok: false, error: "Demo disabled" }, { status: 403 });
  }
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
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 86400,
  });
  return res;
}
