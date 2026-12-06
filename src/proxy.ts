import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic auth gate: redirects visitors without a session cookie to /login.
 * The cookie signature and the user's role are verified server-side in the
 * Data Access Layer (src/lib/auth/dal.ts) on every page and server action.
 */
export function proxy(request: NextRequest) {
  const hasSession = request.cookies.has("sgp_session");
  const { pathname } = request.nextUrl;
  if (!hasSession && pathname !== "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api/health|api/cron/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)"],
};
