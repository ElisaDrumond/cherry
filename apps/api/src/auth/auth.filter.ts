import { STATUS_CODES } from "node:http";
import { Catch, HttpException, Logger } from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";

// Provider/Prisma error objects can include profiles and query parameters.
@Catch()
export class AuthExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      const statusCode = error.getStatus();
      // Framework errors can include raw paths, invalid JSON or provider data.
      // Keep only the status and explicitly approved application error codes.
      const payload = error.getResponse();
      const message =
        typeof payload === "object" && "message" in payload
          ? payload.message
          : payload;
      const safeCodes = new Set([
        "INVALID_EMAIL",
        "INVALID_CONFIRMATION",
        "INVALID_OR_EXPIRED_LINK",
        "INVALID_ORIGIN",
        "REAUTHENTICATION_REQUIRED",
        "LINK_EMAIL_MUST_MATCH_ACCOUNT",
        "GOOGLE_NOT_CONFIGURED",
        "GOOGLE_START_FAILED",
        "LAST_METHOD_REQUIRED",
        "CALENDAR_POC_DISABLED",
        "CALENDAR_POC_LIMIT",
        "INVALID_CALENDAR_STATE",
        "PLAN_HAS_TASKS",
        "CHECKLIST_ITEM_HAS_HISTORY",
        "INVALID_OCCURRENCE_TRANSITION",
        "OCCURRENCE_CLOSED",
        "RECURRENCE_WITHOUT_DATES",
      ]);
      response.status(statusCode).json({
        statusCode,
        message:
          typeof message === "string" && safeCodes.has(message)
            ? message
            : (STATUS_CODES[statusCode] ?? "Request failed"),
      });
      return;
    }
    Logger.error("API request failed.", "API");
    response
      .status(500)
      .json({ statusCode: 500, message: "Internal server error" });
  }
}
