import {
  Body,
  Delete,
  BadRequestException,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { AuthenticatedRequest } from "../../auth/auth.guard";
import {
  actionPlanId,
  readActionPlanCreate,
  readActionPlanMove,
  readActionPlanPatch,
  readActionPlanQuery,
} from "./action-plan-contract";
import { ActionPlansService } from "./action-plans.service";

@Controller()
export class ActionPlansController {
  constructor(private readonly plans: ActionPlansService) {}

  @Get("projects/:projectId/plans")
  list(
    @Req() request: AuthenticatedRequest,
    @Param("projectId") id: string,
    @Query() query: unknown,
  ) {
    const projectId = actionPlanId(id);
    return this.plans.list(
      request.userId,
      projectId,
      readActionPlanQuery(query, projectId),
    );
  }

  @Post("projects/:projectId/plans")
  create(
    @Req() request: AuthenticatedRequest,
    @Param("projectId") id: string,
    @Body() body: unknown,
  ) {
    return this.plans.create(
      request.userId,
      actionPlanId(id),
      readActionPlanCreate(body),
    );
  }

  @Patch("projects/:projectId/plans/order")
  move(
    @Req() request: AuthenticatedRequest,
    @Param("projectId") id: string,
    @Body() body: unknown,
  ) {
    return this.plans.move(
      request.userId,
      actionPlanId(id),
      readActionPlanMove(body),
    );
  }

  @Get("plans/:id")
  get(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.plans.get(request.userId, actionPlanId(id));
  }

  @Delete("plans/:id")
  remove(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Query("version") raw: string,
  ) {
    const version = Number(raw);
    if (
      typeof raw !== "string" ||
      !/^\d+$/.test(raw) ||
      !Number.isInteger(version) ||
      version < 1 ||
      version > 2147483647
    )
      throw new BadRequestException("Versão inválida.");
    return this.plans.remove(request.userId, actionPlanId(id), version);
  }

  @Patch("plans/:id")
  patch(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.plans.patch(
      request.userId,
      actionPlanId(id),
      readActionPlanPatch(body),
    );
  }
}
