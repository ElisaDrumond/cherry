import { PlanningActionsMenu } from "./PlanningActionsMenu";
import type { Area } from "./areas-api";

export function AreaActionsMenu({
  area,
  ...props
}: {
  area: Area;
  disabled: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  return (
    <PlanningActionsMenu
      record={{
        id: area.id,
        title: area.name,
        status: area.archivedAt ? "ARCHIVED" : "ACTIVE",
      }}
      prefix="area"
      {...props}
    />
  );
}
