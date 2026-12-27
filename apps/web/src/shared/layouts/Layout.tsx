import type { ReactNode } from "react";
import logoInverse from "../../../../../docs/brand/logo-inverse.svg";

export type WorkspaceView =
  "projects" | "areas" | "inbox" | "overview" | "methods" | "devices";

const navigation: {
  label: string;
  items: { id: string; label: string; icon: string; disabled?: boolean }[];
}[] = [
  {
    label: "Planejamento",
    items: [
      { id: "projects", label: "Projetos", icon: "▱" },
      { id: "areas", label: "Áreas", icon: "▤" },
      { id: "inbox", label: "Inbox", icon: "◫" },
      { id: "timeline", label: "Linha do tempo", icon: "☷", disabled: true },
    ],
  },
  {
    label: "Execução",
    items: [{ id: "calendar", label: "Calendário", icon: "▦", disabled: true }],
  },
  {
    label: "Assistente",
    items: [{ id: "cleo", label: "Cleo", icon: "✧", disabled: true }],
  },
  {
    label: "Minha conta",
    items: [
      { id: "overview", label: "Visão geral", icon: "◉" },
      { id: "methods", label: "Métodos de entrada", icon: "⚿" },
      { id: "devices", label: "Dispositivos conectados", icon: "▣" },
    ],
  },
];

type LayoutProps = {
  isAuthenticated: boolean;
  isChecking?: boolean;
  view?: WorkspaceView;
  onNavigate?: (view: WorkspaceView) => void;
  connection: "loading" | "connected" | "unavailable";
  connectionMessage: string;
  children: ReactNode;
};

export function Layout({
  isAuthenticated,
  isChecking = false,
  view,
  onNavigate,
  connection,
  connectionMessage,
  children,
}: LayoutProps) {
  if (isChecking) {
    return (
      <main className="cherry-gate" aria-busy="true">
        <img className="cherry-wordmark" src={logoInverse} alt="Cherry" />
        <div className="cherry-gate-status">{children}</div>
      </main>
    );
  }

  return (
    <div
      className={`cherry-layout${isAuthenticated ? " cherry-layout--account" : ""}`}
    >
      <a className="cherry-skip" href="#main-content">
        Ir para o conteúdo
      </a>
      <aside className="cherry-sidebar">
        <img className="cherry-wordmark" src={logoInverse} alt="Cherry" />
        {isAuthenticated ? (
          <>
            <select
              className="cherry-mobile-nav"
              aria-label="Navegação principal"
              value={view}
              onChange={(event) => {
                for (const group of navigation) {
                  const item = group.items.find(
                    (item) => item.id === event.target.value,
                  );
                  if (item && !item.disabled)
                    onNavigate?.(item.id as WorkspaceView);
                }
              }}
            >
              {navigation.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.items.map((item) => (
                    <option
                      key={item.id}
                      value={item.id}
                      disabled={item.disabled}
                    >
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <nav className="cherry-nav" aria-label="Navegação principal">
              {navigation.map((group) => (
                <div className="cherry-nav-group" key={group.label}>
                  <p className="cherry-eyebrow">{group.label}</p>
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={view === item.id ? "page" : undefined}
                      disabled={item.disabled}
                      title={item.disabled ? "Em breve" : undefined}
                      onClick={() => {
                        if (!item.disabled)
                          onNavigate?.(item.id as WorkspaceView);
                      }}
                    >
                      <span className="cherry-nav-icon" aria-hidden="true">
                        {item.icon}
                      </span>
                      {item.label}
                    </button>
                  ))}
                </div>
              ))}
            </nav>
          </>
        ) : (
          <div className="cherry-story">
            <p className="cherry-eyebrow">The Art of Planning</p>
            <p className="cherry-display">Grandes planos. Pequenos passos.</p>
            <p className="cherry-story-note">
              Um espaço para organizar o que importa e transformar intenção em
              ação, no seu ritmo.
            </p>
          </div>
        )}
        {!isAuthenticated && (
          <div className="cherry-orbit" aria-hidden="true" />
        )}
        {!isAuthenticated && (
          <p className="cherry-sidebar-footer cherry-eyebrow">
            Cherry · Foundation
          </p>
        )}
      </aside>
      <main id="main-content" tabIndex={-1} className="cherry-main">
        <div className="cherry-content">{children}</div>
        {connection !== "connected" && (
          <p
            role="status"
            className={`cherry-health cherry-health--${connection}`}
          >
            {connectionMessage}
          </p>
        )}
      </main>
    </div>
  );
}
