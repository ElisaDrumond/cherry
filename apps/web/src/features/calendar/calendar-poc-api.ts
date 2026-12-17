import { request } from "../../shared/api/http";

export type CalendarPocResult =
  "passed" | "failed" | "denied" | "cleanup-required";

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function calendarPocStatus(): Promise<{
  enabled: boolean;
  result: CalendarPocResult | null;
}> {
  const value = await request("/calendar/poc");
  if (!object(value) || typeof value.enabled !== "boolean")
    throw new Error("Configuração da POC indisponível.");
  const result = value.result;
  if (
    result !== null &&
    result !== "passed" &&
    result !== "failed" &&
    result !== "denied" &&
    result !== "cleanup-required"
  )
    throw new Error("Resultado da POC inválido.");
  return { enabled: value.enabled, result };
}

export async function startCalendarPoc() {
  const value = await request("/calendar/poc/start", "POST");
  if (!object(value) || typeof value.url !== "string")
    throw new Error("Redirecionamento inválido.");
  const url = new URL(value.url);
  if (
    url.origin !== "https://accounts.google.com" ||
    url.pathname !== "/o/oauth2/v2/auth"
  )
    throw new Error("Redirecionamento inválido.");
  window.location.assign(url.toString());
}
