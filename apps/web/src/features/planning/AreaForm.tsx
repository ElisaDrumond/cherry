import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button } from "../../shared/ui/Button";
import { AreaColorPicker } from "./AreaColorPicker";
import type { Area, AreaFields } from "./areas-api";

type AreaFormProps = {
  area?: Area;
  pending: boolean;
  onSave: (fields: AreaFields) => void;
  onCancel: () => void;
};

export function AreaForm({ area, pending, onSave, onCancel }: AreaFormProps) {
  const [name, setName] = useState(area?.name ?? "");
  const [color, setColor] = useState(area?.color ?? "");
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
      <AreaColorPicker color={color} disabled={pending} onChange={setColor} />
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
