import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../shared/ui/Button";
import { ColorPicker } from "../../shared/ui/ColorPicker";
import type { Area, AreaFields } from "./areas-api";

type AreaFormProps = {
  area?: Area;
  pending: boolean;
  error: string;
  onSave: (fields: AreaFields) => void;
  onCancel: () => void;
};

export function AreaForm({
  area,
  pending,
  error,
  onSave,
  onCancel,
}: AreaFormProps) {
  const [name, setName] = useState(area?.name ?? "");
  const [color, setColor] = useState(area?.color ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    onSave({
      name: name.trim(),
      color: color || null,
    });
  }

  return (
    <form className="cherry-area-form" onSubmit={submit}>
      {error && (
        <p role="alert" className="cherry-feedback cherry-feedback--error">
          {error}
        </p>
      )}
      <label htmlFor="area-name">Nome</label>
      <input
        data-dialog-initial-focus
        id="area-name"
        className="cherry-input"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Ex.: Carreira"
        maxLength={120}
        required
        disabled={pending}
      />
      <ColorPicker
        prefix="area"
        legend="Escolher cor da área"
        color={color}
        disabled={pending}
        onChange={setColor}
      />
      <div className="cherry-modal-actions">
        <Button variant="secondary" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" busy={pending} disabled={!name.trim()}>
          Salvar área
        </Button>
      </div>
    </form>
  );
}
