import { NextResponse } from "next/server";
import type { BillingCycle, SubscriptionTier } from "@/core/types";
import { getPaymentAdapter } from "@/lib/repositories";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      organizationId: string;
      tier: SubscriptionTier;
      seatCount?: number;
      billingCycle: BillingCycle;
    };

    const adapter = getPaymentAdapter();
    const result = await adapter.createCheckoutSession({
      organizationId: body.organizationId || "org_demo_1",
      tier: body.tier,
      seatCount: body.seatCount ?? 10,
      billingCycle: body.billingCycle,
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ ok: false, error: "Checkout failed" }, { status: 400 });
  }
}
