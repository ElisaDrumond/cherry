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

// Unmatched paths outside Nest's global prefix must not fall through to
// Express's HTML error page, which replaces the CSP and reflects the path.
export function apiNotFound(_request: Request, response: Response): void {
  response.status(404).json({ statusCode: 404, message: "Not Found" });
}
