import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { cookies } from "next/headers";
import { canAccessAdminConsole } from "@/core/guards";
import type { BillingCycle, SubscriptionTier } from "@/core/types";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { consumeQuota, getClientIp } from "@/lib/server/rateLimit";
import { getPaymentAdapter } from "@/lib/repositories";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const cookieStore = await cookies();
    const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
    organizationId = session?.organizationId;
    if (!session) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    if (!canAccessAdminConsole(session.role)) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }
    if (session.isDemo) {
      return NextResponse.json({ ok: false, error: "Create a company account to subscribe" }, { status: 403 });
    }

    const quota = consumeQuota(`checkout:org:${session.organizationId}:ip:${getClientIp(req)}`, 20, 60 * 60_000);
    if (!quota.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many checkout attempts. Try again later.", errorCode: "RATE_LIMITED", retryAfterSeconds: quota.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
      );
    }
    const body = (await req.json()) as {
      organizationId: string;
      tier: SubscriptionTier;
      seatCount?: number;
      billingCycle: BillingCycle;
    };

    if (body.organizationId && body.organizationId !== session.organizationId) {
      return NextResponse.json({ ok: false, error: "Forbidden tenant" }, { status: 403 });
    }
    const adapter = getPaymentAdapter();
    const result = await adapter.createCheckoutSession({
      organizationId: session.organizationId,
      tier: body.tier,
      seatCount: body.seatCount ?? 10,
      billingCycle: body.billingCycle,
    });

    return NextResponse.json(result);
  } catch (err) {
    logRouteError("/api/billing/checkout", err, organizationId);
    return NextResponse.json(
      { ok: false, error: "Billing is not enabled yet. Contact us to upgrade.", errorCode: "BILLING_NOT_ENABLED" },
      { status: 503 }
    );
  }
}
