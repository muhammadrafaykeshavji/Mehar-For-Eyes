import { type NextRequest, NextResponse } from "next/server";

const apiOrigin = (
  process.env.API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:8080"
).replace(/\/$/, "");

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

export async function POST(request: NextRequest) {
  const reqOrigin = (request.headers.get("origin") ?? "")
    .trim()
    .replace(/\/$/, "");
  const allowedOrigins = getAllowedOrigins(request);
  if (!reqOrigin || !allowedOrigins.includes(reqOrigin)) {
    return NextResponse.json({ error: "forbidden origin" }, { status: 403 });
  }

  const headers = new Headers();
  headers.set("content-type", request.headers.get("content-type") ?? "application/json");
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

  try {
    const body = await request.arrayBuffer();
    const upstreamRes = await fetch(`${apiOrigin}/api/orders/track`, {
      method: "POST",
      headers,
      body,
      cache: "no-store",
    });
    const text = await upstreamRes.text();
    return new NextResponse(text, {
      status: upstreamRes.status,
      headers: {
        "content-type":
          upstreamRes.headers.get("content-type") ?? "application/json",
        "cache-control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Order tracking service is temporarily unreachable." },
      { status: 502 },
    );
  }
}
