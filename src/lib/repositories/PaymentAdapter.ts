import type { BillingCycle, SubscriptionState, SubscriptionTier } from "@/core/types";
import type { CheckoutResult, IPaymentAdapter } from "./types";

export const TIER_PRICING_BHD: Record<
  SubscriptionTier,
  { monthlyPerSeat: number; yearlyPerSeat: number; defaultSeats: number }
> = {
  free: { monthlyPerSeat: 0, yearlyPerSeat: 0, defaultSeats: 3 },
  starter: { monthlyPerSeat: 3, yearlyPerSeat: 30, defaultSeats: 15 },
  growth: { monthlyPerSeat: 5, yearlyPerSeat: 50, defaultSeats: 50 },
  enterprise: { monthlyPerSeat: 0, yearlyPerSeat: 0, defaultSeats: 500 },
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
      params.billingCycle === "yearly" ? pricing.yearlyPerSeat : pricing.monthlyPerSeat;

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
      seatLimit: Math.max(params.seatCount, pricing.defaultSeats),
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
