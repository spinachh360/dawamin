import { LocalDemoRepository } from "./LocalDemoRepository";
import { PaymentAdapter } from "./PaymentAdapter";
import type { IPaymentAdapter, IRepository } from "./types";

let repoInstance: IRepository | null = null;
let paymentInstance: IPaymentAdapter | null = null;

export function getRepository(): IRepository {
  if (!repoInstance) {
    repoInstance = new LocalDemoRepository();
  }
  return repoInstance;
}

export function getPaymentAdapter(): IPaymentAdapter {
  if (!paymentInstance) {
    paymentInstance = new PaymentAdapter();
  }
  return paymentInstance;
}
