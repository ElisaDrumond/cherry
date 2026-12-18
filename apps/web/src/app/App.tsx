import { useEffect, useState } from "react";
import { fetchHealth } from "../shared/api/health";
import { Authentication } from "../features/auth/Authentication";

type ConnectionStatus = "loading" | "connected" | "unavailable";

const messages: Record<ConnectionStatus, string> = {
  loading: "Verificando conexão com a API…",
  connected: "Conexão com a API confirmada.",
  unavailable:
    "Não foi possível conectar à API. Verifique se ela está em execução e recarregue a página.",
};

export function App() {
  const [status, setStatus] = useState<ConnectionStatus>("loading");

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let isActive = true;

    fetchHealth(controller.signal)
      .then(() => {
        if (isActive) setStatus("connected");
      })
      .catch(() => {
        if (isActive) setStatus("unavailable");
      })
      .finally(() => clearTimeout(timeout));

    return () => {
      isActive = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  return (
    <Authentication connection={status} connectionMessage={messages[status]} />
  );
}
