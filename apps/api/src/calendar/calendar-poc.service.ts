import process from "node:process";
import {
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { createCalendarAuthorization, runCalendarPoc } from "./calendar-poc";

@Injectable()
export class CalendarPocService {
  constructor(private readonly auth: AuthService) {}

  private config() {
    const clientId = process.env.CALENDAR_POC_CLIENT_ID;
    const clientSecret = process.env.CALENDAR_POC_CLIENT_SECRET;
    if (
      process.env.CALENDAR_POC_ENABLED !== "true" ||
      !["127.0.0.1", "localhost"].includes(
        new URL(this.auth.config.origin).hostname,
      ) ||
      !clientId ||
      !clientSecret ||
      clientId === this.auth.config.googleClientId
    )
      return null;
    return {
      clientId,
      clientSecret,
      redirectUri: `${this.auth.config.origin}/api/v1/calendar/poc/callback`,
    };
  }

  private async sessionKey(headers: Headers, fresh = false) {
    const session = await this.auth.requireSession(headers, fresh);
    return `calendar-poc-sync:${session.user.id}:${session.session.id}`;
  }

  async status(headers: Headers) {
    const key = await this.sessionKey(headers);
    const enabled = Boolean(this.config());
    const result = enabled
      ? await this.auth.storage.get(`${key}:result`)
      : null;
    return {
      enabled,
      result:
        result === "passed" ||
        result === "failed" ||
        result === "cleanup-required" ||
        result === "denied"
          ? result
          : null,
    };
  }

  async start(headers: Headers) {
    this.auth.assertOrigin(headers);
    const config = this.config();
    if (!config) throw new ServiceUnavailableException("CALENDAR_POC_DISABLED");
    const key = await this.sessionKey(headers, true);
    const count = await this.auth.storage.increment(`${key}:attempts`, 600);
    if (count > 3) throw new ForbiddenException("CALENDAR_POC_LIMIT");
    const intent = createCalendarAuthorization(config);
    await this.auth.storage.delete(`${key}:result`);
    await this.auth.storage.set(
      `${key}:state:${intent.state}`,
      intent.verifier,
      300,
    );
    return { url: intent.url };
  }

  async callback(params: URLSearchParams, headers: Headers) {
    const config = this.config();
    if (!config) throw new ServiceUnavailableException("CALENDAR_POC_DISABLED");
    const key = await this.sessionKey(headers);
    const state = params.get("state");
    if (!state || !/^[A-Za-z0-9_-]{43}$/.test(state))
      throw new UnauthorizedException("INVALID_CALENDAR_STATE");
    // Wrong sessions cannot consume another session's one-time authorization.
    const verifier = await this.auth.storage.getAndDelete(
      `${key}:state:${state}`,
    );
    if (!verifier || !/^[A-Za-z0-9_-]{43}$/.test(verifier))
      throw new UnauthorizedException("INVALID_CALENDAR_STATE");
    const code = params.get("code");
    const result = params.has("error")
      ? "denied"
      : code && code.length <= 4096
        ? await runCalendarPoc(config, code, verifier, fetch, (stage) => {
            Logger.warn(`Calendar POC failed at ${stage}.`, "CalendarPoc");
          })
        : "failed";
    // Keep only a short-lived sanitized outcome, never Google credentials.
    await this.auth.storage.set(`${key}:result`, result, 600);
  }
}
