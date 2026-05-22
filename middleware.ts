import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE, expectedToken } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(AUTH_COOKIE)?.value;
  const valid = Boolean(token) && token === (await expectedToken());

  if (valid) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
  }

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.searchParams.set("from", pathname);
  return NextResponse.redirect(url);
}

// Protect the dashboard and the data/email APIs. The login page and
// /api/auth/* are intentionally excluded so users can authenticate.
export const config = {
  matcher: [
    "/dashboard/:path*",
    "/api/customers/:path*",
    "/api/slots",
    "/api/email/:path*",
    "/api/queue/:path*",
    "/api/drive/:path*",
  ],
};
