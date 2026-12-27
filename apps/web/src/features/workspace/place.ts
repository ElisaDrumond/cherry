import type { AccountView } from "../account/AccountTabs";

export type WorkspaceView = "projects" | "areas" | "inbox" | AccountView;

export type Place = {
  view: WorkspaceView;
  projectId: string | null;
  /** Area to filter the projects by, applied once on arrival. */
  areaFilter?: string;
};

export function isAccountView(view: WorkspaceView): view is AccountView {
  return view === "overview" || view === "methods" || view === "devices";
}
