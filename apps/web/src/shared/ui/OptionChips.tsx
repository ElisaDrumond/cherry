import type { ReactNode } from "react";

// A short list of options, all visible: native radios drawn as chips.
export function OptionChips<T extends string>({
  legend,
  name,
  value,
  options,
  disabled = false,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: { value: T; label: string; mark?: ReactNode }[];
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="cherry-options" disabled={disabled}>
      <legend className="cherry-label">{legend}</legend>
      <div className="cherry-chips">
        {options.map((option) => (
          <label className="cherry-chip" key={option.value}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.mark}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
