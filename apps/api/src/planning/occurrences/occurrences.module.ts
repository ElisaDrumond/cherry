import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { TasksModule } from "../tasks/tasks.module";
import { OccurrencesController } from "./occurrences.controller";
import { OccurrencesService } from "./occurrences.service";

@Module({
  imports: [DatabaseModule, TasksModule],
  controllers: [OccurrencesController],
  providers: [OccurrencesService],
})
export class OccurrencesModule {}
