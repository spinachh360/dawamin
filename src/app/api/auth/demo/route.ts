import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";
import { getOrCreateDemoWorkspace } from "@/lib/server/demoStore";
import { consumeQuota, getClientIp } from "@/lib/server/rateLimit";
import { STAFF_PUNCH_COOKIE } from "@/lib/server/staffPunchToken";

function isDemoEnabled(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.DAWAMIN_DEMO_LOGIN === "enabled";
}

export async function GET() {
  return NextResponse.json({ enabled: isDemoEnabled() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  try {
    if (!isDemoEnabled()) {
      return NextResponse.json({ ok: false, error: "Demo preview is disabled" }, { status: 403 });
    }

    const ip = getClientIp(req);
    const quota = consumeQuota(`demo:create:${ip}`, 10, 15 * 60_000);
    if (!quota.allowed) {
      return NextResponse.json(
        { ok: false, error: `Too many demo sessions created. Try again in ${quota.retryAfterSeconds}s.` },
        { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
      );
    }

    const demoOrgId = `demo_${crypto.randomUUID()}`;
    await getOrCreateDemoWorkspace(demoOrgId, "My Company");

    const token = await createSessionToken({
      userId: "adm_1",
      organizationId: demoOrgId,
      email: "demo@dawamin.app",
      fullName: "Admin 1 (Owner)",
      companyName: "My Company",
      role: "owner",
      isDemo: true,
      mustChangePin: false,
    });

    const res = NextResponse.json({ ok: true, organizationId: demoOrgId });
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 7200,
    });
    res.cookies.set(STAFF_PUNCH_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    logRouteError("/api/auth/demo", err);
    return NextResponse.json({ ok: false, error: "Could not start demo", errorCode: "DEMO_FAILED" }, { status: 500 });
  }
}
