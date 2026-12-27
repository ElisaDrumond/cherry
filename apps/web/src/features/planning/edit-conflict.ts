import { AuthError } from "../../shared/api/http.ts";

export type SaveResult<T> =
  | { kind: "saved" }
  | { kind: "failed" }
  | { kind: "gone" }
  | { kind: "conflict"; latest: T };

/** Fields whose value differs, compared by content. */
export function changedFields<T extends object>(
  initial: T,
  current: T,
): (keyof T)[] {
  const keys = Object.keys({ ...initial, ...current }) as (keyof T)[];
  return keys.filter(
    (key) => JSON.stringify(initial[key]) !== JSON.stringify(current[key]),
  );
}

/** The latest values with only the fields changed by this person replaced. */
export function mergeOntoLatest<T extends object>(
  initial: T,
  mine: T,
  latest: T,
): T {
  const merged = { ...latest };
  for (const key of changedFields(initial, mine)) merged[key] = mine[key];
  return merged;
}

/** Whether a refused save met a newer version, a deleted record or neither. */
export async function resolveConflict<T extends { version: number }>(
  error: unknown,
  record: { version: number },
  load: () => Promise<T>,
): Promise<SaveResult<T>> {
  if (
    !(error instanceof AuthError) ||
    (error.status !== 404 && error.status !== 409)
  )
    return { kind: "failed" };
  try {
    const latest = await load();
    return latest.version === record.version
      ? { kind: "failed" }
      : { kind: "conflict", latest };
  } catch (reason) {
    return reason instanceof AuthError && reason.status === 404
      ? { kind: "gone" }
      : { kind: "failed" };
  }
}
