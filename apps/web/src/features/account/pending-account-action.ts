export const PENDING_ACTION_KEY = "cherry:pending-account-action";
const validFor = 900_000;

/** Account action the API refused until the person signs in again. */
export type AccountAction =
  | { kind: "remove-method" | "revoke-session"; targetId: string }
  | { kind: "link-google" | "link-email" };

function parseAction(value: Record<string, unknown>): AccountAction | null {
  switch (value.kind) {
    case "link-google":
    case "link-email":
      return { kind: value.kind };
    case "remove-method":
    case "revoke-session":
      return typeof value.targetId === "string"
        ? { kind: value.kind, targetId: value.targetId }
        : null;
    default:
      return null;
  }
}

// In localStorage because the link of the e-mail usually opens in another tab.
// It never holds a token, and nothing runs without a new confirmation.
export function savePendingAction(
  userId: string,
  action: AccountAction,
  now: number,
): void {
  try {
    localStorage.setItem(
      PENDING_ACTION_KEY,
      JSON.stringify({ userId, savedAt: now, ...action }),
    );
  } catch {
    // The sign-in still works; the person only has to start the action again.
  }
}

export function clearPendingAction(): void {
  try {
    localStorage.removeItem(PENDING_ACTION_KEY);
  } catch {
    // Nothing was stored either.
  }
}

/** Reads the action once: whatever the result, the record is deleted. */
export function takePendingAction(
  userId: string,
  now: number,
): AccountAction | null {
  try {
    const stored = localStorage.getItem(PENDING_ACTION_KEY);
    clearPendingAction();
    const value: unknown = JSON.parse(stored ?? "null");
    if (typeof value !== "object" || value === null) return null;
    const record = value as Record<string, unknown>;
    if (
      record.userId !== userId ||
      typeof record.savedAt !== "number" ||
      record.savedAt > now ||
      now - record.savedAt > validFor
    )
      return null;
    return parseAction(record);
  } catch {
    return null;
  }
}
