export const EMAIL_COOLDOWN_KEY = "cherry:email-cooldown";
const delays = [30, 60, 900] as const;
const resetAfter = 900_000;

export type EmailCooldown = {
  attempts: number;
  requestedAt: number;
  retryAt: number;
};

export function nextEmailCooldown(
  previous: EmailCooldown | null,
  now: number,
): EmailCooldown {
  const attempts =
    previous && now - previous.requestedAt < resetAfter
      ? Math.min(previous.attempts + 1, delays.length)
      : 1;
  return {
    attempts,
    requestedAt: now,
    retryAt: now + delays[attempts - 1] * 1000,
  };
}

export function remainingSeconds(
  cooldown: EmailCooldown | null,
  now: number,
): number {
  return cooldown ? Math.max(0, Math.ceil((cooldown.retryAt - now) / 1000)) : 0;
}

export function formatCooldown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = String(seconds % 60).padStart(2, "0");
  return `${minutes}:${remainder}`;
}

export function parseEmailCooldown(value: string | null): EmailCooldown | null {
  try {
    const parsed: unknown = JSON.parse(value ?? "null");
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("attempts" in parsed) ||
      !("requestedAt" in parsed) ||
      !("retryAt" in parsed) ||
      typeof parsed.attempts !== "number" ||
      !Number.isInteger(parsed.attempts) ||
      parsed.attempts < 1 ||
      parsed.attempts > delays.length ||
      typeof parsed.requestedAt !== "number" ||
      !Number.isSafeInteger(parsed.requestedAt) ||
      parsed.requestedAt < 0 ||
      typeof parsed.retryAt !== "number" ||
      parsed.retryAt !==
        parsed.requestedAt + delays[parsed.attempts - 1] * 1000
    )
      return null;
    return {
      attempts: parsed.attempts,
      requestedAt: parsed.requestedAt,
      retryAt: parsed.retryAt,
    };
  } catch {
    return null;
  }
}

export function readEmailCooldown(): EmailCooldown | null {
  try {
    return parseEmailCooldown(sessionStorage.getItem(EMAIL_COOLDOWN_KEY));
  } catch {
    return null;
  }
}

export function saveEmailCooldown(cooldown: EmailCooldown): void {
  try {
    sessionStorage.setItem(EMAIL_COOLDOWN_KEY, JSON.stringify(cooldown));
  } catch {
    // The in-memory cooldown still applies if browser storage is unavailable.
  }
}

export function clearEmailCooldown(): void {
  try {
    sessionStorage.removeItem(EMAIL_COOLDOWN_KEY);
  } catch {
    // In-memory state is cleared by the caller.
  }
}
