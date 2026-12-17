import { Catch, HttpException, Logger } from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";

// Provider/Prisma error objects can include profiles and query parameters.
@Catch()
export class AuthExceptionFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      response.status(error.getStatus()).json(error.getResponse());
      return;
    }
    Logger.error("Authentication request failed.", "Authentication");
    response
      .status(500)
      .json({ statusCode: 500, message: "Internal server error" });
  }
}
