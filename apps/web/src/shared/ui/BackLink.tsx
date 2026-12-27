import { Icon } from "./Icon";

export function BackLink({
  label,
  disabled = false,
  onClick,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="cherry-back"
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name="back" />
      <span>{label}</span>
    </button>
  );
}
