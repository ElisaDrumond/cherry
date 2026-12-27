import type { ReactElement } from "react";
import { Button } from "./Button";

const WIDTHS = ["62%", "48%", "70%", "55%", "40%", "64%"];

/** Waiting rows or a failure in place of a list; nothing once it is loaded. */
export function LoadState({
  loading,
  error,
  rows = 6,
  loadingLabel,
  onRetry,
}: {
  loading: boolean;
  error: string;
  rows?: number;
  loadingLabel: string;
  onRetry: () => void;
}): ReactElement | null {
  if (loading)
    return (
      <div className="cherry-skeleton">
        <p role="status" className="cherry-muted">
          {loadingLabel}
        </p>
        <div aria-hidden="true">
          {Array.from({ length: rows }, (_, index) => (
            <div key={index} className="cherry-skeleton-row">
              <span />
              <span style={{ width: WIDTHS[index % WIDTHS.length] }} />
            </div>
          ))}
        </div>
      </div>
    );
  if (error)
    return (
      <div className="cherry-load-error">
        <p role="alert">{error}</p>
        <Button variant="secondary" onClick={onRetry}>
          Tentar novamente
        </Button>
      </div>
    );
  return null;
}
