import { useState } from "react";

// Compares what a form would send now with what it would have sent untouched.
export function useDirty(fields: unknown) {
  const current = JSON.stringify(fields);
  const [initial] = useState(current);
  return current !== initial;
}
