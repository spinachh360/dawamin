import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { findDemoUserByEmail } from "@/lib/auth/demoUsers";
import { verifyPassword } from "@/lib/auth/password";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { verifyPinWithMigration } from "@/lib/server/pinKdf";
import { checkRateLimit, clearRateLimit, getClientIp, recordRateLimitFailure } from "@/lib/server/rateLimit";
import { STAFF_PUNCH_COOKIE } from "@/lib/server/staffPunchToken";
import { getSupabaseConfig } from "@/lib/server/supabaseClient";
import { dbFindUserByEmail } from "@/lib/server/supabaseStore";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = body.email?.trim().toLowerCase() ?? "";
    const password = body.password ?? "";

    const ip = getClientIp(req);
    const rateKeys = [`login:ip:${ip}`, ...(email ? [`login:email:${email}`] : [])];
    const limit = checkRateLimit(rateKeys);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Try again in ${limit.retryAfterSeconds}s.`, retryAfterSeconds: limit.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    let sessionData: {
      userId: string;
      organizationId: string;
      email: string;
      fullName: string;
      companyName: string;
      role: "super_admin" | "owner" | "hr_manager" | "employee";
      mustChangePin?: boolean;
    } | null = null;

    if (getSupabaseConfig()) {
      let dbUser: Awaited<ReturnType<typeof dbFindUserByEmail>> = null;
      try {
        dbUser = await dbFindUserByEmail(email);
      } catch (err) {
        if (err instanceof Error && err.message === "MULTIPLE_ACCOUNTS_FOR_EMAIL") {
          return NextResponse.json(
            { error: "Multiple workspaces found for this email. Contact support to resolve duplicate accounts." },
            { status: 409 }
          );
        }
        throw err;
      }

      if (!dbUser || !dbUser.password_hash || !verifyPassword(password, dbUser.password_hash)) {
        const fail = recordRateLimitFailure(rateKeys);
        if (fail.locked) {
          return NextResponse.json(
            { error: `Too many failed attempts. Locked for ${fail.retryAfterSeconds}s.`, retryAfterSeconds: fail.retryAfterSeconds },
            { status: 429, headers: { "Retry-After": String(fail.retryAfterSeconds) } }
          );
        }
        return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
      }

      let mustChangePin = Boolean(dbUser.must_change_pin);
      if (!mustChangePin && (dbUser.role === "owner" || dbUser.role === "hr_manager")) {
        if (!dbUser.pin_hash) {
          mustChangePin = true;
        } else {
          const isDefaultPin = await verifyPinWithMigration("100100", {
            id: dbUser.id,
            pinHash: dbUser.pin_hash,
          });
          if (isDefaultPin.valid) mustChangePin = true;
        }
      }

      sessionData = {
        userId: dbUser.id,
        organizationId: dbUser.organization_id,
        email: dbUser.email,
        fullName: dbUser.full_name_en,
        companyName: dbUser.company_name ?? "My Company",
        role: dbUser.role,
        mustChangePin,
      };
    } else {
      const user = findDemoUserByEmail(email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        const fail = recordRateLimitFailure(rateKeys);
        if (fail.locked) {
          return NextResponse.json(
            { error: `Too many failed attempts. Locked for ${fail.retryAfterSeconds}s.`, retryAfterSeconds: fail.retryAfterSeconds },
            { status: 429, headers: { "Retry-After": String(fail.retryAfterSeconds) } }
          );
        }
        return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
      }
      sessionData = {
        userId: user.userId,
        organizationId: user.organizationId,
        email: user.email,
        fullName: user.fullName,
        companyName: user.companyName,
        role: user.role,
        mustChangePin: false,
      };
    }

    clearRateLimit(rateKeys);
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
    res.cookies.set(STAFF_PUNCH_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    logRouteError("/api/auth/login", err, organizationId);
    return NextResponse.json({ error: "Invalid request", errorCode: "INTERNAL_ERROR" }, { status: 400 });
  }
}
