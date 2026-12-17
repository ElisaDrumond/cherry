import { Injectable, SetMetadata } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { AuthService } from "./auth.service";

export const Public = () => SetMetadata("cherry:public", true);
export interface AuthenticatedRequest extends Request {
  userId: string;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    context
      .switchToHttp()
      .getResponse<{ setHeader(name: string, value: string): void }>()
      .setHeader("Cache-Control", "no-store");
    const headers = fromNodeHeaders(request.headers);
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method))
      this.auth.assertOrigin(headers);
    if (
      this.reflector.getAllAndOverride<boolean>("cherry:public", [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const session = await this.auth.requireSession(headers);
    request.userId = session.user.id;
    return true;
  }
}
