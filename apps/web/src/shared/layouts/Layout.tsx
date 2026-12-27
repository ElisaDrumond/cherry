import type { ReactNode } from "react";
import logoInverse from "../../../../../docs/brand/logo-inverse.svg";

type LayoutProps = {
  isChecking?: boolean;
  /** Sidebar content of the signed-in workspace; the entry has none. */
  navigation?: ReactNode;
  tabs?: ReactNode;
  /** Beside the content: a detail panel and notices, never inside main. */
  panel?: ReactNode;
  connectionError: string;
  children: ReactNode;
};

export function Layout({
  isChecking = false,
  navigation,
  tabs,
  panel,
  connectionError,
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
      className={`cherry-layout${navigation ? " cherry-layout--account" : ""}`}
    >
      <a className="cherry-skip" href="#main-content">
        Ir para o conteúdo
      </a>
      <aside className="cherry-sidebar">
        <img className="cherry-wordmark" src={logoInverse} alt="Cherry" />
        {navigation ?? (
          <>
            <div className="cherry-story">
              <p className="cherry-eyebrow">The Art of Planning</p>
              <p className="cherry-display">Grandes planos. Pequenos passos.</p>
              <p className="cherry-story-note">
                Um espaço para organizar o que importa e transformar intenção em
                ação, no seu ritmo.
              </p>
            </div>
            <div className="cherry-orbit" aria-hidden="true" />
            <p className="cherry-sidebar-footer cherry-eyebrow">
              Cherry · Foundation
            </p>
          </>
        )}
      </aside>
      <main id="main-content" tabIndex={-1} className="cherry-main">
        <div className="cherry-content">{children}</div>
        {connectionError && (
          <p role="status" className="cherry-offline">
            {connectionError}
          </p>
        )}
      </main>
      {panel}
      {tabs}
    </div>
  );
}
