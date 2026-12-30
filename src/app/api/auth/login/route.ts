import { NextResponse } from "next/server";
import { findDemoUserByEmail } from "@/lib/auth/demoUsers";
import { verifyPassword } from "@/lib/auth/password";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";

const attempts = new Map<string, { count: number; resetAt: number }>();
function rateLimited(key: string): boolean {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now > entry.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + 15 * 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 10;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";

    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (rateLimited(`${ip}:${email}`)) {
      return NextResponse.json({ error: "Too many attempts, try again later" }, { status: 429 });
    }
    const user = findDemoUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const token = await createSessionToken({
      userId: user.userId,
      organizationId: user.organizationId,
      email: user.email,
      fullName: user.fullName,
      companyName: user.companyName,
      role: user.role,
      isDemo: user.organizationId === "org_demo_1",
    });

    const res = NextResponse.json({
      ok: true,
      session: {
        userId: user.userId,
        organizationId: user.organizationId,
        email: user.email,
        fullName: user.fullName,
        companyName: user.companyName,
        role: user.role,
        isDemo: user.organizationId === "org_demo_1",
      },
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
