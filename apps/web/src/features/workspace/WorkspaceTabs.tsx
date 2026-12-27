import { Icon } from "../../shared/ui/Icon";
import type { IconName } from "../../shared/ui/Icon";
import { isAccountView } from "./place";
import type { WorkspaceView } from "./place";

const TABS: { view: WorkspaceView; label: string; icon: IconName }[] = [
  { view: "inbox", label: "Inbox", icon: "inbox" },
  { view: "projects", label: "Projetos", icon: "projects" },
  { view: "areas", label: "Áreas", icon: "areas" },
  { view: "overview", label: "Conta", icon: "account" },
];

export function WorkspaceTabs({
  view,
  onNavigate,
}: {
  view: WorkspaceView;
  onNavigate: (view: WorkspaceView) => void;
}) {
  const active = isAccountView(view) ? "overview" : view;
  return (
    <nav className="cherry-tabs" aria-label="Navegação principal">
      {TABS.map((tab) => (
        <button
          key={tab.view}
          type="button"
          data-view={tab.view}
          aria-current={active === tab.view ? "page" : undefined}
          onClick={() => onNavigate(tab.view)}
        >
          <Icon name={tab.icon} />
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
