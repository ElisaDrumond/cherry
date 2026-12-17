export class CalendarApiError extends Error {
  constructor(readonly status: number) {
    super("CALENDAR_API_FAILED");
  }
}

export type CalendarRequest = (
  path: string,
  method?: string,
  body?: unknown,
  headers?: Record<string, string>,
) => Promise<unknown>;

export function object(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new Error("INVALID_GOOGLE_RESPONSE");
  return value as Record<string, unknown>;
}

export function requiredString(value: unknown): string {
  if (typeof value !== "string" || !value)
    throw new Error("INVALID_GOOGLE_RESPONSE");
  return value;
}

export type ExternalEvent = {
  id: string;
  status: string;
  etag?: string;
  sessionId?: string;
};

export type CalendarSnapshot = {
  events: ReadonlyMap<string, ExternalEvent>;
  syncToken: string;
};

function parseEvent(value: unknown): ExternalEvent {
  const event = object(value);
  const id = requiredString(event.id);
  const status = requiredString(event.status);
  if (status === "cancelled") return { id, status };
  const privateProperties = event.extendedProperties
    ? object(object(event.extendedProperties).private ?? {})
    : {};
  return {
    id,
    status,
    etag: requiredString(event.etag),
    sessionId:
      typeof privateProperties.cherrySessionId === "string"
        ? privateProperties.cherrySessionId
        : undefined,
  };
}

// Stage every page before publishing a new snapshot and cursor together.
export async function syncEvents(
  request: CalendarRequest,
  eventsPath: string,
  previous?: CalendarSnapshot,
): Promise<CalendarSnapshot> {
  const events = new Map(previous?.events);
  const seen = new Set<string>();
  const query = new URLSearchParams({
    showDeleted: "true",
    maxResults: "1",
  });
  if (previous) query.set("syncToken", previous.syncToken);
  for (let page = 0; page < 50; page++) {
    const response = object(await request(`${eventsPath}?${query}`));
    if (!Array.isArray(response.items)) throw new Error("INVALID_EVENT_PAGE");
    for (const raw of response.items) {
      const event = parseEvent(raw);
      if (event.status === "cancelled") events.delete(event.id);
      else events.set(event.id, event);
    }
    if (response.nextPageToken !== undefined) {
      const token = requiredString(response.nextPageToken);
      if (seen.has(token)) throw new Error("REPEATED_PAGE_TOKEN");
      seen.add(token);
      query.set("pageToken", token);
    } else {
      return { events, syncToken: requiredString(response.nextSyncToken) };
    }
  }
  throw new Error("PAGE_LIMIT_EXCEEDED");
}

export async function syncWithRecovery(
  request: CalendarRequest,
  eventsPath: string,
  previous: CalendarSnapshot,
): Promise<{ snapshot: CalendarSnapshot; recovered: boolean }> {
  try {
    return {
      snapshot: await syncEvents(request, eventsPath, previous),
      recovered: false,
    };
  } catch (error) {
    if (!(error instanceof CalendarApiError) || error.status !== 410)
      throw error;
    // Only the external projection is rebuilt. Never delete local planning data.
    return { snapshot: await syncEvents(request, eventsPath), recovered: true };
  }
}

export function deterministicEventId(sessionId: string): string {
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
      sessionId,
    )
  )
    throw new Error("INVALID_SESSION_ID");
  return `c${sessionId.replaceAll("-", "").toLowerCase()}`;
}

export async function ensureEvent(
  request: CalendarRequest,
  eventsPath: string,
  sessionId: string,
  payload: Record<string, unknown>,
): Promise<ExternalEvent> {
  const id = deterministicEventId(sessionId);
  let raw: unknown;
  try {
    raw = await request(`${eventsPath}?sendUpdates=none`, "POST", {
      ...payload,
      id,
      extendedProperties: { private: { cherrySessionId: sessionId } },
    });
  } catch (error) {
    // A duplicate or ambiguous write may already exist. Never generate a new ID.
    if (
      error instanceof CalendarApiError &&
      error.status !== 409 &&
      error.status < 500
    )
      throw error;
    raw = await request(`${eventsPath}/${id}`);
  }
  const event = parseEvent(raw);
  if (
    event.id !== id ||
    event.sessionId !== sessionId ||
    event.status === "cancelled"
  )
    throw new Error("EVENT_IDENTITY_CONFLICT");
  return event;
}

export async function conditionalUpdate(
  request: CalendarRequest,
  path: string,
  etag: string,
  payload: Record<string, unknown>,
): Promise<"updated" | "conflict"> {
  try {
    await request(`${path}?sendUpdates=none`, "PATCH", payload, {
      "If-Match": etag,
    });
    return "updated";
  } catch (error) {
    if (error instanceof CalendarApiError && error.status === 412)
      return "conflict";
    throw error;
  }
}
