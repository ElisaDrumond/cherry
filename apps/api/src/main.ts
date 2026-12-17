import "reflect-metadata";
import process from "node:process";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { parsePort } from "./port";

async function bootstrap(): Promise<void> {
  const port = parsePort(process.env.API_PORT);
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api/v1");
  app.enableShutdownHooks();
  await app.listen(port, "127.0.0.1");
}

bootstrap().catch(() => {
  Logger.error(
    "API startup failed. Check API_PORT (1–65535) and local port availability.",
    "Bootstrap",
  );
  process.exitCode = 1;
});
