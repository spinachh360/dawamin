import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./lib/auth/session";
import { canAccessAdminConsole } from "./core/guards";
// Cookie name literal: staffPunchToken imports node:crypto (not edge-safe).
const STAFF_PUNCH_COOKIE = "dawamin_staff_punch";

const AUTH_ROUTES = ["/login", "/signup", "/forgot-password"];

function withNoStore(res: NextResponse): NextResponse {
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.headers.set("Pragma", "no-cache");
  return res;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  if (pathname.startsWith("/app") || pathname.startsWith("/kiosk")) {
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return withNoStore(NextResponse.redirect(loginUrl));
    }
    // Staff sessions never reach the admin console or kiosk (defense in depth;
    // admin page + APIs also role-check server-side).
    // A verified staff PIN session (incl. demo staff) can never reach admin/kiosk,
    // even when the underlying demo session is owner. Staff logout clears it.
    const staffPinSession = Boolean(request.cookies.get(STAFF_PUNCH_COOKIE)?.value);
    if (
      (pathname.startsWith("/app/admin") || pathname.startsWith("/kiosk")) &&
      (!canAccessAdminConsole(session.role) || staffPinSession)
    ) {
      return withNoStore(NextResponse.redirect(new URL("/app/staff", request.url)));
    }
    return withNoStore(NextResponse.next());
  }

  if (AUTH_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`))) {
    if (session) {
      return withNoStore(NextResponse.redirect(new URL("/app", request.url)));
    }
    return withNoStore(NextResponse.next());
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/kiosk/:path*", "/login", "/signup", "/forgot-password"],
};
