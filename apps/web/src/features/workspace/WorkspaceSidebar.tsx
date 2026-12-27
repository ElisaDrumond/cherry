import { useState } from "react";
import { ActionsMenu } from "../../shared/ui/ActionsMenu";
import { Icon } from "../../shared/ui/Icon";
import type { IconName } from "../../shared/ui/Icon";
import { groupActiveProjects } from "../planning/project-tree";
import type { PlanningIndex } from "../planning/usePlanningIndex";
import { isAccountView } from "./place";
import type { Place, WorkspaceView } from "./place";

const SECTIONS: { view: WorkspaceView; label: string; icon: IconName }[] = [
  { view: "inbox", label: "Inbox", icon: "inbox" },
  { view: "projects", label: "Projetos", icon: "projects" },
  { view: "areas", label: "Áreas", icon: "areas" },
];

const ACCOUNT_VIEWS: { view: WorkspaceView; label: string }[] = [
  { view: "overview", label: "Visão geral" },
  { view: "methods", label: "Métodos de entrada" },
  { view: "devices", label: "Dispositivos conectados" },
];

export function WorkspaceSidebar({
  place,
  email,
  busy,
  index,
  onNavigate,
  onOpenProject,
  onSignOut,
}: {
  place: Place;
  email: string;
  busy: boolean;
  index: PlanningIndex;
  onNavigate: (view: WorkspaceView) => void;
  onOpenProject: (id: string) => void;
  onSignOut: () => void;
}) {
  const [closed, setClosed] = useState<string[]>([]);
  const groups = groupActiveProjects(index.projects, index.areas);
  const openProjectId = place.view === "projects" ? place.projectId : null;

  function current(view: WorkspaceView) {
    if (place.view !== view) return undefined;
    // Inside a project, the project itself is the current page.
    return index.projects.some(
      ({ id, status }) => id === openProjectId && status === "ACTIVE",
    )
      ? "true"
      : "page";
  }

  function toggle(id: string) {
    setClosed((ids) =>
      ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id],
    );
  }

  return (
    <>
      <nav className="cherry-nav" aria-label="Navegação principal">
        {SECTIONS.map(({ view, label, icon }) => (
          <button
            key={view}
            type="button"
            className="cherry-nav-item"
            data-view={view}
            aria-current={current(view)}
            onClick={() => onNavigate(view)}
          >
            <Icon name={icon} />
            {label}
          </button>
        ))}
        <p className="cherry-nav-heading">Projetos ativos por área</p>
        {index.error ? (
          <div className="cherry-nav-note" role="alert">
            <p>{index.error}</p>
            <button
              type="button"
              className="cherry-nav-retry"
              disabled={index.loading}
              onClick={index.reload}
            >
              Tentar novamente
            </button>
          </div>
        ) : (
          groups.map((group) => {
            const isOpen = !closed.includes(group.id);
            return (
              <div key={group.id}>
                <button
                  type="button"
                  className="cherry-nav-item cherry-nav-area"
                  aria-expanded={isOpen}
                  onClick={() => toggle(group.id)}
                >
                  <span
                    aria-hidden="true"
                    className="cherry-area-marker"
                    style={{ backgroundColor: group.color ?? undefined }}
                  />
                  <span className="cherry-nav-label">{group.name}</span>
                  <Icon name="chevron" />
                </button>
                {isOpen &&
                  group.projects.map((project) => (
                    <button
                      key={project.id}
                      type="button"
                      className="cherry-nav-project"
                      title={project.title}
                      aria-current={
                        project.id === openProjectId ? "page" : undefined
                      }
                      onClick={() => onOpenProject(project.id)}
                    >
                      {project.title}
                    </button>
                  ))}
              </div>
            );
          })
        )}
        {!index.error &&
          !index.loading &&
          !groups.some((group) => group.projects.length) && (
            <p className="cherry-nav-note">Nenhum projeto ativo ainda.</p>
          )}
      </nav>
      <div className="cherry-sidebar-account">
        <p className="cherry-nav-note">
          Em breve: linha do tempo, calendário e Cleo
        </p>
        <ActionsMenu
          id="account-menu"
          triggerId="account-menu-trigger"
          label={`Conta de ${email}`}
          menuLabel="Minha conta"
          disabled={false}
          current={isAccountView(place.view)}
          trigger={
            <>
              <span className="cherry-account-initial" aria-hidden="true">
                {email.charAt(0).toUpperCase()}
              </span>
              <span className="cherry-nav-label">{email}</span>
            </>
          }
          items={[
            ...ACCOUNT_VIEWS.map(({ view, label }) => ({
              label,
              ariaLabel: label,
              onSelect: () => onNavigate(view),
            })),
            {
              label: "Sair",
              ariaLabel: "Sair",
              onSelect: onSignOut,
              disabled: busy,
            },
          ]}
        />
      </div>
    </>
  );
}
