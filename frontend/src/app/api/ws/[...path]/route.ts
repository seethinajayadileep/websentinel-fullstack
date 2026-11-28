import { NextResponse, type NextRequest } from "next/server";

const API_BASE =
  process.env.WEBSENTINEL_API_BASE ?? "https://websentinel-backend-production.up.railway.app";

/**
 * The Railway API does not send Access-Control-Allow-Origin for a new site
 * origin (verified against localhost and fresh Vercel origins). Browser calls
 * would be blocked, so this route forwards a fixed set of reads and the scan
 * itself. The backend is unchanged.
 */
const RULES: { method: string; pattern: RegExp; timeout: number }[] = [
  { method: "GET", pattern: /^api\/health$/, timeout: 8000 },
  { method: "GET", pattern: /^api\/history$/, timeout: 15000 },
  { method: "POST", pattern: /^api\/scan$/, timeout: 50000 },
  { method: "GET", pattern: /^api\/scan\/[A-Za-z0-9_-]{6,80}$/, timeout: 15000 },
  { method: "GET", pattern: /^api\/scan\/[A-Za-z0-9_-]{6,80}\/report\.pdf$/, timeout: 20000 },
];

export const maxDuration = 60;

async function forward(request: NextRequest, path: string[]) {
  const joined = `api/${path.map((part) => decodeURIComponent(part)).join("/")}`;
  const rule = RULES.find((item) => item.method === request.method && item.pattern.test(joined));
  if (!rule) {
    return NextResponse.json({ error: "not_found", message: "Unknown request." }, { status: 404 });
  }

  const target = new URL(`${API_BASE}/${joined}`);
  if (joined === "api/history") {
    const limit = new URL(request.url).searchParams.get("limit");
    const parsed = limit ? Number(limit) : 20;
    const safe = Number.isFinite(parsed) ? Math.min(50, Math.max(1, Math.floor(parsed))) : 20;
    target.searchParams.set("limit", String(safe));
  }

  let body: string | undefined;
  if (request.method === "POST") {
    const text = await request.text();
    if (text.length > 8000) {
      return NextResponse.json(
        { error: "invalid_request", message: "That address is too long." },
        { status: 400 },
      );
    }
    let parsed: { url?: unknown; ai?: unknown };
    try {
      parsed = JSON.parse(text) as { url?: unknown; ai?: unknown };
    } catch {
      return NextResponse.json(
        { error: "invalid_request", message: "Enter a website address." },
        { status: 400 },
      );
    }
    if (typeof parsed.url !== "string" || parsed.url.trim().length === 0 || parsed.url.length > 2000) {
      return NextResponse.json(
        { error: "invalid_request", message: "Enter a website address." },
        { status: 400 },
      );
    }
    body = JSON.stringify(parsed.ai === false ? { url: parsed.url, ai: false } : { url: parsed.url });
  }

  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers: body
        ? { accept: request.headers.get("accept") || "*/*", "content-type": "application/json" }
        : { accept: request.headers.get("accept") || "*/*" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(rule.timeout),
    });

    const headers = new Headers();
    const type = upstream.headers.get("content-type");
    if (type) headers.set("content-type", type);
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) headers.set("content-disposition", disposition);
    headers.set("cache-control", "no-store");

    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    return NextResponse.json(
      {
        error: timedOut ? "timeout" : "network_error",
        message: timedOut
          ? "The check is taking too long. Please try again."
          : "Could not reach the WebSentinel service. Please try again.",
      },
      { status: timedOut ? 504 : 502 },
    );
  }
}

type RouteParams = { params: Promise<{ path: string[] }> };

export function GET(request: NextRequest, context: RouteParams) {
  return context.params.then((params) => forward(request, params.path));
}

export function POST(request: NextRequest, context: RouteParams) {
  return context.params.then((params) => forward(request, params.path));
}
