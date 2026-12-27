import { useState } from "react";

// Which plans are expanded; tasks load on the first opening and then stay.
export function usePlanDisclosure(planIds: string[]) {
  const [plans, setPlans] = useState<Record<string, boolean>>({});
  const isOpen = (id: string) => plans[id] === true;
  const allOpen = planIds.length > 0 && planIds.every(isOpen);
  return {
    isOpen,
    wasOpened: (id: string) => id in plans,
    allOpen,
    toggle: (id: string) =>
      setPlans((current) => ({ ...current, [id]: !current[id] })),
    toggleAll: () =>
      setPlans((current) => ({
        ...current,
        ...Object.fromEntries(planIds.map((id) => [id, !allOpen])),
      })),
  };
}
