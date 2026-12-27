import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Req,
} from "@nestjs/common";
import type { AuthenticatedRequest } from "../../auth/auth.guard";
import {
  occurrenceId,
  readChecklistMark,
  readOccurrencePatch,
  readOccurrenceQuery,
} from "./occurrence-contract";
import { OccurrencesService } from "./occurrences.service";

@Controller("occurrences")
export class OccurrencesController {
  constructor(private readonly occurrences: OccurrencesService) {}

  @Get()
  list(@Req() request: AuthenticatedRequest, @Query() query: unknown) {
    return this.occurrences.list(request.userId, readOccurrenceQuery(query));
  }

  @Get(":id")
  get(@Req() request: AuthenticatedRequest, @Param("id") id: string) {
    return this.occurrences.get(request.userId, occurrenceId(id));
  }

  @Patch(":id")
  patch(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.occurrences.patch(
      request.userId,
      occurrenceId(id),
      readOccurrencePatch(body),
    );
  }

  @Patch(":id/checklist/:itemId")
  mark(
    @Req() request: AuthenticatedRequest,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
    @Body() body: unknown,
  ) {
    return this.occurrences.mark(
      request.userId,
      occurrenceId(id),
      occurrenceId(itemId),
      readChecklistMark(body),
    );
  }
}
