import { createContext, useContext, useMemo, useState } from "react";

// Text typed in the quick capture, one per plan and one for the Inbox. It lives
// in the workspace, so it survives navigation but not a page reload.
export type TaskDrafts = {
  read: (scope: string) => string;
  write: (scope: string, title: string) => void;
};

export const TaskDraftsContext = createContext<TaskDrafts>({
  read: () => "",
  write: () => {},
});

export function useDraftStore(): TaskDrafts {
  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(new Map());
  return useMemo(
    () => ({
      read: (scope) => drafts.get(scope) ?? "",
      write: (scope, title) =>
        setDrafts((current) => new Map(current).set(scope, title)),
    }),
    [drafts],
  );
}

export function useTaskDrafts() {
  return useContext(TaskDraftsContext);
}
