import { randomUUID } from "node:crypto";
import {
  CalendarApiError,
  conditionalUpdate,
  ensureEvent,
  syncEvents,
  syncWithRecovery,
} from "./calendar-sync";
import type { CalendarRequest } from "./calendar-sync";

export async function runSyncProof(
  request: CalendarRequest,
  eventsPath: string,
  onStage: (stage: string) => void,
): Promise<void> {
  const local = new Set([randomUUID(), randomUUID()]);
  const [first, second] = [...local];
  const start = new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 172_800_000);
  const end = new Date(start.getTime() + 30 * 60_000);
  const payload = {
    summary: "Cherry sync proof",
    start: { dateTime: start.toISOString(), timeZone: "UTC" },
    end: { dateTime: end.toISOString(), timeZone: "UTC" },
    reminders: { useDefault: false, overrides: [] },
  };

  onStage("sync-idempotency");
  const a = await ensureEvent(request, eventsPath, first, payload);
  const b = await ensureEvent(request, eventsPath, second, payload);
  const repeated = await ensureEvent(request, eventsPath, first, payload);
  if (repeated.id !== a.id) throw new Error("DUPLICATE_EVENT");

  onStage("sync-full");
  const baseline = await syncEvents(request, eventsPath);
  if (
    baseline.events.size !== 2 ||
    baseline.events.get(a.id)?.sessionId !== first ||
    baseline.events.get(b.id)?.sessionId !== second
  )
    throw new Error("FULL_SYNC_NOT_VERIFIED");

  const etag = baseline.events.get(a.id)?.etag;
  if (!etag) throw new Error("EVENT_ETAG_MISSING");
  const firstPath = `${eventsPath}/${a.id}`;
  onStage("sync-external-change");
  if (
    (await conditionalUpdate(request, firstPath, etag, {
      summary: "Cherry sync proof updated",
    })) !== "updated"
  )
    throw new Error("EVENT_UPDATE_CONFLICT");
  await request(`${eventsPath}/${b.id}?sendUpdates=none`, "DELETE");

  onStage("sync-incremental");
  const delta = await syncEvents(request, eventsPath, baseline);
  if (
    delta.events.size !== 1 ||
    !delta.events.get(a.id)?.etag ||
    delta.events.get(a.id)?.etag === etag ||
    delta.events.has(b.id)
  )
    throw new Error("INCREMENTAL_SYNC_NOT_VERIFIED");

  onStage("sync-conflict");
  if (
    (await conditionalUpdate(request, firstPath, etag, {
      summary: "Stale local edit",
    })) !== "conflict"
  )
    throw new Error("STALE_WRITE_NOT_REJECTED");

  onStage("sync-recovery");
  // Expiration of a real Google cursor cannot be scheduled. Inject exactly
  // one 410 at the request boundary, then perform a real full resync.
  let injected = false;
  const recovered = await syncWithRecovery(
    (path, method, body, headers) => {
      if (
        !injected &&
        new URLSearchParams(path.split("?")[1]).has("syncToken")
      ) {
        injected = true;
        return Promise.reject(new CalendarApiError(410));
      }
      return request(path, method, body, headers);
    },
    eventsPath,
    delta,
  );
  if (
    !injected ||
    !recovered.recovered ||
    recovered.snapshot.events.size !== 1 ||
    recovered.snapshot.events.get(a.id)?.etag !==
      delta.events.get(a.id)?.etag ||
    recovered.snapshot.events.has(b.id) ||
    local.size !== 2 ||
    !local.has(first) ||
    !local.has(second)
  )
    throw new Error("RECOVERY_NOT_VERIFIED");
  await request(`${firstPath}?sendUpdates=none`, "DELETE");
}
