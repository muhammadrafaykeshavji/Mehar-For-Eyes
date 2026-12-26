import { type NextRequest, NextResponse } from "next/server";

const apiOrigin = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:8080"
).replace(/\/$/, "");

function extractTokenFromSetCookie(setCookieHeader: string | null): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(/customer_session=([^;,\s]+)/);
  return match?.[1] ? match[1] : null;
}

const isDev = process.env.NODE_ENV !== "production";

function getAllowedOrigins(request: NextRequest): string[] {
  const candidates = [
    request.nextUrl.origin,
    process.env.NEXT_PUBLIC_SITE_URL ?? "",
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "",
  ];
  return candidates
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

async function handleCustomerProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  const subPath = path.join("/");
  const targetUrl = `${apiOrigin}/api/customer/${subPath}${request.nextUrl.search}`;

  const method = request.method.toUpperCase();
  const isMutating = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";

  if (isMutating) {
    const reqOrigin = (request.headers.get("origin") ?? "")
      .trim()
      .replace(/\/$/, "");
    const allowedOrigins = getAllowedOrigins(request);
    if (!reqOrigin || !allowedOrigins.includes(reqOrigin)) {
      return NextResponse.json({ error: "forbidden origin" }, { status: 403 });
    }
  }

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) {
    headers.set("content-type", contentType);
  }
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    headers.set("x-forwarded-for", forwardedFor);
  }

  const canonicalOrigin = (
    process.env.API_ALLOW_ORIGIN ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    request.nextUrl.origin
  ).replace(/\/$/, "");
  headers.set("origin", canonicalOrigin);

  const cookieSingle = request.cookies.get("customer_session")?.value;
  const headerToken = isDev
    ? request.headers.get("x-customer-session")?.trim()
    : undefined;
  const activeToken = cookieSingle || headerToken;

  if (activeToken) {
    headers.set("cookie", `customer_session=${activeToken}`);
  } else {
    const rawCookie = request.headers.get("cookie");
    if (rawCookie) {
      headers.set("cookie", rawCookie);
    }
  }

  const hasBody = method !== "GET" && method !== "HEAD";
  const bodyBuffer = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const upstreamRes = await fetch(targetUrl, {
      method,
      headers,
      body: bodyBuffer,
      cache: "no-store",
    });

    const upstreamType =
      upstreamRes.headers.get("content-type") ?? "application/json";
    const setCookie = upstreamRes.headers.get("set-cookie");

    if (
      upstreamType.startsWith("image/") ||
      upstreamType.startsWith("application/octet-stream")
    ) {
      const buf = await upstreamRes.arrayBuffer();
      const binRes = new NextResponse(buf, {
        status: upstreamRes.status,
        headers: {
          "content-type": upstreamType,
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        },
      });
      if (setCookie) {
        binRes.headers.set("set-cookie", setCookie);
      }
      return binRes;
    }

    const responseText = await upstreamRes.text();

    // In dev only, also return the session token in JSON so IDE webview iframes work
    if (isDev && (subPath === "login" || subPath === "signup") && upstreamRes.ok) {
      const token = extractTokenFromSetCookie(setCookie);
      let parsed: Record<string, unknown> = {};
      try {
        parsed = JSON.parse(responseText) as Record<string, unknown>;
      } catch {
        parsed = {};
      }
      const res = NextResponse.json(
        { ...parsed, token: token ?? "" },
        { status: upstreamRes.status },
      );
      if (setCookie) {
        res.headers.set("set-cookie", setCookie);
      }
      return res;
    }

    const res = new NextResponse(responseText, {
      status: upstreamRes.status,
      headers: {
        "content-type":
          upstreamRes.headers.get("content-type") ?? "application/json",
      },
    });
    if (setCookie) {
      res.headers.set("set-cookie", setCookie);
    }
    return res;
  } catch {
    return NextResponse.json(
      { error: "Backend server is unreachable on port 8080." },
      { status: 502 },
    );
  }
}

export const GET = handleCustomerProxy;
export const POST = handleCustomerProxy;
export const PUT = handleCustomerProxy;
export const PATCH = handleCustomerProxy;
export const DELETE = handleCustomerProxy;
