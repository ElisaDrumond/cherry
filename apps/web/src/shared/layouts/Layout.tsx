import type { ReactNode } from "react";
import logoInverse from "../../../../../docs/brand/logo-inverse.svg";

type LayoutProps = {
  isAuthenticated: boolean;
  isChecking?: boolean;
  connection: "loading" | "connected" | "unavailable";
  connectionMessage: string;
  children: ReactNode;
};

export function Layout({
  isAuthenticated,
  isChecking = false,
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
          <nav className="cherry-nav" aria-label="Navegação principal">
            <p className="cherry-eyebrow">Planejamento</p>
            <a href="#planning-areas">Áreas</a>
            <p className="cherry-eyebrow">Minha conta</p>
            <a href="#auth-title">Visão geral</a>
            <a href="#auth-methods">Métodos de entrada</a>
            <a href="#auth-sessions">Dispositivos conectados</a>
          </nav>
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
        <p className="cherry-sidebar-footer cherry-eyebrow">
          Cherry · Foundation
        </p>
      </aside>
      <main id="main-content" tabIndex={-1} className="cherry-main">
        <div className="cherry-content">{children}</div>
        <p
          role="status"
          className={`cherry-health cherry-health--${connection}`}
        >
          {connectionMessage}
        </p>
      </main>
    </div>
  );
}
