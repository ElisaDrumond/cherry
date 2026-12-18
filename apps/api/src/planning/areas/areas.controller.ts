import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { AuthenticatedRequest } from "../../auth/auth.guard";
import {
  areaId,
  readAreaCreate,
  readAreaDelete,
  readAreaPatch,
  readAreaMove,
  readAreaQuery,
} from "./area-contract";
import { AreasService } from "./areas.service";

@Controller("areas")
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query() query: unknown) {
    return this.areas.list(request.userId, readAreaQuery(query));
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.areas.create(request.userId, readAreaCreate(body));
  }

  @Get(":id")
  get(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.areas.get(request.userId, areaId(id));
  }

  @Patch("order")
  move(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.areas.move(request.userId, readAreaMove(body));
  }

  @Delete(":id")
  remove(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.areas.remove(request.userId, areaId(id), readAreaDelete(body));
  }

  @Patch(":id")
  patch(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.areas.patch(request.userId, areaId(id), readAreaPatch(body));
  }
}
