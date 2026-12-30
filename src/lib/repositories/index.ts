import { LocalDemoRepository } from "./LocalDemoRepository";
import { PaymentAdapter } from "./PaymentAdapter";
import { SupabaseRepository } from "./SupabaseRepository";
import type { IPaymentAdapter, IRepository } from "./types";

let repoInstance: IRepository | null = null;
let paymentInstance: IPaymentAdapter | null = null;

export function getRepository(): IRepository {
  if (!repoInstance) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (url && anonKey) {
      repoInstance = new SupabaseRepository(url, anonKey);
    } else {
      repoInstance = new LocalDemoRepository();
    }
  }
  return repoInstance;
}

export function getPaymentAdapter(): IPaymentAdapter {
  if (!paymentInstance) {
    paymentInstance = new PaymentAdapter();
  }
  return paymentInstance;
}
