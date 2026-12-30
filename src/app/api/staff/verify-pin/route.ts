import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { getRequestSession } from "@/lib/server/authContext";
import { checkRateLimit, clearRateLimit, getClientIp, recordRateLimitFailure } from "@/lib/server/rateLimit";
import { createStaffPunchToken, STAFF_PUNCH_COOKIE } from "@/lib/server/staffPunchToken";
import { verifyStaffPinForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const { userId, pin } = (await req.json()) as { userId: string; pin: string };
    if (!userId || !pin) {
      return NextResponse.json({ ok: false, error: "Missing userId or PIN" }, { status: 400 });
    }

    if (session.role === "employee" && userId !== session.userId) {
      return NextResponse.json({ ok: false, error: "Cannot verify another employee's PIN" }, { status: 403 });
    }

    const ip = getClientIp(req);
    const rateKeys = [`pin:ip:${ip}`, `pin:user:${session.organizationId}:${userId}`];
    const limit = checkRateLimit(rateKeys);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Too many failed PIN attempts. Locked for ${limit.retryAfterSeconds}s.`,
          retryAfterSeconds: limit.retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
      );
    }

    const ok = await verifyStaffPinForOrg(session.organizationId, userId, pin);
    if (!ok) {
      const fail = recordRateLimitFailure(rateKeys);
      if (fail.locked) {
        return NextResponse.json(
          {
            ok: false,
            error: `Too many failed PIN attempts. Locked for ${fail.retryAfterSeconds}s.`,
            retryAfterSeconds: fail.retryAfterSeconds,
          },
          { status: 429, headers: { "Retry-After": String(fail.retryAfterSeconds) } }
        );
      }
      return NextResponse.json({ ok: false, error: "Incorrect PIN" }, { status: 401 });
    }

    clearRateLimit(rateKeys);
    const punchToken = createStaffPunchToken(session.organizationId, userId);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(STAFF_PUNCH_COOKIE, punchToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 15 * 60,
    });
    return res;
  } catch (err) {
    logRouteError("/api/staff/verify-pin", err, organizationId);
    return NextResponse.json({ ok: false, error: "Verification failed", errorCode: "INTERNAL_ERROR" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(STAFF_PUNCH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
