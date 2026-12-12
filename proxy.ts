import { NextRequest, NextResponse } from "next/server";

const apiOrigin = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:8080"
).replace(/\/$/, "");

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/collection/")) {
    const slug = pathname.slice("/collection/".length);
    if (slug && !slug.includes("/")) {
      try {
        const res = await fetch(
          `${apiOrigin}/api/products/${encodeURIComponent(slug)}`,
          {
            method: "GET",
            next: { revalidate: 60 },
          },
        );
        if (res.status === 404) {
          return NextResponse.rewrite(new URL("/_not-found", request.url), {
            status: 404,
          });
        }
      } catch {
        // Fall through to normal route rendering if backend is unreachable.
      }
    }
    return NextResponse.next();
  }

  if (!pathname.startsWith("/admin")) {
    return NextResponse.next();
  }

  const isLoginPage = pathname === "/admin/login";
  const sessionCookie = request.cookies.get("admin_session")?.value;

  // Always require a session cookie for admin UI. Optional escape hatch for
  // IDE webview iframes that block third-party cookies (AdminShell then
  // verifies via /api/admin/me + X-Admin-Session in non-production).
  if (!sessionCookie) {
    if (
      !isLoginPage &&
      process.env.ADMIN_ALLOW_COOKIELESS_UI === "1"
    ) {
      return NextResponse.next();
    }
    if (!isLoginPage) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
    return NextResponse.next();
  }

  try {
    const res = await fetch(`${apiOrigin}/api/admin/me`, {
      method: "GET",
      headers: {
        cookie: `admin_session=${sessionCookie}`,
      },
      cache: "no-store",
    });

    if (res.ok) {
      if (isLoginPage) {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
      return NextResponse.next();
    }
  } catch {
    // Fall through if backend session probe fails.
  }

  if (isLoginPage) {
    return NextResponse.next();
  }

  const response = NextResponse.redirect(new URL("/admin/login", request.url));
  response.cookies.delete("admin_session");
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/collection/:slug"],
};
