import { useRef } from "react";
import { Button } from "../../../shared/ui/Button";
import { useTaskDrafts } from "./task-drafts";

// Only a name is needed; the rest can be filled in later or in the full form.
export function QuickCapture({
  scope,
  pending,
  error,
  onEdit,
  onAdd,
  onDetails,
  onClose,
  onDiscard,
}: {
  scope: string;
  pending: boolean;
  error: string;
  onEdit: () => void;
  onAdd: (title: string) => Promise<boolean>;
  onDetails: (title: string) => void;
  onClose: () => void;
  onDiscard: () => void;
}) {
  const drafts = useTaskDrafts();
  const draft = drafts.read(scope);
  const field = useRef<HTMLInputElement>(null);
  const errorId = `quick-task-error-${scope}`;

  async function add() {
    field.current?.focus();
    const title = draft.trim();
    if (!title || pending) return;
    if (await onAdd(title)) drafts.write(scope, "");
  }

  return (
    <form
      className="cherry-quick-capture"
      onSubmit={(event) => {
        event.preventDefault();
        void add();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
    >
      <input
        ref={field}
        autoFocus
        className="cherry-input"
        aria-label="Nome da tarefa"
        aria-describedby={error ? errorId : undefined}
        placeholder="Ex.: Marcar aula experimental"
        maxLength={120}
        value={draft}
        // Not disabled: the field keeps focus while the task is saved.
        readOnly={pending}
        onChange={(event) => {
          onEdit();
          drafts.write(scope, event.target.value);
        }}
      />
      <Button type="submit" busy={pending}>
        Adicionar
      </Button>
      <Button
        id={`quick-task-details-${scope}`}
        variant="secondary"
        disabled={pending}
        onClick={() => onDetails(draft)}
      >
        Mais detalhes
      </Button>
      <Button variant="quiet" disabled={pending} onClick={onDiscard}>
        {draft.trim() ? "Descartar rascunho" : "Cancelar"}
      </Button>
      {error && (
        <p id={errorId} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
