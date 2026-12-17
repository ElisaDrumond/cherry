import type { NextFunction, Request, Response } from "express";

// These apply to API responses, not the HTML document or Vite's dev client.
export function apiSecurityHeaders(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.removeHeader("X-Powered-By");
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  response.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  next();
}
