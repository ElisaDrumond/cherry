import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { CalendarPocController } from "./calendar-poc.controller";
import { CalendarPocService } from "./calendar-poc.service";

@Module({
  imports: [AuthModule],
  controllers: [CalendarPocController],
  providers: [CalendarPocService],
})
export class CalendarPocModule {}
