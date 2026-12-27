export type WorkspaceView =
  "projects" | "areas" | "inbox" | "overview" | "methods" | "devices";

export type Place = {
  view: WorkspaceView;
  projectId: string | null;
  /** Area to filter the projects by, applied once on arrival. */
  areaFilter?: string;
};

export function isAccountView(view: WorkspaceView): boolean {
  return view === "overview" || view === "methods" || view === "devices";
}
