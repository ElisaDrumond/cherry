import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Req,
  Res,
  NotFoundException,
  UseFilters,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { AuthService } from "./auth.service";
import { Public } from "./auth.guard";
import { AuthExceptionFilter } from "./auth.filter";
import type { AuthenticatedRequest } from "./auth.guard";

function cookies(result: globalThis.Response, response: Response) {
  for (const value of result.headers.getSetCookie())
    response.append("Set-Cookie", value);
  response.setHeader("Cache-Control", "no-store");
}

@Controller("auth")
@UseFilters(AuthExceptionFilter)
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Public() @Get("capabilities") capabilities() {
    return {
      google: Boolean(this.auth.config.googleClientId),
      magicLink: true,
    };
  }
  @Public()
  @Post("email/request")
  @HttpCode(202)
  async email(@Body() body: unknown, @Req() req: Request) {
    const email =
      typeof body === "object" &&
      body !== null &&
      "email" in body &&
      typeof body.email === "string"
        ? body.email
        : "";
    await this.auth.requestEmail(
      email,
      fromNodeHeaders(req.headers),
      req.ip ?? req.socket.remoteAddress ?? "unknown",
      false,
    );
    return {
      message:
        "Se o endereço puder ser utilizado, você receberá um link de confirmação.",
    };
  }
  @Public()
  @Post("email/confirm")
  @HttpCode(200)
  async confirm(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token =
      typeof body === "object" &&
      body !== null &&
      "token" in body &&
      typeof body.token === "string"
        ? body.token
        : "";
    const link =
      typeof body === "object" &&
      body !== null &&
      "link" in body &&
      body.link === true;
    const result = await this.auth.confirmEmail(
      token,
      fromNodeHeaders(req.headers),
      link,
    );
    cookies(result, res);
    return { authenticated: true };
  }
  @Public()
  @Post("google")
  @HttpCode(200)
  async google(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const result = await this.auth.google(fromNodeHeaders(req.headers), false);
    cookies(result.response, res);
    return { url: result.url };
  }
  @Public()
  @Get("engine/callback/google")
  async callback(@Req() req: Request, @Res() res: Response) {
    try {
      const result = await this.auth.googleCallback(
        req.originalUrl.split("?")[1] ?? "",
        fromNodeHeaders(req.headers),
      );
      cookies(result, res);
      const location = result.headers.get("location");
      if (
        !location ||
        new URL(location).origin !== this.auth.config.origin ||
        new URL(location).searchParams.has("error")
      )
        return res.redirect(`${this.auth.config.origin}/?authError=failed`);
      return res.redirect(this.auth.config.origin);
    } catch {
      return res.redirect(`${this.auth.config.origin}/?authError=failed`);
    }
  }
  @Post("link/google")
  @HttpCode(200)
  async linkGoogle(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.google(fromNodeHeaders(req.headers), true);
    cookies(result.response, res);
    return { url: result.url };
  }
  @Post("link/email")
  @HttpCode(202)
  async linkEmail(@Req() req: Request) {
    const headers = fromNodeHeaders(req.headers);
    const session = await this.auth.requireSession(headers, true);
    await this.auth.requestEmail(
      session.user.email,
      headers,
      req.ip ?? "unknown",
      true,
    );
    return {
      message:
        "Confirme o link enviado ao e-mail da sua conta para vincular este método.",
    };
  }
  @Get("methods") async methods(@Req() req: AuthenticatedRequest) {
    return this.auth.prisma.authIdentity.findMany({
      where: { userId: req.userId },
      select: { id: true, provider: true, verifiedEmail: true },
    });
  }
  @Delete("methods/:id") async unlink(
    @Param("id") id: string,
    @Req() req: Request,
  ) {
    await this.auth.unlink(id, fromNodeHeaders(req.headers));
    return { removed: true };
  }
  @Get("sessions") sessions(@Req() req: Request) {
    return this.auth.listSessions(fromNodeHeaders(req.headers));
  }
  @Delete("sessions/:id") async revoke(
    @Param("id") id: string,
    @Req() req: Request,
  ) {
    await this.auth.revoke(id, fromNodeHeaders(req.headers));
    return { revoked: true };
  }
  @Post("logout")
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    cookies(await this.auth.logout(fromNodeHeaders(req.headers)), res);
    return { authenticated: false };
  }
}

@Controller()
@UseFilters(AuthExceptionFilter)
export class IdentityController {
  constructor(private readonly auth: AuthService) {}
  @Get("me") async me(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader("Cache-Control", "no-store");
    return this.auth.prisma.user.findUniqueOrThrow({
      where: { id: req.userId },
      select: {
        id: true,
        email: true,
        timezone: true,
        locale: true,
        createdAt: true,
        firstLoginAt: true,
        lastLoginAt: true,
        onboardingCompletedAt: true,
      },
    });
  }
  @Get("projects/:id") async project(
    @Param("id") id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      )
    )
      throw new NotFoundException();
    const project = await this.auth.prisma.project.findFirst({
      where: { id, ownerId: req.userId },
      select: { id: true, title: true, status: true },
    });
    if (!project) throw new NotFoundException();
    return project;
  }
}
