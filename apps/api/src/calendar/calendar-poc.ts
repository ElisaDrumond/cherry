import { createHash, randomBytes, randomUUID } from "node:crypto";

export const calendarScopes = [
  "https://www.googleapis.com/auth/calendar.app.created",
  "https://www.googleapis.com/auth/calendar.events.freebusy",
] as const;

export type CalendarOAuthConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type CalendarPocResult = "passed" | "failed" | "cleanup-required";

const tokenEndpoint = "https://oauth2.googleapis.com/token";
const calendarEndpoint = "https://www.googleapis.com/calendar/v3";

function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("INVALID_GOOGLE_RESPONSE");
  return value as Record<string, unknown>;
}

function requiredString(value: unknown): string {
  if (typeof value !== "string" || !value)
    throw new Error("INVALID_GOOGLE_RESPONSE");
  return value;
}

function validateScopes(value: unknown): void {
  const granted = requiredString(value).split(/\s+/);
  if (!calendarScopes.every((scope) => granted.includes(scope)))
    throw new Error("CALENDAR_SCOPE_MISSING");
}

export function createCalendarAuthorization(config: CalendarOAuthConfig) {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: calendarScopes.join(" "),
    access_type: "offline",
    prompt: "consent select_account",
    include_granted_scopes: "false",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString();
  return { url: url.toString(), state, verifier };
}

async function exchange(
  config: CalendarOAuthConfig,
  body: Record<string, string>,
  fetcher: typeof fetch,
) {
  const response = await fetcher(tokenEndpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      ...body,
    }),
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error("CALENDAR_TOKEN_EXCHANGE_FAILED");
  return object(await response.json());
}

export async function runCalendarPoc(
  config: CalendarOAuthConfig,
  code: string,
  verifier: string,
  fetcher: typeof fetch = fetch,
  onFailure: (stage: string) => void = () => {},
): Promise<CalendarPocResult> {
  let calendarPath: string | undefined;
  let calendarCreationAttempted = false;
  let result: CalendarPocResult;
  let accessToken: string | undefined;
  let stage = "authorization-code";

  async function request(path: string, method = "GET", body?: unknown) {
    const response = await fetcher(calendarEndpoint + path, {
      method,
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error("CALENDAR_API_FAILED");
    return response.status === 204 ? null : response.json();
  }

  try {
    const initial = await exchange(
      config,
      {
        code,
        code_verifier: verifier,
        redirect_uri: config.redirectUri,
        grant_type: "authorization_code",
      },
      fetcher,
    );
    stage = "granted-scopes";
    validateScopes(initial.scope);
    const refreshToken = requiredString(initial.refresh_token);
    // Exercise offline access explicitly; neither token leaves this process.
    stage = "refresh-token";
    const refreshed = await exchange(
      config,
      { refresh_token: refreshToken, grant_type: "refresh_token" },
      fetcher,
    );
    if (refreshed.scope !== undefined) validateScopes(refreshed.scope);
    accessToken = requiredString(refreshed.access_token);
    const runId = randomUUID().replaceAll("-", "");
    stage = "calendar-create";
    calendarCreationAttempted = true;
    const calendar = object(
      await request("/calendars", "POST", {
        summary: `Cherry POC - ${runId.slice(0, 8)}`,
        description: "Disposable Cherry integration test calendar.",
        timeZone: "UTC",
      }),
    );
    const calendarId = requiredString(calendar.id);
    if (
      calendarId === "primary" ||
      !calendarId.endsWith("@group.calendar.google.com")
    )
      throw new Error("NOT_A_SECONDARY_CALENDAR");
    calendarPath = `/calendars/${encodeURIComponent(calendarId)}`;

    const eventId = `c${runId}`;
    const events = `${calendarPath}/events`;
    const eventPath = `${events}/${eventId}`;
    const start = new Date(
      Math.ceil(Date.now() / 60_000) * 60_000 + 86_400_000,
    );
    const end = new Date(start.getTime() + 30 * 60_000);
    const updatedEnd = new Date(start.getTime() + 45 * 60_000);
    const payload = (title: string, finish: Date) => ({
      summary: title,
      start: { dateTime: start.toISOString(), timeZone: "UTC" },
      end: { dateTime: finish.toISOString(), timeZone: "UTC" },
      transparency: "opaque",
      reminders: { useDefault: false, overrides: [] },
    });
    stage = "event-create";
    const created = object(
      await request(events + "?sendUpdates=none", "POST", {
        id: eventId,
        ...payload("Cherry POC", end),
      }),
    );
    if (created.id !== eventId) throw new Error("EVENT_ID_MISMATCH");
    stage = "event-update";
    await request(
      eventPath + "?sendUpdates=none",
      "PUT",
      payload("Cherry POC updated", updatedEnd),
    );
    const updated = object(await request(eventPath));
    if (
      updated.summary !== "Cherry POC updated" ||
      Date.parse(requiredString(object(updated.end).dateTime)) !==
        updatedEnd.getTime()
    )
      throw new Error("EVENT_UPDATE_NOT_VERIFIED");
    stage = "freebusy";
    const availability = object(
      await request("/freeBusy", "POST", {
        timeMin: start.toISOString(),
        timeMax: updatedEnd.toISOString(),
        items: [{ id: calendarId }],
      }),
    );
    const busy = object(object(availability.calendars)[calendarId]);
    if (
      (Array.isArray(busy.errors) && busy.errors.length > 0) ||
      !Array.isArray(busy.busy) ||
      !busy.busy.some((period: unknown) => {
        const interval = object(period);
        return (
          Date.parse(requiredString(interval.start)) <= start.getTime() &&
          Date.parse(requiredString(interval.end)) >= updatedEnd.getTime()
        );
      })
    )
      throw new Error("FREEBUSY_NOT_VERIFIED");
    stage = "event-delete";
    await request(eventPath + "?sendUpdates=none", "DELETE");
    result = "passed";
  } catch {
    // Provider responses may contain credentials or personal data.
    onFailure(stage);
    result = "failed";
  } finally {
    if (calendarPath) {
      try {
        await request(calendarPath, "DELETE");
      } catch {
        onFailure("calendar-cleanup");
        result = "cleanup-required";
      }
    } else if (calendarCreationAttempted) {
      // A timeout can leave a calendar whose ID was never received.
      result = "cleanup-required";
    }
  }
  return result;
}
