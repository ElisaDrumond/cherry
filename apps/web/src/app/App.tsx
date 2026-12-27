import { useEffect, useState } from "react";
import { fetchHealth } from "../shared/api/health";
import { Authentication } from "../features/auth/Authentication";

export function App() {
  const [connectionError, setConnectionError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let isActive = true;

    fetchHealth(controller.signal)
      .catch(() => {
        if (isActive)
          setConnectionError(
            "Sem conexão com o Cherry. Verifique sua internet e recarregue a página.",
          );
      })
      .finally(() => clearTimeout(timeout));

    return () => {
      isActive = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  return <Authentication connectionError={connectionError} />;
}
