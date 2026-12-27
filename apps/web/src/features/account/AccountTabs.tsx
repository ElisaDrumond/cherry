import { BackLink } from "../../shared/ui/BackLink";

export type AccountView = "overview" | "methods" | "devices";

const TABS: { view: AccountView; label: string; title: string }[] = [
  { view: "overview", label: "Visão geral", title: "Sua conta" },
  {
    view: "methods",
    label: "Métodos de entrada",
    title: "Métodos de entrada",
  },
  {
    view: "devices",
    label: "Dispositivos conectados",
    title: "Dispositivos conectados",
  },
];

/** Title and tabs; narrow screens go back to the account list instead. */
export function AccountTabs({
  view,
  onNavigate,
}: {
  view: AccountView;
  onNavigate: (view: AccountView) => void;
}) {
  return (
    <>
      {view !== "overview" && (
        <div className="cherry-mobile-only">
          <BackLink
            label="Voltar para Conta"
            onClick={() => onNavigate("overview")}
          />
        </div>
      )}
      <h1 id="auth-title" className="cherry-heading" tabIndex={-1}>
        {TABS.find((tab) => tab.view === view)?.title}
      </h1>
      <nav className="cherry-account-tabs" aria-label="Minha conta">
        {TABS.map((tab) => (
          <button
            key={tab.view}
            type="button"
            aria-current={tab.view === view ? "page" : undefined}
            onClick={() => onNavigate(tab.view)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
    </>
  );
}
