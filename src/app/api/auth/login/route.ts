import { NextResponse } from "next/server";
import { findDemoUserByEmail } from "@/lib/auth/demoUsers";
import { verifyPassword } from "@/lib/auth/password";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getSupabaseConfig } from "@/lib/server/supabaseClient";
import { dbFindUserByEmail } from "@/lib/server/supabaseStore";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";

    let sessionData: {
      userId: string;
      organizationId: string;
      email: string;
      fullName: string;
      companyName: string;
      role: "super_admin" | "owner" | "hr_manager" | "employee";
    } | null = null;

    if (getSupabaseConfig()) {
      const dbUser = await dbFindUserByEmail(email);
      if (!dbUser || !dbUser.password_hash || !verifyPassword(password, dbUser.password_hash)) {
        return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
      }
      sessionData = {
        userId: dbUser.id,
        organizationId: dbUser.organization_id,
        email: dbUser.email,
        fullName: dbUser.full_name_en,
        companyName: dbUser.company_name ?? "My Company",
        role: dbUser.role,
      };
    } else {
      const user = findDemoUserByEmail(email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
      }
      sessionData = {
        userId: user.userId,
        organizationId: user.organizationId,
        email: user.email,
        fullName: user.fullName,
        companyName: user.companyName,
        role: user.role,
      };
    }

    const token = await createSessionToken({ ...sessionData, isDemo: false });
    const res = NextResponse.json({
      ok: true,
      session: { ...sessionData, isDemo: false },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 86400,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
