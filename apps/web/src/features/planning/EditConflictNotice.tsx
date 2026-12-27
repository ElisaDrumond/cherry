import { useLayoutEffect, useRef } from "react";
import { Button } from "../../shared/ui/Button";

export type ConflictRow = {
  label: string;
  /** Only when this person changed the field. */
  mine?: string;
  latest: string;
};

// Takes the place of the form buttons until the person decides.
export function EditConflictNotice({
  noun,
  rows,
  gone,
  pending,
  onKeepMine,
  onUseLatest,
  onClose,
}: {
  /** "Este projeto", "Este plano" or "Esta tarefa". */
  noun: string;
  rows: ConflictRow[];
  gone: boolean;
  pending: boolean;
  /** Missing when there is no change of this person to keep. */
  onKeepMine?: () => void;
  onUseLatest: () => void;
  onClose: () => void;
}) {
  const title = useRef<HTMLElement>(null);
  // The button in use has just left the screen.
  useLayoutEffect(() => title.current?.focus(), []);

  return (
    <div
      className="cherry-conflict"
      role="group"
      aria-labelledby="edit-conflict-title"
    >
      <strong id="edit-conflict-title" ref={title} tabIndex={-1}>
        {gone
          ? `${noun} não existe mais`
          : `${noun} mudou enquanto você editava`}
      </strong>
      {gone ? (
        <p>O registro foi excluído em outro lugar.</p>
      ) : (
        rows.length > 0 && (
          <dl>
            {rows.map(({ label, mine, latest }) => (
              <div key={label}>
                <dt>{label}</dt>
                {mine !== undefined && (
                  <dd>
                    <span className="cherry-muted">Sua alteração: </span>
                    <span>{mine}</span>
                  </dd>
                )}
                <dd>
                  <span className="cherry-muted">Versão atual: </span>
                  <span>{latest}</span>
                </dd>
              </div>
            ))}
          </dl>
        )
      )}
      <div className="cherry-conflict-actions">
        {gone ? (
          <Button onClick={onClose}>Fechar</Button>
        ) : (
          <>
            <Button
              variant="secondary"
              disabled={pending}
              onClick={onUseLatest}
            >
              Usar a versão atual
            </Button>
            {onKeepMine && (
              <Button busy={pending} onClick={onKeepMine}>
                Salvar minhas alterações
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
