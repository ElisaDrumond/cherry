export class AuthError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(
      status === 401
        ? "Sua sessão expirou. Entre novamente."
        : status === 403
          ? "Entre novamente antes de realizar esta ação."
          : "Não foi possível concluir. Tente novamente.",
    );
    this.status = status;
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
  if (!response.ok) throw new AuthError(response.status);
  return response.json();
}
