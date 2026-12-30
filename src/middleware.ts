import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./lib/auth/session";
import { canAccessAdminConsole } from "./core/guards";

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

  if (pathname.startsWith("/app")) {
    if (!session) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return withNoStore(NextResponse.redirect(loginUrl));
    }
    // Staff sessions never reach the admin console (defense in depth;
    // admin page + APIs also role-check server-side).
    if (pathname.startsWith("/app/admin") && !canAccessAdminConsole(session.role)) {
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
  matcher: ["/app/:path*", "/login", "/signup", "/forgot-password"],
};
