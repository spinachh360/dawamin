import { PaymentAdapter } from "./PaymentAdapter";
import type { IPaymentAdapter } from "./types";

let paymentInstance: IPaymentAdapter | null = null;

export function getPaymentAdapter(): IPaymentAdapter {
  if (!paymentInstance) {
    paymentInstance = new PaymentAdapter();
  }
  return paymentInstance;
}
