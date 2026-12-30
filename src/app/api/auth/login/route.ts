import { NextResponse } from "next/server";
import { findDemoUserByEmail } from "@/lib/auth/demoUsers";
import { verifyPassword } from "@/lib/auth/password";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";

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
      isDemo: false,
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
        isDemo: false,
      },
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 86400,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
