import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { canAccessAdminConsole } from "@/core/guards";
import { SESSION_COOKIE_NAME, verifySessionToken, type SessionPayload } from "@/lib/auth/session";

export async function getRequestSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
}

export function isAdminSession(session: SessionPayload | null): session is SessionPayload {
  return Boolean(session && canAccessAdminConsole(session.role));
}

export function requirePinChanged(session: SessionPayload): NextResponse | null {
  if (!session.isDemo && session.mustChangePin) {
    return NextResponse.json(
      { ok: false, error: "PIN_CHANGE_REQUIRED", errorCode: "PIN_CHANGE_REQUIRED" },
      { status: 403 }
    );
  }
  return null;
}
