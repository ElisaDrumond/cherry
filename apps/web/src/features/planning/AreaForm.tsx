import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../shared/ui/Button";
import type { Area, AreaFields } from "./areas-api";

const palette = [
  ["#861F38", "Morello"],
  ["#C98E9B", "Rosa"],
  ["#CB9165", "Terracota"],
  ["#D4BB76", "Dourado"],
  ["#819783", "Sálvia"],
  ["#709B9E", "Azul"],
  ["#8E93AD", "Lavanda"],
  ["#A88DAF", "Lilás"],
];

type AreaFormProps = {
  area?: Area;
  pending: boolean;
  onSave: (fields: AreaFields) => void;
  onCancel: () => void;
};

export function AreaForm({ area, pending, onSave, onCancel }: AreaFormProps) {
  const [name, setName] = useState(area?.name ?? "");
  const [color, setColor] = useState(area?.color ?? "");
  const [position, setPosition] = useState(String(area?.position ?? 0));
  const nameInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    nameInput.current?.focus();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    onSave({
      name: name.trim(),
      color: color || null,
      position: Number(position),
    });
  }

  return (
    <form className="cherry-area-form" onSubmit={submit}>
      <h3 className="cherry-subheading">
        {area ? "Editar área" : "Nova área"}
      </h3>
      <label htmlFor="area-name">Nome</label>
      <input
        ref={nameInput}
        id="area-name"
        className="cherry-input"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Ex.: Carreira"
        maxLength={120}
        required
        disabled={pending}
      />
      <div className="cherry-area-fields">
        <div className="cherry-area-field">
          <label htmlFor="area-color">Cor (opcional)</label>
          <select
            id="area-color"
            className="cherry-input"
            value={color}
            disabled={pending}
            onChange={(event) => setColor(event.target.value)}
          >
            <option value="">Sem cor</option>
            {area?.color &&
              !palette.some(([value]) => value === area.color) && (
                <option value={area.color}>Cor atual ({area.color})</option>
              )}
            {palette.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="cherry-area-field">
          <label htmlFor="area-position">Posição</label>
          <input
            id="area-position"
            className="cherry-input"
            type="number"
            min={0}
            max={2147483647}
            step={1}
            value={position}
            onChange={(event) => setPosition(event.target.value)}
            required
            disabled={pending}
          />
        </div>
      </div>
      <div className="cherry-area-actions">
        <Button type="submit" busy={pending} disabled={!name.trim()}>
          Salvar área
        </Button>
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
