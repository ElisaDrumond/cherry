import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller";
import { AreasModule } from "./planning/areas/areas.module";
import { ProjectsModule } from "./planning/projects/projects.module";
import { ActionPlansModule } from "./planning/action-plans/action-plans.module";
import { TasksModule } from "./planning/tasks/tasks.module";
import { OccurrencesModule } from "./planning/occurrences/occurrences.module";
import { DatabaseModule } from "./database/database.module";
import { AuthModule } from "./auth/auth.module";
import { CalendarPocModule } from "./calendar/calendar-poc.module";

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    CalendarPocModule,
    AreasModule,
    ProjectsModule,
    ActionPlansModule,
    TasksModule,
    OccurrencesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
