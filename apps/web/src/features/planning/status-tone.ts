import type { GlyphTone } from "../../shared/ui/StatusGlyph";
import type { ProjectStatus } from "./projects/projects-api";
import type { OccurrenceStatus } from "./tasks/tasks-api";

export const PROJECT_TONES: Record<ProjectStatus, GlyphTone> = {
  PLANNED: "open",
  ACTIVE: "progress",
  PAUSED: "paused",
  COMPLETED: "done",
  ARCHIVED: "open",
};

export const OCCURRENCE_TONES: Record<OccurrenceStatus, GlyphTone> = {
  TODO: "open",
  IN_PROGRESS: "progress",
  DONE: "done",
  CANCELLED: "cancelled",
};
