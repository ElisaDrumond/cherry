import { Button } from "../../../shared/ui/Button";
import { LoadState } from "../../../shared/ui/LoadState";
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
      <LoadState
        loading={state.loading && !state.page}
        error={state.loadError}
        rows={2}
        loadingLabel="Carregando tarefas…"
        onRetry={state.reload}
      />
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
