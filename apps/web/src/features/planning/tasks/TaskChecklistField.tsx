import { useEffect, useState } from "react";
import { Button } from "../../../shared/ui/Button";
import { Icon } from "../../../shared/ui/Icon";

export type ChecklistDraft = { key: string; id?: string; label: string };

const MAX_ITEMS = 50;

export function TaskChecklistField({
  items,
  disabled,
  onChange,
}: {
  items: ChecklistDraft[];
  disabled: boolean;
  onChange: (items: ChecklistDraft[]) => void;
}) {
  const [focus, setFocus] = useState<{ id: string } | null>(null);

  useEffect(() => {
    if (focus) document.getElementById(focus.id)?.focus();
  }, [focus]);

  function add() {
    if (items.length >= MAX_ITEMS) return;
    const key = crypto.randomUUID();
    onChange([...items, { key, label: "" }]);
    setFocus({ id: `task-checklist-${key}` });
  }

  function move(index: number, offset: -1 | 1) {
    const item = items[index];
    if (!item) return;
    const next = items.filter((other) => other !== item);
    next.splice(index + offset, 0, item);
    onChange(next);
    setFocus({ id: `task-checklist-${item.key}` });
  }

  function remove(index: number) {
    onChange(items.filter((_, position) => position !== index));
    setFocus({ id: "task-checklist-add" });
  }

  return (
    <fieldset className="cherry-task-checklist" disabled={disabled}>
      <legend className="cherry-label">Checklist</legend>
      {items.length > 0 && (
        <ol>
          {items.map((item, index) => {
            const name = item.label.trim() || `item ${index + 1}`;
            return (
              <li key={item.key}>
                <input
                  id={`task-checklist-${item.key}`}
                  className="cherry-input"
                  aria-label={`Item ${index + 1} do checklist`}
                  value={item.label}
                  maxLength={200}
                  required={Boolean(item.id)}
                  onChange={(event) =>
                    onChange(
                      items.map((other) =>
                        other === item
                          ? { ...item, label: event.target.value }
                          : other,
                      ),
                    )
                  }
                  onKeyDown={(event) => {
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    add();
                  }}
                />
                <button
                  type="button"
                  aria-label={`Mover ${name} para cima`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <Icon name="up" />
                </button>
                <button
                  type="button"
                  aria-label={`Mover ${name} para baixo`}
                  disabled={index === items.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <Icon name="down" />
                </button>
                <button
                  type="button"
                  aria-label={`Remover ${name}`}
                  onClick={() => remove(index)}
                >
                  <Icon name="close" />
                </button>
              </li>
            );
          })}
        </ol>
      )}
      <Button
        id="task-checklist-add"
        variant="quiet"
        disabled={disabled || items.length >= MAX_ITEMS}
        onClick={add}
      >
        <Icon name="plus" />
        Adicionar item
      </Button>
    </fieldset>
  );
}
