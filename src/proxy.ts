import { NextResponse, type NextRequest } from "next/server";

// An optimistic check only: no session cookie means no point rendering the app. The API still verifies
// the token on every call, and an expired one sends the browser back to /signin.

const SESSION_COOKIES = ["__Host-dd_session", "dd_session"];

export function proxy(req: NextRequest) {
  const signedIn = SESSION_COOKIES.some((c) => req.cookies.get(c)?.value);
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/app") && !signedIn) {
    const url = new URL("/signin", req.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (pathname === "/signin" && signedIn && !req.nextUrl.searchParams.has("error")) {
    return NextResponse.redirect(new URL("/app", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/signin"],
};
