import { OptionChips } from "../../../shared/ui/OptionChips";
import { isPriority, PRIORITY_LABELS } from "./projects-api";

function PriorityDot({ value }: { value: string }) {
  return (
    <span
      className="cherry-priority-dot"
      data-priority={isPriority(value) ? value : ""}
      aria-hidden="true"
    />
  );
}

export function ProjectPriorityTag({ value }: { value: string }) {
  return (
    <span
      className="cherry-project-priority"
      data-priority={isPriority(value) ? value : ""}
    >
      <PriorityDot value={value} />
      {isPriority(value) ? PRIORITY_LABELS[value] : value || "Sem prioridade"}
    </span>
  );
}

export function PriorityChips({
  prefix,
  value,
  disabled,
  onChange,
}: {
  prefix: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  // A value from before the current list stays on offer while it is selected.
  const old = value && !isPriority(value) ? [value] : [];
  return (
    <OptionChips
      legend="Prioridade"
      name={`${prefix}-priority`}
      value={value}
      disabled={disabled}
      options={[
        { value: "", label: "Sem prioridade" },
        ...Object.entries(PRIORITY_LABELS).map(([priority, label]) => ({
          value: priority,
          label,
          mark: <PriorityDot value={priority} />,
        })),
        ...old.map((priority) => ({
          value: priority,
          label: `Valor anterior (${priority})`,
        })),
      ]}
      onChange={onChange}
    />
  );
}
