import { NextResponse } from "next/server";
import { validatePasswordStrength } from "@/core/guards";
import { findDemoUserByEmail, registerDemoUser } from "@/lib/auth/demoUsers";
import { hashPassword } from "@/lib/auth/password";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getSupabaseConfig } from "@/lib/server/supabaseClient";
import { dbCreateTenantAndOwner, dbFindUserByEmail } from "@/lib/server/supabaseStore";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      fullName?: string;
      email?: string;
      password?: string;
      companyName?: string;
    };

    const fullName = body.fullName?.trim() ?? "";
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";
    const companyName = body.companyName?.trim() || "My Company";

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!fullName || !emailRegex.test(email)) {
      return NextResponse.json({ error: "Valid name and work email are required" }, { status: 400 });
    }

    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      return NextResponse.json({ error: strength.reason }, { status: 400 });
    }

    const passwordHash = hashPassword(password);
    let userId: string;
    let orgId: string;

    if (getSupabaseConfig()) {
      const existing = await dbFindUserByEmail(email);
      if (existing) {
        return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
      }
      const created = await dbCreateTenantAndOwner({ fullName, email, passwordHash, companyName });
      userId = created.userId;
      orgId = created.organizationId;
    } else {
      if (findDemoUserByEmail(email)) {
        return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
      }
      orgId = `org_${crypto.randomUUID()}`;
      userId = `usr_${crypto.randomUUID()}`;
      registerDemoUser({
        userId,
        organizationId: orgId,
        email,
        fullName,
        companyName,
        role: "owner",
        passwordHash,
      });
    }

    const token = await createSessionToken({
      userId,
      organizationId: orgId,
      email,
      fullName,
      companyName,
      role: "owner",
      isDemo: false,
    });

    const res = NextResponse.json({
      ok: true,
      session: { userId, organizationId: orgId, email, fullName, companyName, role: "owner", isDemo: false },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 7 * 86400,
    });
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Invalid request";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
