import { NextResponse } from "next/server";
import { validatePasswordStrength } from "@/core/guards";
import { findDemoUserByEmail, registerDemoUser } from "@/lib/auth/demoUsers";
import { hashPassword } from "@/lib/auth/password";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";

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

    if (findDemoUserByEmail(email)) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    const orgId = `org_${crypto.randomUUID()}`;
    const userId = `usr_${crypto.randomUUID()}`;

    registerDemoUser({
      userId,
      organizationId: orgId,
      email,
      fullName,
      companyName,
      role: "owner",
      passwordHash: hashPassword(password),
    });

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
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 86400,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
