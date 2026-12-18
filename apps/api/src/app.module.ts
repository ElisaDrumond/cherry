import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { AreasModule } from "./planning/areas/areas.module";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./auth/auth.module";
import { CalendarPocModule } from "./calendar/calendar-poc.module";

@Module({
  imports: [DatabaseModule, AuthModule, CalendarPocModule, AreasModule],
  controllers: [HealthController],
})
export class AppModule {}
