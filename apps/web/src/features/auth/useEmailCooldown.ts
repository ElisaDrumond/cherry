import { useEffect, useState } from "react";
import {
  clearEmailCooldown,
  nextEmailCooldown,
  readEmailCooldown,
  remainingSeconds,
  saveEmailCooldown,
} from "./email-cooldown";

export function useEmailCooldown() {
  const [emailCooldown, setEmailCooldown] = useState(readEmailCooldown);
  const [cooldownNow, setCooldownNow] = useState(Date.now);
  const secondsUntilResend = remainingSeconds(emailCooldown, cooldownNow);

  useEffect(() => {
    if (!emailCooldown) return;
    const tick = () => setCooldownNow(Date.now());
    const interval = window.setInterval(() => {
      tick();
      if (remainingSeconds(emailCooldown, Date.now()) === 0)
        window.clearInterval(interval);
    }, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [emailCooldown]);

  function startEmailCooldown() {
    const now = Date.now();
    const next = nextEmailCooldown(emailCooldown, now);
    saveEmailCooldown(next);
    setEmailCooldown(next);
    setCooldownNow(now);
  }

  function resetEmailCooldown() {
    clearEmailCooldown();
    setEmailCooldown(null);
  }

  return {
    hasEmailCooldown: emailCooldown !== null,
    secondsUntilResend,
    canRequestEmail: () => remainingSeconds(emailCooldown, Date.now()) === 0,
    startEmailCooldown,
    resetEmailCooldown,
  };
}
