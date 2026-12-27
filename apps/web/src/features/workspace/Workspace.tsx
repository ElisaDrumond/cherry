import { useMemo, useState } from "react";
import { Button } from "../../shared/ui/Button";
import { Icon } from "../../shared/ui/Icon";
import { Layout } from "../../shared/layouts/Layout";
import { Snackbar } from "../../shared/ui/Snackbar";
import { AccountMethods } from "../account/AccountMethods";
import { ConnectedDevices } from "../account/ConnectedDevices";
import type { useAuthentication } from "../auth/useAuthentication";
import { CalendarPoc } from "../calendar/CalendarPoc";
import { AreasPanel } from "../planning/AreasPanel";
import { ProjectsPanel } from "../planning/projects/ProjectsPanel";
import { InboxPanel } from "../planning/tasks/InboxPanel";
import {
  TaskDraftsContext,
  useDraftStore,
} from "../planning/tasks/task-drafts";
import { TaskSelectionContext } from "../planning/tasks/task-selection";
import { usePlanningIndex } from "../planning/usePlanningIndex";
import { WorkspaceSidebar } from "./WorkspaceSidebar";
import { WorkspaceTabs } from "./WorkspaceTabs";
import type { Place, WorkspaceView } from "./place";

export function Workspace({
  auth,
  connectionError,
}: {
  auth: ReturnType<typeof useAuthentication>;
  connectionError: string;
}) {
  const [place, setPlace] = useState<Place>({
    view: "projects",
    projectId: null,
  });
  const [taskId, setTaskId] = useState<string | null>(null);
  const [panelSlot, setPanelSlot] = useState<HTMLElement | null>(null);
  const selection = useMemo(
    () => ({ taskId, select: setTaskId, slot: panelSlot }),
    [taskId, panelSlot],
  );
  const drafts = useDraftStore();
  const { view } = place;
  const {
    user,
    endSession,
    methods,
    sessions,
    isGoogleEnabled,
    isBusy,
    pendingAction,
    secondsUntilResend,
    notice,
    dismissNotice,
    showNotice,
    message,
    hasError,
    logout,
    removeMethod,
    linkGoogle,
    linkEmail,
    startCalendar,
    revokeSession,
    refreshSessions,
  } = auth;

  const index = usePlanningIndex(endSession);

  if (!user) return null;

  function navigate(next: WorkspaceView) {
    setPlace({ view: next, projectId: null });
    window.scrollTo(0, 0);
  }

  function openProject(projectId: string | null) {
    setPlace({ view: "projects", projectId });
  }

  return (
    <TaskDraftsContext value={drafts}>
      <TaskSelectionContext value={selection}>
        <Layout
          navigation={
            <WorkspaceSidebar
              place={place}
              email={user.email}
              busy={isBusy}
              index={index}
              onNavigate={navigate}
              onOpenProject={(id) => {
                openProject(id);
                window.scrollTo(0, 0);
              }}
              onSignOut={logout}
            />
          }
          tabs={<WorkspaceTabs view={view} onNavigate={navigate} />}
          panel={
            <>
              <div ref={setPanelSlot} className="cherry-panel-slot" />
              <Snackbar message={notice} onDismiss={dismissNotice} />
            </>
          }
          connectionError={connectionError}
        >
          {message && (
            <p
              role="status"
              aria-live="polite"
              className={`cherry-feedback${hasError ? " cherry-feedback--error" : ""}`}
            >
              {message}
            </p>
          )}
          {view === "projects" && (
            <ProjectsPanel
              timezone={user.timezone}
              projectId={place.projectId}
              initialArea={place.areaFilter}
              onOpenProject={openProject}
              onSessionEnded={endSession}
              onNotice={showNotice}
              onChanged={index.reload}
            />
          )}
          <div hidden={view !== "areas"}>
            <AreasPanel
              projects={index.projects}
              onOpenProject={(id) => {
                openProject(id);
                window.scrollTo(0, 0);
              }}
              onShowProjects={(areaFilter) => {
                setPlace({ view: "projects", projectId: null, areaFilter });
                window.scrollTo(0, 0);
              }}
              onSessionEnded={endSession}
              onNotice={showNotice}
              onChanged={index.reload}
            />
          </div>
          {view === "inbox" && (
            <InboxPanel
              timezone={user.timezone}
              onSessionEnded={endSession}
              onNotice={showNotice}
            />
          )}
          {view === "overview" && (
            <section className="cherry-stack" aria-labelledby="auth-title">
              <div>
                <p className="cherry-eyebrow cherry-muted">Minha conta</p>
                <h1 id="auth-title" className="cherry-heading">
                  Sua conta
                </h1>
              </div>
              <div className="cherry-panel cherry-account-header">
                <div>
                  <span className="cherry-status-label">Conta autenticada</span>
                  <p className="mt-3">
                    Sessão ativa: <strong>{user.email}</strong>
                  </p>
                </div>
                <Button
                  variant="secondary"
                  blocked={isBusy}
                  busy={pendingAction === "logout"}
                  onClick={logout}
                >
                  Sair
                </Button>
              </div>
              <div className="cherry-account-links">
                <button type="button" onClick={() => navigate("methods")}>
                  Métodos de entrada
                  <Icon name="chevron" />
                </button>
                <button type="button" onClick={() => navigate("devices")}>
                  Dispositivos conectados
                  <Icon name="chevron" />
                </button>
              </div>
              <CalendarPoc
                key={user.id}
                blocked={isBusy}
                busy={pendingAction === "calendar-poc"}
                onStart={startCalendar}
              />
              <p className="cherry-muted cherry-mobile-only">
                Em breve: linha do tempo, calendário e Cleo
              </p>
            </section>
          )}
          {view === "methods" && (
            <AccountMethods
              methods={methods}
              isGoogleEnabled={isGoogleEnabled}
              isBusy={isBusy}
              pendingAction={pendingAction}
              secondsUntilResend={secondsUntilResend}
              onRemove={removeMethod}
              onLinkGoogle={linkGoogle}
              onLinkEmail={linkEmail}
            />
          )}
          {view === "devices" && (
            <ConnectedDevices
              sessions={sessions}
              isBusy={isBusy}
              pendingAction={pendingAction}
              onRevoke={revokeSession}
              onRefresh={refreshSessions}
            />
          )}
        </Layout>
      </TaskSelectionContext>
    </TaskDraftsContext>
  );
}
