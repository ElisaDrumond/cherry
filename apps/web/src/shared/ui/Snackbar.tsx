import { useEffect, useState } from "react";

type SnackbarProps = {
  message: string;
  onDismiss: () => void;
  tone?: "default" | "error";
};

export function Snackbar({
  message,
  onDismiss,
  tone = "default",
}: SnackbarProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    if (!message || isHovered || isFocused) return;
    const timeout = window.setTimeout(onDismiss, 6000);
    return () => window.clearTimeout(timeout);
  }, [message, isHovered, isFocused, onDismiss]);

  return (
    <div
      className="cherry-snackbar"
      data-visible={message ? "" : undefined}
      data-tone={tone}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
    >
      <p
        role={tone === "error" ? "alert" : "status"}
        aria-live={tone === "error" ? "assertive" : "polite"}
        aria-atomic="true"
      >
        {message}
      </p>
      {message && (
        <button
          type="button"
          aria-label="Fechar notificação"
          onClick={() => {
            setIsHovered(false);
            setIsFocused(false);
            onDismiss();
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}
