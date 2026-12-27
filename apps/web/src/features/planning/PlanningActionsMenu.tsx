import { ActionsMenu } from "../../shared/ui/ActionsMenu";
import type { MenuItem } from "../../shared/ui/ActionsMenu";

export function PlanningActionsMenu({
  record,
  prefix,
  disabled,
  onEdit,
  onArchive,
  onDelete,
}: {
  record: { id: string; title: string; status: string };
  prefix: string;
  disabled: boolean;
  onEdit: () => void;
  onArchive: () => void;
  onDelete?: () => void;
}) {
  const archiveLabel = record.status === "ARCHIVED" ? "Restaurar" : "Arquivar";
  const items: MenuItem[] = [
    { label: "Editar", ariaLabel: `Editar ${record.title}`, onSelect: onEdit },
    {
      label: archiveLabel,
      ariaLabel: `${archiveLabel} ${record.title}`,
      onSelect: onArchive,
    },
  ];
  if (onDelete)
    items.push({
      label: "Excluir",
      ariaLabel: `Excluir ${record.title}`,
      onSelect: onDelete,
      tone: "danger",
    });
  return (
    <ActionsMenu
      id={`${prefix}-menu-${record.id}`}
      triggerId={`${prefix}-menu-trigger-${record.id}`}
      label={`Opções de ${record.title}`}
      menuLabel={`Ações de ${record.title}`}
      disabled={disabled}
      items={items}
    />
  );
}
