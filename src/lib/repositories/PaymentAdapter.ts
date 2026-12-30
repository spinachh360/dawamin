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
    void params;
    // Batch 1: real Stripe/Tap checkout + webhook verification is Batch 4.
    // Until then checkout is disabled — it must never grant a paid tier free.
    throw new Error("BILLING_NOT_ENABLED");
  }
}
