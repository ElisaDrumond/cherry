import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./auth/auth.module";
import { CalendarPocModule } from "./calendar/calendar-poc.module";

@Module({
  imports: [DatabaseModule, AuthModule, CalendarPocModule],
  controllers: [HealthController],
})
export class AppModule {}
