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
    <section
      id="planning-inbox"
      className="cherry-stack cherry-projects"
      aria-labelledby="planning-inbox-title"
    >
      <div>
        <p className="cherry-eyebrow cherry-muted">Planejamento</p>
        <h1 id="planning-inbox-title" className="cherry-heading">
          Inbox
        </h1>
        <p className="cherry-muted">
          Guarde aqui o que ainda não faz parte de um plano.
        </p>
      </div>
      <TasksSection
        actionPlanId={null}
        timezone={timezone}
        emptyMessage="Nada por aqui. Use Nova tarefa para registrar uma ideia ou pendência."
        onSessionEnded={onSessionEnded}
        onNotice={onNotice}
      />
    </section>
  );
}
