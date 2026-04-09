import { NextRequest, NextResponse } from "next/server";
import { RateLimiter } from "@/lib/rate-limiter";

// Separate limiters per route — extract is CPU-heavy, interpret hits Groq
const limiters: Record<string, RateLimiter> = {
  "/api/extract": new RateLimiter({ maxRequests: 10, windowMs: 60_000 }),
  "/api/interpret": new RateLimiter({ maxRequests: 20, windowMs: 60_000 }),
  "/api/prices": new RateLimiter({ maxRequests: 30, windowMs: 60_000 }),
};

const isDev = process.env.NODE_ENV === "development";

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-XSS-Protection": "1; mode=block",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(self)",
  "Content-Security-Policy": [
    "default-src 'self'",
    // unsafe-eval is needed by React/Turbopack in dev for source maps and HMR
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    // blob: allows the PDF iframe rendered from an in-memory Blob URL
    "frame-src 'self' blob:",
    "connect-src 'self'",
  ].join("; "),
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
};

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown"
  );
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response = NextResponse.next();

  // Apply security headers to all responses
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }

  // Apply rate limiting to API routes only
  const limiter = limiters[pathname];
  if (limiter) {
    const ip = getClientIp(request);
    // Skip rate limiting if IP cannot be determined (avoids false positives
    // when proxy headers are absent — all unknown clients would share one bucket)
    if (ip !== "unknown") {
      const result = limiter.check(ip);

      if (!result.allowed) {
        return new NextResponse(
          JSON.stringify({
            success: false,
            error: {
              code: "RATE_LIMIT_EXCEEDED",
              message:
                "Demasiadas solicitudes. Esperá un momento antes de intentar de nuevo.",
            },
          }),
          {
            status: 429,
            headers: {
              "Content-Type": "application/json",
              "Retry-After": String(Math.ceil((result.retryAfterMs ?? 60_000) / 1000)),
              ...SECURITY_HEADERS,
            },
          }
        );
      }

      response.headers.set("X-RateLimit-Remaining", String(result.remaining));
    }
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
