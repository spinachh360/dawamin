import { NextResponse } from "next/server";
import { consumeQuota, getClientIp } from "@/lib/server/rateLimit";

export async function POST(req: Request) {
  // Rate-limited even though self-service reset is not enabled yet, so the
  // endpoint cannot be used for probing/amplification once it is wired up.
  const quota = consumeQuota(`forgot-password:ip:${getClientIp(req)}`, 10, 15 * 60_000);
  if (!quota.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Try again later.", errorCode: "RATE_LIMITED", retryAfterSeconds: quota.retryAfterSeconds },
      { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
    );
  }
  return NextResponse.json(
    {
      ok: false,
      error: "Self-service email password reset is not enabled. Please contact your company administrator or support.",
      errorCode: "PASSWORD_RESET_NOT_ENABLED",
    },
    { status: 501 }
  );
}
