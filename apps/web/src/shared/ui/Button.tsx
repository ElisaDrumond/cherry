import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "quiet" | "google";
  fullWidth?: boolean;
  blocked?: boolean;
  busy?: boolean;
};

export function Button({
  variant = "primary",
  fullWidth = false,
  blocked = false,
  busy = false,
  disabled = false,
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || blocked || busy}
      aria-busy={busy || undefined}
      data-blocked={blocked && !disabled && !busy ? "" : undefined}
      data-busy={busy ? "" : undefined}
      className={`cherry-button cherry-button--${variant}${fullWidth ? " cherry-full" : ""} ${className}`.trim()}
    />
  );
}
