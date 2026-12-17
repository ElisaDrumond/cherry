import { useEffect, useState } from "react";
import { fetchHealth } from "./health";
import { Authentication } from "./Authentication";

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
    <main className="min-h-screen bg-[#FAF8F5] px-6 py-16 text-[#242021]">
      <div className="mx-auto max-w-xl border-t border-[#451322] pt-8">
        <p className="text-sm uppercase tracking-widest">
          Ambiente local · Foundation
        </p>
        <h1 className="mt-4 font-serif text-5xl text-[#451322]">Cherry</h1>
        <p className="mt-6 text-lg">The Art of Planning.</p>
        <Authentication />
        <p role="status" className="mt-4 leading-relaxed">
          {messages[status]}
        </p>
      </div>
    </main>
  );
}
