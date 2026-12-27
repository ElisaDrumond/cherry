import { useState } from "react";
import { ColorPicker } from "../../shared/ui/ColorPicker";
import { FormDialog } from "../../shared/ui/FormDialog";
import { useDirty } from "../../shared/ui/useDirty";
import type { Area, AreaFields } from "./areas-api";

export function AreaForm({
  area,
  pending,
  error,
  onSave,
  onCancel,
}: {
  area?: Area;
  pending: boolean;
  error: string;
  onSave: (fields: AreaFields) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(area?.name ?? "");
  const [color, setColor] = useState(area?.color ?? "");
  const fields: AreaFields = { name: name.trim(), color: color || null };

  return (
    <FormDialog
      title={area ? "Editar área" : "Nova área"}
      titleId="area-form-title"
      dirty={useDirty(fields)}
      pending={pending}
      canSubmit={fields.name !== ""}
      submitLabel="Salvar área"
      error={error}
      onSubmit={() => onSave(fields)}
      onClose={onCancel}
    >
      <div>
        <label className="cherry-label" htmlFor="area-name">
          Nome (obrigatório)
        </label>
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
      </div>
      <ColorPicker
        prefix="area"
        legend="Escolher cor da área"
        color={color}
        disabled={pending}
        onChange={setColor}
      />
    </FormDialog>
  );
}
