import { useState } from "react";
import { colorName, PALETTE } from "./color-palette";
import { Icon } from "./Icon";

type ColorPickerProps = {
  prefix: string;
  legend: string;
  emptyLabel?: string;
  emptyColor?: string | null;
  color: string;
  disabled: boolean;
  onChange: (color: string) => void;
};

export function ColorPicker({
  prefix,
  legend,
  emptyLabel = "Sem cor",
  emptyColor,
  color,
  disabled,
  onChange,
}: ColorPickerProps) {
  const [open, setOpen] = useState(false);
  const label = color ? colorName(color) : emptyLabel;

  return (
    <div
      className="cherry-color-picker"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          event.currentTarget.querySelector("button")?.focus();
        }
      }}
    >
      <label className="cherry-label" htmlFor={`${prefix}-color`}>
        Cor
      </label>
      <button
        id={`${prefix}-color`}
        type="button"
        className="cherry-input cherry-color-trigger"
        disabled={disabled}
        aria-label={`Cor: ${label}`}
        aria-expanded={open}
        aria-controls={`${prefix}-color-options`}
        onClick={() => setOpen(!open)}
      >
        <span
          aria-hidden="true"
          className="cherry-color-dot"
          style={{ backgroundColor: color || emptyColor || undefined }}
        />
        <span>{label}</span>
        <Icon name="chevron" />
      </button>
      <fieldset
        id={`${prefix}-color-options`}
        className="cherry-color-options"
        hidden={!open}
        disabled={disabled}
      >
        <legend className="sr-only">{legend}</legend>
        <div className="cherry-color-grid">
          {PALETTE.map(([value, name]) => (
            <label className="cherry-color-choice" key={value} title={name}>
              <input
                type="radio"
                name={`${prefix}-color-choice`}
                value={value}
                checked={color === value}
                onChange={() => onChange(value)}
                aria-label={name}
              />
              <span
                className="cherry-color-dot"
                style={{ backgroundColor: value }}
                aria-hidden="true"
              >
                {color === value && <span>✓</span>}
              </span>
            </label>
          ))}
        </div>
        <div className="cherry-chips">
          <label className="cherry-chip">
            <input
              type="radio"
              name={`${prefix}-color-choice`}
              value=""
              checked={!color}
              onChange={() => onChange("")}
            />
            {emptyLabel}
          </label>
          <label className="cherry-chip cherry-chip--color">
            Cor personalizada
            <input
              type="color"
              value={color || "#861F38"}
              onChange={(event) => onChange(event.target.value.toUpperCase())}
            />
          </label>
        </div>
      </fieldset>
    </div>
  );
}
