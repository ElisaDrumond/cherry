import { Controller, Get } from "@nestjs/common";
import { Public } from "./auth/auth.guard";

@Controller("health")
export class HealthController {
  @Get()
  @Public()
  getHealth(): { status: "ok" } {
    return { status: "ok" };
  }
}
