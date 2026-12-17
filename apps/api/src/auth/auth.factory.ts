import { AsyncLocalStorage } from "node:async_hooks";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { magicLink } from "better-auth/plugins";
import { google, verifyGoogleIdToken } from "better-auth/social-providers";
import { APIError } from "better-auth/api";
import type { PrismaClient } from "../generated/prisma/client";
import type { AuthConfig } from "./auth.config";
import { createAuthStorage } from "./auth.storage";
import { recordLogin } from "./login-lifecycle";
import {
  authorizeLatestMagicLink,
  MAGIC_LINK_TTL_SECONDS,
} from "./magic-link-intent";

export const authOperation = new AsyncLocalStorage<{
  emailConfirmation: boolean;
  linkUserId?: string;
}>();

export const magicLinkIssuance = new AsyncLocalStorage<{
  linkUserId?: string;
}>();
export type SendLoginEmail = (email: string, url: string) => Promise<void>;

export function createAuthentication(
  prisma: PrismaClient,
  config: AuthConfig,
  sendEmail: SendLoginEmail,
) {
  return betterAuth({
    appName: "Cherry",
    baseURL: config.origin,
    basePath: "/api/v1/auth/engine",
    secret: config.secret,
    trustedOrigins: [config.origin],
    database: prismaAdapter(prisma, {
      provider: "postgresql",
      transaction: true,
    }),
    secondaryStorage: createAuthStorage(prisma, config.secret),
    logger: { disabled: true },
    emailAndPassword: { enabled: false },
    user: {
      modelName: "AuthPrincipal",
      changeEmail: { enabled: false },
      deleteUser: { enabled: false },
    },
    account: {
      modelName: "AuthIdentity",
      fields: { accountId: "subject", providerId: "provider" },
      updateAccountOnSignIn: false,
      storeStateStrategy: "cookie",
      accountLinking: {
        enabled: true,
        disableImplicitLinking: true,
        allowDifferentEmails: true,
      },
    },
    session: {
      expiresIn: 86400,
      disableSessionRefresh: true,
      freshAge: 300,
      storeSessionInDatabase: false,
      cookieCache: { enabled: false },
    },
    verification: { storeInDatabase: false },
    advanced: {
      database: { generateId: "uuid" },
      useSecureCookies: config.secure,
      defaultCookieAttributes: {
        httpOnly: true,
        secure: config.secure,
        sameSite: "lax",
        path: "/",
      },
      ipAddress: { ipAddressHeaders: [] },
    },
    socialProviders:
      config.googleClientId && config.googleClientSecret
        ? {
            google: {
              clientId: config.googleClientId,
              clientSecret: config.googleClientSecret,
              disableDefaultScope: true,
              scope: ["openid", "email", "profile"],
              includeGrantedScopes: false,
              accessType: "online",
              prompt: "select_account",
              // The code callback's default profile reader only decodes JWTs.
              // Use the library verifier before delegating profile extraction.
              getUserInfo: async (tokens) => {
                if (!tokens.idToken) return null;
                const claims = await verifyGoogleIdToken({
                  token: tokens.idToken,
                  audience: config.googleClientId ?? "",
                });
                if (
                  !claims ||
                  typeof claims.sub !== "string" ||
                  !claims.sub ||
                  typeof claims.email !== "string" ||
                  claims.email_verified !== true
                )
                  return null;
                return google({
                  clientId: config.googleClientId ?? "",
                  clientSecret: config.googleClientSecret,
                }).getUserInfo(tokens);
              },
            },
          }
        : {},
    plugins: [
      magicLink({
        expiresIn: MAGIC_LINK_TTL_SECONDS,
        storeToken: "hashed",
        sendMagicLink: async ({ email, token }) => {
          const linkUserId = magicLinkIssuance.getStore()?.linkUserId;
          await authorizeLatestMagicLink(
            prisma,
            config.secret,
            email,
            token,
            linkUserId,
          );
          const purpose = linkUserId ? "purpose=link&" : "";
          await sendEmail(
            email,
            `${config.origin}/auth/confirm#${purpose}token=${encodeURIComponent(token)}`,
          );
        },
      }),
    ],
    databaseHooks: {
      account: {
        create: {
          before: async (account) => ({
            data: {
              ...account,
              accessToken: null,
              refreshToken: null,
              idToken: null,
              password: null,
            },
          }),
        },
        update: {
          before: async (account) => ({
            data: {
              ...account,
              accessToken: null,
              refreshToken: null,
              idToken: null,
              password: null,
            },
          }),
        },
      },
      session: {
        create: {
          before: async (session) => {
            const operation = authOperation.getStore();
            if (operation?.emailConfirmation) {
              if (
                operation.linkUserId &&
                operation.linkUserId !== session.userId
              )
                throw new APIError("UNAUTHORIZED", {
                  message: "IDENTITY_OWNER_MISMATCH",
                });
              await prisma.$transaction(async (tx) => {
                await tx.$queryRaw`SELECT id FROM "User" WHERE id=${session.userId}::uuid FOR UPDATE`;
                const methods = await tx.authIdentity.findMany({
                  where: { userId: session.userId },
                });
                if (!methods.some((method) => method.provider === "email")) {
                  if (methods.length && operation.linkUserId !== session.userId)
                    throw new APIError("UNAUTHORIZED", {
                      message: "EXPLICIT_LINK_REQUIRED",
                    });
                  const principal = await tx.authPrincipal.findUniqueOrThrow({
                    where: { id: session.userId },
                  });
                  await tx.authIdentity.create({
                    data: {
                      userId: session.userId,
                      provider: "email",
                      issuer: "urn:cherry:email",
                      subject: session.userId,
                      verifiedEmail: principal.email,
                    },
                  });
                }
              });
            }
            return { data: session };
          },
          after: async (session) => {
            // Linking a new identity is not a separate login event.
            if (authOperation.getStore()?.linkUserId) return;
            await recordLogin(
              prisma,
              session.userId,
              new Date(session.createdAt),
            );
          },
        },
      },
    },
  });
}

export type Authentication = ReturnType<typeof createAuthentication>;
