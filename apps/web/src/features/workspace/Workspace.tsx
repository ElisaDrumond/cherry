import { useMemo, useState } from "react";
import { Layout } from "../../shared/layouts/Layout";
import { Snackbar } from "../../shared/ui/Snackbar";
import { AccountMethods } from "../account/AccountMethods";
import { AccountOverview } from "../account/AccountOverview";
import { AccountTabs } from "../account/AccountTabs";
import { ConnectedDevices } from "../account/ConnectedDevices";
import { ReauthenticationDialog } from "../account/ReauthenticationDialog";
import { useFocusFallback } from "../account/useFocusFallback";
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
import { isAccountView } from "./place";
import type { Place, WorkspaceView } from "./place";

export function Workspace({
  auth,
  connectionError,
}: {
  auth: ReturnType<typeof useAuthentication>;
  connectionError: string;
}) {
  // An action interrupted by a new sign-in continues where it stopped.
  const [place, setPlace] = useState<Place>({
    view: !auth.resumedAction
      ? "projects"
      : auth.resumedAction.kind === "revoke-session"
        ? "devices"
        : "methods",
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
    reauthentication,
    resumedAction,
    clearResumedAction,
  } = auth;

  const index = usePlanningIndex(endSession);
  useFocusFallback(reauthentication !== null);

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
          {message && !reauthentication && (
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
          {isAccountView(view) && (
            <AccountTabs view={view} onNavigate={navigate} />
          )}
          {view === "overview" && (
            <AccountOverview
              email={user.email}
              methods={methods}
              sessions={sessions}
              isBusy={isBusy}
              pendingAction={pendingAction}
              onSignOut={logout}
              onNavigate={navigate}
            >
              <CalendarPoc
                key={user.id}
                blocked={isBusy}
                busy={pendingAction === "calendar-poc"}
                onStart={startCalendar}
              />
            </AccountOverview>
          )}
          {view === "methods" && (
            <AccountMethods
              email={user.email}
              methods={methods}
              isGoogleEnabled={isGoogleEnabled}
              isBusy={isBusy}
              pendingAction={pendingAction}
              secondsUntilResend={secondsUntilResend}
              resumed={resumedAction}
              onResumed={clearResumedAction}
              onRemove={removeMethod}
              onLinkGoogle={linkGoogle}
              onLinkEmail={() => void linkEmail()}
            />
          )}
          {view === "devices" && (
            <ConnectedDevices
              sessions={sessions}
              isBusy={isBusy}
              pendingAction={pendingAction}
              resumed={resumedAction}
              onResumed={clearResumedAction}
              onRevoke={revokeSession}
              onRefresh={refreshSessions}
            />
          )}
          {reauthentication && (
            <ReauthenticationDialog
              email={user.email}
              methods={methods}
              isGoogleEnabled={isGoogleEnabled}
              pendingAction={pendingAction}
              sent={auth.reauthenticationSent}
              secondsUntilResend={secondsUntilResend}
              error={hasError ? message : ""}
              onGoogle={auth.reauthenticateByGoogle}
              onEmail={() => void auth.reauthenticateByEmail()}
              onCancel={auth.cancelReauthentication}
            />
          )}
        </Layout>
      </TaskSelectionContext>
    </TaskDraftsContext>
  );
}
