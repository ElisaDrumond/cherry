import { OptionChips } from "../../../shared/ui/OptionChips";
import { StatusGlyph } from "../../../shared/ui/StatusGlyph";
import { PROJECT_TONES } from "../status-tone";
import { STATUS_LABELS } from "./projects-api";
import type { ProjectStatus } from "./projects-api";

export function StatusChips({
  name,
  statuses,
  value,
  disabled,
  onChange,
}: {
  name: string;
  statuses: readonly ProjectStatus[];
  /** Empty while nothing was chosen, as when restoring. */
  value: ProjectStatus | "";
  disabled: boolean;
  onChange: (value: ProjectStatus) => void;
}) {
  return (
    <OptionChips<ProjectStatus | "">
      legend="Status"
      name={name}
      value={value}
      disabled={disabled}
      options={statuses.map((status) => ({
        value: status,
        label: STATUS_LABELS[status],
        mark: <StatusGlyph tone={PROJECT_TONES[status]} />,
      }))}
      onChange={(status) => {
        if (status) onChange(status);
      }}
    />
  );
}
