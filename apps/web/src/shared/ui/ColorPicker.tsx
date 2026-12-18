import { useState } from "react";

const PALETTE = [
  ["#861F38", "Morello"],
  ["#B84A72", "Framboesa"],
  ["#C98E9B", "Rosa"],
  ["#D66D5C", "Coral"],
  ["#CB9165", "Terracota"],
  ["#BA7547", "Cobre"],
  ["#D4BB76", "Dourado"],
  ["#BDA347", "Mostarda"],
  ["#819783", "Sálvia"],
  ["#527D52", "Floresta"],
  ["#3A887B", "Jade"],
  ["#709B9E", "Azul"],
  ["#4688BA", "Céu"],
  ["#586CB2", "Índigo"],
  ["#8E93AD", "Lavanda"],
  ["#A88DAF", "Lilás"],
  ["#80579A", "Ameixa"],
  ["#8C7674", "Taupe"],
  ["#686B72", "Grafite"],
  ["#A7A29B", "Pedra"],
];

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
  const selected = PALETTE.find(([value]) => value === color);
  const label = selected?.[1] ?? (color || emptyLabel);

  return (
    <div
      className="cherry-area-field cherry-color-picker"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          event.currentTarget.querySelector("button")?.focus();
        }
      }}
    >
      <label htmlFor={`${prefix}-color`}>Cor (opcional)</label>
      <button
        id={`${prefix}-color`}
        type="button"
        className="cherry-input cherry-color-trigger"
        disabled={disabled}
        aria-label={`Cor (opcional): ${label}`}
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
        <span className="cherry-color-chevron" aria-hidden="true">
          {open ? "⌃" : "⌄"}
        </span>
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
        <div className="cherry-color-extra">
          <label className="cherry-color-none">
            <input
              type="radio"
              name={`${prefix}-color-choice`}
              value=""
              checked={!color}
              onChange={() => onChange("")}
            />
            {emptyLabel}
          </label>
          <label className="cherry-color-custom">
            <input
              type="color"
              value={color || "#861F38"}
              onChange={(event) => onChange(event.target.value.toUpperCase())}
            />
            Personalizada
          </label>
        </div>
      </fieldset>
    </div>
  );
}
