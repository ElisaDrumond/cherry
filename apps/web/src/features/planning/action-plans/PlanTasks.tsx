import { Button } from "../../../shared/ui/Button";
import { Snackbar } from "../../../shared/ui/Snackbar";
import { TaskList } from "../tasks/TaskList";
import { useTaskActions } from "../tasks/useTaskActions";
import { useTasks } from "../tasks/useTasks";
import type { ActionPlan } from "./action-plans-api";

// The first page of tasks of an expanded plan; the plan screen has them all.
export function PlanTasks({
  plan,
  timezone,
  readOnly,
  busy,
  onOpenPlan,
  onSessionEnded,
  onNotice,
}: {
  plan: ActionPlan;
  timezone: string;
  readOnly: boolean;
  busy: boolean;
  onOpenPlan: () => void;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
}) {
  const state = useTasks(plan.id, onSessionEnded, onNotice);
  const actions = useTaskActions(state, {
    busy,
    fallbackFocusId: `plan-toggle-${plan.id}`,
  });
  return (
    <div aria-busy={state.loading}>
      {!actions.modal && !actions.opened && (
        <Snackbar
          tone="error"
          message={state.error}
          onDismiss={state.clearError}
        />
      )}
      {state.loading && !state.page && (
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
      <TaskList
        state={state}
        actions={actions}
        label={`Tarefas de ${plan.title}`}
        planTitle={plan.title}
        timezone={timezone}
        readOnly={readOnly}
      />
      {state.page?.nextCursor && (
        <Button
          variant="quiet"
          aria-label={`Ver todas as tarefas de ${plan.title}`}
          disabled={actions.disabled}
          onClick={onOpenPlan}
        >
          Ver todas as tarefas
        </Button>
      )}
    </div>
  );
}
