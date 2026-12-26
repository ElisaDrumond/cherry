export class AuthError extends Error {
  readonly status: number;
  readonly code: string | null;
  constructor(status: number, code: string | null = null) {
    super(
      status === 401
        ? "Sua sessão expirou. Entre novamente."
        : status === 403
          ? "Entre novamente antes de realizar esta ação."
          : "Não foi possível concluir. Tente novamente.",
    );
    this.status = status;
    this.code = code;
  }
}

// The API only exposes approved codes; anything else keeps the generic message.
async function readErrorCode(response: Response): Promise<string | null> {
  try {
    const body: unknown = await response.json();
    return typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string" &&
      /^[A-Z]+(?:_[A-Z]+)+$/.test(body.message)
      ? body.message
      : null;
  } catch {
    return null;
  }
}

export async function request(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<unknown> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers:
      body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok)
    throw new AuthError(response.status, await readErrorCode(response));
  return response.json();
}
