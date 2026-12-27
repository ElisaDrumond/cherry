import { Button } from "../../../shared/ui/Button";
import { StatusGlyph } from "../../../shared/ui/StatusGlyph";
import { OCCURRENCE_TONES } from "../status-tone";
import { taskStatusLabel } from "../tasks/task-labels";
import { useTasks } from "../tasks/useTasks";
import type { ActionPlan } from "./action-plans-api";

// The first page of tasks of an expanded plan; the plan screen has them all.
export function PlanTasks({
  plan,
  onOpenPlan,
  onSessionEnded,
  onNotice,
}: {
  plan: ActionPlan;
  onOpenPlan: () => void;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
}) {
  const state = useTasks(plan.id, onSessionEnded, onNotice);
  return (
    <div aria-busy={state.loading}>
      {state.loading && (
        <p role="status" className="cherry-muted">
          Carregando tarefas…
        </p>
      )}
      {state.loadError && (
        <div className="cherry-area-field">
          <p role="alert" className="cherry-muted">
            {state.loadError}
          </p>
          <Button variant="secondary" onClick={state.reload}>
            Tentar novamente
          </Button>
        </div>
      )}
      {state.page?.items.length === 0 && (
        <p className="cherry-muted">Nenhuma tarefa neste plano ainda.</p>
      )}
      {state.page && state.page.items.length > 0 && (
        <ul aria-label={`Tarefas de ${plan.title}`}>
          {state.page.items.map((task) => (
            <li key={task.id} className="cherry-task-row">
              <StatusGlyph
                tone={
                  task.occurrence
                    ? OCCURRENCE_TONES[task.occurrence.status]
                    : "open"
                }
              />
              <span>{task.title}</span>
              <span className="cherry-state">{taskStatusLabel(task)}</span>
            </li>
          ))}
        </ul>
      )}
      {state.page?.nextCursor && (
        <Button
          variant="quiet"
          aria-label={`Ver todas as tarefas de ${plan.title}`}
          onClick={onOpenPlan}
        >
          Ver todas as tarefas
        </Button>
      )}
    </div>
  );
}
