import { TasksSection } from "./TasksSection";

export function InboxPanel({
  timezone,
  onSessionEnded,
  onNotice,
}: {
  timezone: string;
  onSessionEnded: () => void;
  onNotice: (message: string) => void;
}) {
  return (
    <div id="planning-inbox" className="cherry-projects">
      <TasksSection
        actionPlanId={null}
        planTitle="Inbox"
        timezone={timezone}
        emptyMessage="Nada por aqui. Use Nova tarefa para registrar uma ideia ou pendência."
        onSessionEnded={onSessionEnded}
        onNotice={onNotice}
      />
    </div>
  );
}
