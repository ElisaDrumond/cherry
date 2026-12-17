import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { AuthExceptionFilter } from "./auth.filter";
import { DatabaseModule } from "../database/database.module";
import { readAuthConfig } from "./auth.config";
import { AuthController, IdentityController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import {
  AUTH_CONFIG,
  AUTH_EMAIL_SENDER,
  AuthService,
  smtpSender,
} from "./auth.service";
import type { AuthConfig } from "./auth.config";

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController, IdentityController],
  providers: [
    { provide: AUTH_CONFIG, useFactory: readAuthConfig },
    {
      provide: AUTH_EMAIL_SENDER,
      inject: [AUTH_CONFIG],
      useFactory: (config: AuthConfig) => smtpSender(config),
    },
    AuthService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_FILTER, useClass: AuthExceptionFilter },
  ],
  exports: [AuthService],
})
export class AuthModule {}
