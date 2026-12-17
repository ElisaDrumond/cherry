import {
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
} from "@nestjs/common";
import nodemailer from "nodemailer";
import { PrismaService } from "../database/prisma.service";
import type { AuthConfig } from "./auth.config";
import {
  authOperation,
  createAuthentication,
  magicLinkIssuance,
} from "./auth.factory";
import { consumeLatestMagicLink } from "./magic-link-intent";
import type { SendLoginEmail } from "./auth.factory";
import { createAuthStorage } from "./auth.storage";

export const AUTH_CONFIG = Symbol("AUTH_CONFIG");
export const AUTH_EMAIL_SENDER = Symbol("AUTH_EMAIL_SENDER");

export function smtpSender(config: AuthConfig): SendLoginEmail {
  const transport = nodemailer.createTransport(config.smtp);
  return async (email, url) => {
    await transport.sendMail({
      from: config.mailFrom,
      to: email,
      subject: "Confirme sua entrada na Cherry",
      text: `Abra o link e confirme para entrar na Cherry. Ele expira em 15 minutos. Utilize sempre o link mais recente para esta finalidade.\n\n${url}\n\nSe você não solicitou, ignore esta mensagem.`,
    });
  };
}

@Injectable()
export class AuthService {
  readonly engine;
  readonly storage;
  constructor(
    readonly prisma: PrismaService,
    @Inject(AUTH_CONFIG) readonly config: AuthConfig,
    @Inject(AUTH_EMAIL_SENDER) sendEmail: SendLoginEmail,
  ) {
    this.engine = createAuthentication(prisma, config, sendEmail);
    this.storage = createAuthStorage(prisma, config.secret);
  }

  session(headers: Headers) {
    return this.engine.api.getSession({ headers });
  }

  async requireSession(headers: Headers, fresh = false) {
    const session = await this.session(headers);
    if (!session) throw new UnauthorizedException();
    if (
      fresh &&
      Date.now() - new Date(session.session.createdAt).getTime() > 300000
    )
      throw new ForbiddenException("REAUTHENTICATION_REQUIRED");
    return session;
  }

  assertOrigin(headers: Headers) {
    if (
      headers.get("origin") !== this.config.origin ||
      headers.get("sec-fetch-site") === "cross-site"
    )
      throw new ForbiddenException("INVALID_ORIGIN");
  }

  async requestEmail(
    email: string,
    headers: Headers,
    ip: string,
    link: boolean,
  ) {
    this.assertOrigin(headers);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
      throw new BadRequestException("INVALID_EMAIL");
    email = email.trim().toLowerCase();
    const originCount = await this.storage.increment(`mail-origin:${ip}`, 600);
    const accountCount = await this.storage.increment(
      `mail-account:${email}`,
      900,
    );
    if (originCount > 10 || accountCount > 3) return;
    const principal = await this.prisma.authPrincipal.findUnique({
      where: { email },
    });
    let linkUserId: string | undefined;
    if (link) {
      const session = await this.requireSession(headers, true);
      if (!principal || principal.id !== session.user.id)
        throw new ForbiddenException("LINK_EMAIL_MUST_MATCH_ACCOUNT");
      linkUserId = session.user.id;
    } else if (
      principal &&
      !(await this.prisma.authIdentity.findFirst({
        where: { userId: principal.id, provider: "email" },
      }))
    )
      return;
    try {
      await magicLinkIssuance.run({ linkUserId }, () =>
        this.engine.api.signInMagicLink({ body: { email }, headers }),
      );
    } catch {
      Logger.error("Login email delivery failed.", "Authentication");
    }
  }

  async confirmEmail(token: string, headers: Headers, link: boolean) {
    this.assertOrigin(headers);
    if (!/^[A-Za-z0-9_-]{20,200}$/.test(token))
      throw new BadRequestException("INVALID_CONFIRMATION");
    const session = link ? await this.requireSession(headers, true) : null;
    const allowed = await consumeLatestMagicLink(
      this.prisma,
      this.config.secret,
      token,
      session?.user.id,
    );
    if (!allowed) throw new UnauthorizedException("INVALID_OR_EXPIRED_LINK");
    const response = await authOperation.run(
      { emailConfirmation: true, linkUserId: session?.user.id },
      () =>
        this.engine.api.magicLinkVerify({
          query: { token },
          headers,
          asResponse: true,
        }),
    );
    if (response.status !== 200)
      throw new UnauthorizedException("INVALID_OR_EXPIRED_LINK");
    if (!link) {
      // Only the address proven by the successful provider response is reset.
      try {
        const result: unknown = await response.clone().json();
        if (
          typeof result === "object" &&
          result !== null &&
          "user" in result &&
          typeof result.user === "object" &&
          result.user !== null &&
          "email" in result.user &&
          typeof result.user.email === "string"
        ) {
          await this.storage.delete(
            `mail-account:${result.user.email.trim().toLowerCase()}`,
          );
        }
      } catch {
        // A housekeeping failure must not invalidate an established session.
        Logger.error("Email rate limit reset failed.", "Authentication");
      }
    }
    return response;
  }

  async google(headers: Headers, link: boolean) {
    this.assertOrigin(headers);
    if (!this.config.googleClientId)
      throw new ServiceUnavailableException("GOOGLE_NOT_CONFIGURED");
    const session = link ? await this.requireSession(headers, true) : null;
    const response = await (link
      ? this.engine.api.linkSocialAccount({
          body: {
            provider: "google",
            callbackURL: this.config.origin,
            errorCallbackURL: `${this.config.origin}/?authError=failed`,
          },
          headers,
          asResponse: true,
        })
      : this.engine.api.signInSocial({
          body: {
            provider: "google",
            callbackURL: this.config.origin,
            errorCallbackURL: `${this.config.origin}/?authError=failed`,
          },
          headers,
          asResponse: true,
        }));
    const result: unknown = await response.clone().json();
    if (
      typeof result !== "object" ||
      result === null ||
      !("url" in result) ||
      typeof result.url !== "string"
    )
      throw new ServiceUnavailableException("GOOGLE_START_FAILED");
    const url = new URL(result.url);
    const state = url.searchParams.get("state");
    if (url.origin !== "https://accounts.google.com" || !state)
      throw new ServiceUnavailableException("GOOGLE_START_FAILED");
    await this.storage.set(
      `cherry-google:${state}`,
      JSON.stringify({
        userId: session?.user.id,
        sessionId: session?.session.id,
      }),
      link ? 300 : 600,
    );
    return { response, url: result.url };
  }

  async googleCallback(query: string, headers: Headers) {
    const params = new URLSearchParams(query);
    const state = params.get("state");
    if (!state) throw new UnauthorizedException();
    const intent = await this.storage.getAndDelete(`cherry-google:${state}`);
    if (typeof intent !== "string") throw new UnauthorizedException();
    const parsed: unknown = JSON.parse(intent);
    if (typeof parsed !== "object" || parsed === null)
      throw new UnauthorizedException();
    if ("userId" in parsed && parsed.userId) {
      const session = await this.requireSession(headers, true);
      if (
        session.user.id !== parsed.userId ||
        !("sessionId" in parsed) ||
        session.session.id !== parsed.sessionId
      )
        throw new ForbiddenException();
    }
    return this.engine.handler(
      new Request(
        `${this.config.origin}/api/v1/auth/engine/callback/google?${query}`,
        { headers },
      ),
    );
  }

  async unlink(id: string, headers: Headers) {
    const session = await this.requireSession(headers, true);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      throw new BadRequestException();
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${session.user.id}::uuid FOR UPDATE`;
      const methods = await tx.authIdentity.findMany({
        where: { userId: session.user.id },
      });
      if (!methods.some((method) => method.id === id))
        throw new ForbiddenException();
      if (methods.length <= 1)
        throw new ForbiddenException("LAST_METHOD_REQUIRED");
      await tx.authIdentity.delete({ where: { id } });
    });
  }

  async revoke(id: string, headers: Headers) {
    const session = await this.requireSession(headers, true);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      throw new BadRequestException();
    await this.prisma.authStore.deleteMany({
      where: { ownerId: session.user.id, sessionId: id },
    });
  }

  async logout(headers: Headers) {
    this.assertOrigin(headers);
    await this.requireSession(headers);
    return this.engine.api.signOut({ headers, asResponse: true });
  }

  async listSessions(headers: Headers) {
    const session = await this.requireSession(headers);
    const rows = await this.prisma.authStore.findMany({
      where: {
        ownerId: session.user.id,
        expiresAt: { gt: new Date() },
        sessionId: { not: null },
      },
      select: {
        sessionId: true,
        expiresAt: true,
        sessionCreatedAt: true,
        ciphertext: true,
      },
      orderBy: { sessionCreatedAt: "desc" },
    });
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(
      new URL(this.config.origin).hostname,
    );
    return Promise.all(
      rows.map(async (row) => ({
        id: row.sessionId,
        createdAt: row.sessionCreatedAt,
        expiresAt: row.expiresAt,
        isCurrent: row.sessionId === session.session.id,
        ...(await this.storage.sessionDevice(row)),
        location: null,
        localEnvironment: local,
      })),
    );
  }
}
