import { useLayoutEffect, useRef } from "react";

// A dialog returns the focus to its button. When that button went away, or
// never existed because the action was resumed, the page title takes it.
export function useFocusFallback(open: boolean) {
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    if (wasOpen.current && !open && document.activeElement === document.body)
      document.getElementById("auth-title")?.focus();
    wasOpen.current = open;
  }, [open]);
}
