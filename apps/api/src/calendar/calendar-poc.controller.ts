import {
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  Res,
  UseFilters,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { AuthExceptionFilter } from "../auth/auth.filter";
import { AuthService } from "../auth/auth.service";
import { CalendarPocService } from "./calendar-poc.service";

@Controller("calendar/poc")
@UseFilters(AuthExceptionFilter)
export class CalendarPocController {
  constructor(
    private readonly poc: CalendarPocService,
    private readonly auth: AuthService,
  ) {}

  @Get()
  status(@Req() req: Request) {
    return this.poc.status(fromNodeHeaders(req.headers));
  }

  @Post("start")
  @HttpCode(200)
  start(@Req() req: Request) {
    return this.poc.start(fromNodeHeaders(req.headers));
  }

  @Get("callback")
  async callback(@Req() req: Request, @Res() res: Response) {
    res.setHeader("Referrer-Policy", "no-referrer");
    await this.poc.callback(
      new URLSearchParams(req.originalUrl.split("?")[1] ?? ""),
      fromNodeHeaders(req.headers),
    );
    return res.redirect(`${this.auth.config.origin}/#calendar-poc`);
  }
}
