import { request } from "../../shared/api/http.ts";

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export async function profile() {
  const value = await request("/me");
  if (
    !object(value) ||
    typeof value.id !== "string" ||
    typeof value.email !== "string"
  )
    throw new Error("Resposta de sessão inválida.");
  return {
    id: value.id,
    email: value.email,
    timezone: typeof value.timezone === "string" ? value.timezone : "UTC",
    createdAt: typeof value.createdAt === "string" ? value.createdAt : null,
    firstLoginAt:
      typeof value.firstLoginAt === "string" ? value.firstLoginAt : null,
    lastLoginAt:
      typeof value.lastLoginAt === "string" ? value.lastLoginAt : null,
    onboardingCompletedAt:
      typeof value.onboardingCompletedAt === "string"
        ? value.onboardingCompletedAt
        : null,
  };
}

export async function capabilities() {
  const value = await request("/auth/capabilities");
  if (!object(value) || typeof value.google !== "boolean")
    throw new Error("Configuração indisponível.");
  return value.google;
}

export async function google(link = false) {
  const value = await request(
    link ? "/auth/link/google" : "/auth/google",
    "POST",
  );
  if (
    !object(value) ||
    typeof value.url !== "string" ||
    new URL(value.url).origin !== "https://accounts.google.com"
  )
    throw new Error("Redirecionamento inválido.");
  window.location.assign(value.url);
}

export async function methods() {
  const value = await request("/auth/methods");
  if (!Array.isArray(value)) throw new Error("Métodos indisponíveis.");
  return value.map((item: unknown) => {
    if (
      !object(item) ||
      typeof item.id !== "string" ||
      typeof item.provider !== "string"
    )
      throw new Error("Método inválido.");
    return { id: item.id, provider: item.provider };
  });
}

export async function sessions() {
  const value = await request("/auth/sessions");
  if (!Array.isArray(value)) throw new Error("Sessões indisponíveis.");
  return value.map((item: unknown) => {
    if (
      !object(item) ||
      typeof item.id !== "string" ||
      typeof item.expiresAt !== "string" ||
      typeof item.isCurrent !== "boolean"
    )
      throw new Error("Sessão inválida.");
    return {
      id: item.id,
      expiresAt: item.expiresAt,
      isCurrent: item.isCurrent,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : null,
      browser: typeof item.browser === "string" ? item.browser : null,
      operatingSystem:
        typeof item.operatingSystem === "string" ? item.operatingSystem : null,
      device:
        item.device === "mobile" ||
        item.device === "tablet" ||
        item.device === "desktop"
          ? item.device
          : null,
      location: typeof item.location === "string" ? item.location : null,
      localEnvironment: item.localEnvironment === true,
    };
  });
}
