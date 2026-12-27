import { createContext, useContext } from "react";

// One open task at a time, whichever list it belongs to. The workspace owns it
// and offers the place (slot) where the owner list draws the panel.
export type TaskSelection = {
  taskId: string | null;
  select: (id: string | null) => void;
  slot: HTMLElement | null;
};

export const TaskSelectionContext = createContext<TaskSelection>({
  taskId: null,
  select: () => {},
  slot: null,
});

export function useTaskSelection() {
  return useContext(TaskSelectionContext);
}
