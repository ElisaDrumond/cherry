import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { ActionPlansController } from "./action-plans.controller";
import { ActionPlansService } from "./action-plans.service";

@Module({
  imports: [DatabaseModule],
  controllers: [ActionPlansController],
  providers: [ActionPlansService],
})
export class ActionPlansModule {}
