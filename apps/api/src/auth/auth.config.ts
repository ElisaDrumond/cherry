import process from "node:process";

export function readAuthConfig(env: NodeJS.ProcessEnv = process.env) {
  if (!env.AUTH_SECRET || env.AUTH_SECRET.length < 32) {
    throw new Error("AUTH_SECRET must contain at least 32 random characters.");
  }
  let origin: URL;
  try {
    origin = new URL(env.AUTH_ORIGIN ?? "");
  } catch {
    throw new Error("AUTH_ORIGIN must be an explicit application origin.");
  }
  if (
    origin.origin !== env.AUTH_ORIGIN ||
    origin.username ||
    origin.password ||
    (origin.protocol !== "https:" &&
      !(
        origin.protocol === "http:" &&
        ["127.0.0.1", "localhost"].includes(origin.hostname)
      ))
  ) {
    throw new Error(
      "AUTH_ORIGIN requires HTTPS or a local loopback HTTP origin.",
    );
  }
  if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
    throw new Error("Google configuration requires both client ID and secret.");
  }
  const smtpPort = Number(env.SMTP_PORT ?? "1025");
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535)
    throw new Error("SMTP_PORT is invalid.");
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD))
    throw new Error("SMTP credentials must be configured together.");
  return {
    secret: env.AUTH_SECRET,
    origin: origin.origin,
    secure: origin.protocol === "https:",
    googleClientId: env.GOOGLE_CLIENT_ID,
    googleClientSecret: env.GOOGLE_CLIENT_SECRET,
    smtp: {
      host: env.SMTP_HOST ?? "127.0.0.1",
      port: smtpPort,
      secure: env.SMTP_SECURE === "true",
      auth: env.SMTP_USER
        ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
        : undefined,
    },
    mailFrom: env.SMTP_FROM ?? "Cherry <noreply@cherry.local>",
  };
}

export type AuthConfig = ReturnType<typeof readAuthConfig>;
