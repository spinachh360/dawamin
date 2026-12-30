import type { BillingCycle, SubscriptionState, SubscriptionTier } from "@/core/types";
import type { CheckoutResult, IPaymentAdapter } from "./types";

export const TIER_PRICING_BHD: Record<
  SubscriptionTier,
  { monthlyFlat: number; yearlyFlat: number; defaultSeats: number }
> = {
  starter: { monthlyFlat: 9.9, yearlyFlat: 108.8, defaultSeats: 10 },
  pro: { monthlyFlat: 19.9, yearlyFlat: 228.8, defaultSeats: 25 },
  enterprise: { monthlyFlat: 0, yearlyFlat: 0, defaultSeats: 99999 },
};

export class PaymentAdapter implements IPaymentAdapter {
  async createCheckoutSession(params: {
    organizationId: string;
    tier: SubscriptionTier;
    seatCount: number;
    billingCycle: BillingCycle;
  }): Promise<CheckoutResult> {
    void params;
    // Batch 1: real Stripe/Tap checkout + webhook verification is Batch 4.
    // Until then checkout is disabled — it must never grant a paid tier free.
    throw new Error("BILLING_NOT_ENABLED");
  }
}
