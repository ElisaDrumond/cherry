import { useRef, useState } from "react";
import { Button } from "../../shared/ui/Button";
import { AreaForm } from "./AreaForm";
import type { Area, AreaFields, AreaState } from "./areas-api";
import { useAreas } from "./useAreas";

export function AreasPanel({ onSessionEnded }: { onSessionEnded: () => void }) {
  const state = useAreas(onSessionEnded);
  const [editing, setEditing] = useState<Area | "new" | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const disabled = state.pending || state.loading;

  function closeForm() {
    setEditing(null);
    title.current?.focus();
  }

  async function save(fields: AreaFields) {
    const area = editing === "new" ? undefined : (editing ?? undefined);
    if (await state.save(fields, area)) closeForm();
  }

  return (
    <section
      id="planning-areas"
      aria-labelledby="planning-areas-title"
      className="cherry-panel cherry-areas"
    >
      <div className="cherry-account-header">
        <div>
          <p className="cherry-eyebrow cherry-muted">Planejamento</p>
          <h2
            ref={title}
            tabIndex={-1}
            className="cherry-subheading"
            id="planning-areas-title"
          >
            Áreas
          </h2>
          <p className="cherry-muted">
            Organize seus projetos nas áreas da sua vida.
          </p>
        </div>
        <Button
          disabled={state.pending || editing !== null}
          onClick={() => setEditing("new")}
        >
          Nova área
        </Button>
      </div>

      {editing !== null && (
        <AreaForm
          key={editing === "new" ? "new" : `${editing.id}:${editing.version}`}
          area={editing === "new" ? undefined : editing}
          pending={state.pending}
          onSave={(fields) => void save(fields)}
          onCancel={closeForm}
        />
      )}

      <p role="status" className="cherry-feedback">
        {state.notice}
      </p>
      {state.mutationError && (
        <p role="alert" className="cherry-feedback cherry-feedback--error">
          {state.mutationError}
        </p>
      )}

      <div className="cherry-area-filter">
        <label htmlFor="area-filter">Exibir</label>
        <select
          id="area-filter"
          value={state.filter}
          className="cherry-input"
          disabled={state.pending}
          onChange={(event) => {
            setEditing(null);
            state.changeFilter(event.target.value as AreaState);
          }}
        >
          <option value="active">Áreas ativas</option>
          <option value="archived">Áreas arquivadas</option>
          <option value="all">Todas as áreas</option>
        </select>
      </div>

      <div aria-busy={state.loading}>
        {state.loading && <p role="status">Carregando áreas…</p>}
        {state.loadError && (
          <div className="cherry-area-field">
            <p role="alert" className="cherry-feedback cherry-feedback--error">
              {state.loadError}
            </p>
            <Button variant="secondary" onClick={state.reload}>
              Tentar novamente
            </Button>
          </div>
        )}
        {state.page?.items.length === 0 && (
          <p className="cherry-muted">
            {state.filter === "archived"
              ? "Nenhuma área arquivada."
              : "Nenhuma área por aqui ainda."}
          </p>
        )}
        <ul className="cherry-areas-list">
          {state.page?.items.map((area) => (
            <li className="cherry-record cherry-area-record" key={area.id}>
              <div>
                <div className="cherry-area-name">
                  <span
                    aria-hidden="true"
                    className="cherry-area-marker"
                    style={{ backgroundColor: area.color ?? undefined }}
                  />
                  <strong>{area.name}</strong>
                </div>
                <p className="cherry-muted">
                  {area.archivedAt ? "Arquivada" : "Ativa"}
                </p>
              </div>
              <div className="cherry-area-actions">
                <Button
                  variant="secondary"
                  aria-label={`Editar ${area.name}`}
                  disabled={disabled || editing !== null}
                  onClick={() => setEditing(area)}
                >
                  Editar
                </Button>
                <Button
                  variant="secondary"
                  aria-label={`${area.archivedAt ? "Restaurar" : "Arquivar"} ${area.name}`}
                  disabled={disabled || editing !== null}
                  onClick={() => void state.archive(area)}
                >
                  {area.archivedAt ? "Restaurar" : "Arquivar"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
        {(state.hasPrevious || state.page?.nextCursor) && (
          <div className="cherry-area-actions">
            <Button
              variant="secondary"
              disabled={disabled || !state.hasPrevious}
              onClick={state.previous}
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              disabled={disabled || !state.page?.nextCursor}
              onClick={state.next}
            >
              Próxima
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
