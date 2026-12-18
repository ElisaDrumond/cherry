import {
  Body,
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
  projectId,
  readProjectCreate,
  readProjectPatch,
  readProjectQuery,
} from "./project-contract";
import { ProjectsService } from "./projects.service";

@Controller("projects")
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query() query: unknown) {
    return this.projects.list(request.userId, readProjectQuery(query));
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() body: unknown) {
    return this.projects.create(request.userId, readProjectCreate(body));
  }

  @Get(":id")
  get(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.projects.get(request.userId, projectId(id, true));
  }

  @Patch(":id")
  patch(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.projects.patch(
      request.userId,
      projectId(id),
      readProjectPatch(body),
    );
  }
}
