import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { canAccessAdminConsole } from "@/core/guards";
import type { BillingCycle, SubscriptionTier } from "@/core/types";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";
import { getPaymentAdapter } from "@/lib/repositories";

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
    if (!session) {
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
    if (!canAccessAdminConsole(session.role)) {
      return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });
    }
    if (session.isDemo) {
      return NextResponse.json({ ok: false, error: "Create a company account to subscribe" }, { status: 403 });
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
  } catch {
    return NextResponse.json(
      { ok: false, error: "Billing is not enabled yet. Contact us to upgrade." },
      { status: 503 }
    );
  }
}
