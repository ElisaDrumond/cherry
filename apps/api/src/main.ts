import "reflect-metadata";
import process from "node:process";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { parsePort } from "./port";
import {
  apiNotFound,
  apiSecurityHeaders,
} from "./security/api-security-headers";

async function bootstrap(): Promise<void> {
  const port = parsePort(process.env.API_PORT);
  const app = await NestFactory.create(AppModule, { abortOnError: false });
  try {
    app.use(apiSecurityHeaders);
    app.setGlobalPrefix("api/v1");
    app.enableShutdownHooks();
    await app.init();
    app.use(apiNotFound);
    await app.listen(port, "127.0.0.1");
  } catch (error) {
    try {
      await app.close();
    } catch {
      Logger.error("API startup cleanup failed.", "Bootstrap");
    }
    throw error;
  }
}

bootstrap().catch((error: unknown) => {
  Logger.error(
    error instanceof Error &&
      (error.message.startsWith("DATABASE_URL ") ||
        error.message.startsWith("Database connection failed."))
      ? error.message
      : "API startup failed. Check API_PORT (1–65535) and local port availability.",
    "Bootstrap",
  );
  process.exitCode = 1;
});
