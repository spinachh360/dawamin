import type { BillingCycle, SubscriptionState, SubscriptionTier } from "@/core/types";
import type { CheckoutResult, IPaymentAdapter } from "./types";

export const TIER_PRICING_BHD: Record<
  SubscriptionTier,
  { monthlyFlat: number; yearlyFlat: number; defaultSeats: number }
> = {
  starter: { monthlyFlat: 10, yearlyFlat: 110, defaultSeats: 3 },
  pro: { monthlyFlat: 15, yearlyFlat: 170, defaultSeats: 9999 },
  enterprise: { monthlyFlat: 0, yearlyFlat: 0, defaultSeats: 99999 },
};

export class PaymentAdapter implements IPaymentAdapter {
  async createCheckoutSession(params: {
    organizationId: string;
    tier: SubscriptionTier;
    seatCount: number;
    billingCycle: BillingCycle;
  }): Promise<CheckoutResult> {
    const pricing = TIER_PRICING_BHD[params.tier];
    const pricePerSeat =
      params.billingCycle === "yearly" ? pricing.yearlyFlat : pricing.monthlyFlat;

    const now = Date.now();
    const durationDays = params.billingCycle === "yearly" ? 365 : 30;
    const provider = process.env.STRIPE_SECRET_KEY
      ? "stripe"
      : process.env.TAP_SECRET_KEY
        ? "tap"
        : "demo";

    const subscription: SubscriptionState = {
      organizationId: params.organizationId,
      tier: params.tier,
      seatLimit: pricing.defaultSeats,
      pricePerSeat,
      billingCycle: params.billingCycle,
      status: "active",
      trialEndsAt: new Date(now).toISOString(),
      currentPeriodEnd: new Date(now + durationDays * 86_400_000).toISOString(),
    };

    return {
      ok: true,
      provider,
      subscription,
      invoiceId: `INV-${Date.now().toString(36).toUpperCase()}`,
    };
  }
}
